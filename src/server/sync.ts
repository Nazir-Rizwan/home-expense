/**
 * Server side of offline sync. One request does two things:
 *
 *  1. PUSH  - apply the changes the device made while it was offline
 *             (create / edit = "put", delete = "delete")
 *  2. PULL  - return everything that changed on the server since the
 *             device's last sync (`since` cursor), including deletes
 *
 * Conflict rule (last write wins): if two devices edit the same record,
 * the edit with the newer `updatedAt` is kept.
 */
import { getTableColumns, gt, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "./db";
import * as s from "./schema";
import { schemas, TABLE_NAMES, type Row, type SyncOp, type SyncResponse, type TableName } from "@/lib/validation";

/** Maps the table names used by the app to the Postgres tables. */
const tables = {
  people: s.people,
  transactions: s.transactions,
  loans: s.loans,
  loanPayments: s.loanPayments,
  committees: s.committees,
  committeeMembers: s.committeeMembers,
  committeePayments: s.committeePayments,
  investments: s.investments,
  investmentEntries: s.investmentEntries,
} satisfies Record<TableName, unknown>;

type AnySyncTable = (typeof tables)[TableName];

/** How long the ids of deleted records are remembered (for other devices). */
const DELETE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** Small overlap so a change saved at the same moment is never missed. */
const CURSOR_OVERLAP_MS = 10_000;

export class InvalidRowError extends Error {}

/** Builds `SET col = excluded.col` for every column except the id. */
function updateAllColumns(table: AnySyncTable) {
  const set: Record<string, SQL> = {};
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    if (key !== "id") set[key] = sql.raw(`excluded."${column.name}"`);
  }
  return set;
}

export async function runSync(since: number, ops: SyncOp[]): Promise<SyncResponse> {
  const db = getDb();
  const now = Date.now();

  // If a record was edited 5 times offline, only its final state matters.
  const latest = new Map<string, SyncOp>();
  for (const op of ops) {
    latest.delete(op.id);
    latest.set(op.id, op);
  }

  const putsByTable = new Map<TableName, Record<string, unknown>[]>();
  const deletes: { table: TableName; id: string }[] = [];
  for (const op of latest.values()) {
    if (op.op === "delete") {
      deletes.push({ table: op.table, id: op.id });
      continue;
    }
    const parsed = schemas[op.table].safeParse(op.row);
    if (!parsed.success || parsed.data.id !== op.id) {
      throw new InvalidRowError(`Invalid ${op.table} record ${op.id}: ${parsed.error?.issues[0]?.message ?? "id mismatch"}`);
    }
    const list = putsByTable.get(op.table) ?? [];
    list.push({ ...parsed.data, syncedAt: now });
    putsByTable.set(op.table, list);
  }
  const putIds = [...putsByTable.values()].flat().map((row) => row.id as string);

  // ---------- 1. PUSH ----------
  await db.transaction(async (tx) => {
    // Hard delete, then remember only the id so other devices also delete it.
    for (const table of TABLE_NAMES) {
      const ids = deletes.filter((d) => d.table === table).map((d) => d.id);
      if (ids.length) await tx.delete(tables[table]).where(inArray(tables[table].id, ids));
    }
    if (deletes.length) {
      await tx
        .insert(s.deletedLog)
        .values(deletes.map((d) => ({ id: d.id, tableName: d.table, deletedAt: now })))
        .onConflictDoUpdate({ target: s.deletedLog.id, set: { deletedAt: now } });
    }

    // A record deleted on another device must not come back from an old offline edit.
    const alreadyDeleted = putIds.length
      ? new Set(
          (await tx.select({ id: s.deletedLog.id }).from(s.deletedLog).where(inArray(s.deletedLog.id, putIds))).map(
            (r) => r.id,
          ),
        )
      : new Set<string>();

    for (const [name, rows] of putsByTable) {
      const table = tables[name];
      const fresh = rows.filter((row) => !alreadyDeleted.has(row.id as string));
      if (!fresh.length) continue;
      await tx
        .insert(table)
        .values(fresh as never)
        .onConflictDoUpdate({
          target: table.id,
          set: updateAllColumns(table),
          setWhere: sql`${table.updatedAt} <= excluded.updated_at`, // last write wins
        });
    }

    // Forget deletes older than the retention period (keeps the database tiny).
    await tx.delete(s.deletedLog).where(lt(s.deletedLog.deletedAt, now - DELETE_RETENTION_MS));
  });

  // ---------- 2. PULL ----------
  // A device that never synced, or was offline longer than the retention period,
  // gets a full copy instead of a list of changes.
  const full = since === 0 || since < now - DELETE_RETENTION_MS;

  const changes = {} as SyncResponse["changes"];
  for (const name of TABLE_NAMES) {
    const table = tables[name];
    const ids = putsByTable.get(name)?.map((row) => row.id as string) ?? [];
    // Also return the records just pushed: if the server kept a newer version,
    // the device receives that version and corrects itself.
    const where = full ? undefined : ids.length ? or(gt(table.syncedAt, since), inArray(table.id, ids)) : gt(table.syncedAt, since);
    const rows = await db.select().from(table).where(where);
    (changes as Record<TableName, unknown[]>)[name] = rows.map((row) => {
      const { syncedAt: _ignored, ...rest } = row;
      void _ignored;
      return rest as Row<typeof name>;
    });
  }

  const deletedRows = full
    ? []
    : await db
        .select()
        .from(s.deletedLog)
        .where(putIds.length ? or(gt(s.deletedLog.deletedAt, since), inArray(s.deletedLog.id, putIds)) : gt(s.deletedLog.deletedAt, since));

  return {
    cursor: now - CURSOR_OVERLAP_MS,
    full,
    changes,
    deletes: deletedRows.map((d) => ({ table: d.tableName as TableName, id: d.id })),
  };
}

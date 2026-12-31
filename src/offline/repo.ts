/**
 * The ONLY way the UI changes data: save() and remove().
 *
 * Each call does two things in one local transaction:
 *   1. writes the change to the local database (screen updates instantly)
 *   2. adds the change to the "outbox" queue
 * Then it asks the sync engine to send the outbox to the server when online.
 */
import { schemas, TABLE_NAMES, type InvestmentEntry, type Row, type TableName } from "@/lib/validation";
import { db, tableOf, type OutboxItem } from "./db";
import { requestSync } from "./sync";

/** Fields the app fills in automatically. */
export type Draft<T extends TableName> = Omit<Row<T>, "id" | "updatedAt"> & { id?: string };

/** When a parent is deleted, these child records are deleted with it. */
const CHILDREN: Partial<Record<TableName, { table: TableName; field: string }[]>> = {
  loans: [{ table: "loanPayments", field: "loanId" }],
  investments: [{ table: "investmentEntries", field: "investmentId" }],
  committees: [
    { table: "committeeMembers", field: "committeeId" },
    { table: "committeePayments", field: "committeeId" },
  ],
  committeeMembers: [{ table: "committeePayments", field: "memberId" }],
};

/** UUID v4 that also works on plain http (crypto.randomUUID needs https). */
export function newId(): string {
  if (typeof crypto.randomUUID === "function" && globalThis.isSecureContext) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Create or update a record. Throws a ZodError if a field is invalid. */
export async function save<T extends TableName>(table: T, draft: Draft<T>): Promise<Row<T>> {
  const row = schemas[table].parse({ ...draft, id: draft.id ?? newId(), updatedAt: Date.now() }) as Row<T>;
  await db.transaction("rw", tableOf(table), db.outbox, async () => {
    await tableOf(table).put(row);
    await db.outbox.add({ op: "put", table, id: row.id, row });
  });
  requestSync();
  return row;
}

/** Permanently delete a record (and its child records) here and on the server. */
export async function remove(table: TableName, id: string): Promise<void> {
  await db.transaction("rw", [...TABLE_NAMES.map(tableOf), db.outbox], async () => {
    const found = new Map<string, TableName>();
    const collect = async (t: TableName, recordId: string) => {
      if (found.has(recordId)) return;
      found.set(recordId, t);
      for (const child of CHILDREN[t] ?? []) {
        const childIds = (await tableOf(child.table).where(child.field).equals(recordId).primaryKeys()) as string[];
        for (const childId of childIds) await collect(child.table, childId);
      }
    };
    await collect(table, id);

    const ops: OutboxItem[] = [];
    for (const [recordId, t] of found) {
      await tableOf(t).delete(recordId);
      ops.push({ op: "delete", table: t, id: recordId });
    }
    await db.outbox.bulkAdd(ops);
  });
  requestSync();
}

/** + for money put in, - for money given back. */
const signed = (entry?: Pick<InvestmentEntry, "kind" | "amount">) =>
  !entry ? 0 : entry.kind === "contribution" ? entry.amount : -entry.amount;

/**
 * Save or delete money put into / taken out of an investment.
 * The investment's current value moves by the same amount, so adding
 * Rs 5,000 does not look like a loss of Rs 5,000.
 * Pass `draft` to save, or only `existing` to delete.
 */
export async function changeInvestmentEntry(investmentId: string, draft: Draft<"investmentEntries"> | null, existing?: InvestmentEntry) {
  await db.transaction("rw", [...TABLE_NAMES.map(tableOf), db.outbox], async () => {
    const investment = await db.investments.get(investmentId);
    if (!investment) throw new Error("This investment was deleted");
    if (draft) await save("investmentEntries", draft);
    else if (existing) await remove("investmentEntries", existing.id);
    const change = signed(draft ?? undefined) - signed(existing);
    if (change !== 0) {
      await save("investments", { ...investment, currentValue: Math.max(investment.currentValue + change, 0) });
    }
  });
}

/**
 * Sync engine (runs in the browser).
 *
 *   outbox (local changes) ──push──►  POST /api/sync  ──pull──► server changes
 *
 * It runs when the app opens, when internet comes back, every minute while the
 * app is open, and shortly after every save/delete. If the device is offline
 * nothing is lost: changes simply wait in the outbox.
 */
import { TABLE_NAMES, type SyncResponse, type TableName } from "@/lib/validation";
import { db, getMeta, setMeta, tableOf } from "./db";
import { markLoggedOut } from "./session";

const BATCH_SIZE = 200;

// ---------- Status that the UI can show ----------

export type SyncStatus = {
  state: "idle" | "syncing" | "offline" | "error" | "logged-out";
  lastSyncedAt: number | null;
  message: string | null;
};

let status: SyncStatus = { state: "idle", lastSyncedAt: null, message: null };
const listeners = new Set<() => void>();

function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  listeners.forEach((listener) => listener());
}

export function subscribeSyncStatus(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSyncStatus() {
  return status;
}

// ---------- Running a sync ----------

let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Ask for a sync soon (several quick saves are sent together). */
export function requestSync(delayMs = 800) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delayMs);
}

/** Sync right now. Safe to call many times: only one sync runs at a time. */
export function syncNow(): Promise<void> {
  if (!running) {
    running = doSync().finally(() => {
      running = null;
    });
  }
  return running;
}

async function doSync() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    setStatus({ state: "offline", message: null });
    return;
  }
  setStatus({ state: "syncing", message: null });

  try {
    // Loop only when there are more than BATCH_SIZE changes waiting.
    for (let round = 0; round < 50; round++) {
      const ops = await db.outbox.orderBy("seq").limit(BATCH_SIZE).toArray();
      const since = (await getMeta<number>("cursor")) ?? 0;

      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ since, ops: ops.map((op) => ({ op: op.op, table: op.table, id: op.id, row: op.row })) }),
      });

      if (response.status === 401) {
        markLoggedOut();
        setStatus({ state: "logged-out", message: "Please log in again to sync." });
        return;
      }
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Sync failed (${response.status})`);
      }

      const data = (await response.json()) as SyncResponse;
      await applyServerChanges(
        ops.map((op) => op.seq!),
        data,
      );

      if (ops.length < BATCH_SIZE) break;
    }
    const now = Date.now();
    await setMeta("lastSyncedAt", now);
    setStatus({ state: "idle", lastSyncedAt: now, message: null });
  } catch (error) {
    // fetch() throws a TypeError when the server cannot be reached at all
    // (no internet, Wi-Fi without internet, server down): treat that as offline.
    const offline = (typeof navigator !== "undefined" && !navigator.onLine) || error instanceof TypeError;
    setStatus({
      state: offline ? "offline" : "error",
      message: offline ? null : error instanceof Error ? error.message : "Sync failed",
    });
  }
}

async function applyServerChanges(sentSeqs: number[], data: SyncResponse) {
  await db.transaction("rw", [...TABLE_NAMES.map(tableOf), db.outbox, db.meta], async () => {
    // The server has these now.
    await db.outbox.bulkDelete(sentSeqs);

    // Records edited locally after the request was sent must not be overwritten.
    const pending = new Set((await db.outbox.toArray()).map((op) => op.id));

    for (const name of TABLE_NAMES) {
      const table = tableOf(name);
      if (data.full) {
        const localIds = (await table.toCollection().primaryKeys()) as string[];
        await table.bulkDelete(localIds.filter((id) => !pending.has(id)));
      }
      const rows = (data.changes[name] as { id: string }[]).filter((row) => !pending.has(row.id));
      if (rows.length) await table.bulkPut(rows);
    }

    for (const { table, id } of data.deletes) {
      if (!pending.has(id)) await tableOf(table as TableName).delete(id);
    }

    await db.meta.put({ key: "cursor", value: data.cursor });
  });
}

/** Start automatic syncing. Returns a function that stops it. */
export function startAutoSync() {
  void getMeta<number>("lastSyncedAt").then((at) => setStatus({ lastSyncedAt: at ?? null }));
  void syncNow();

  const onOnline = () => void syncNow();
  const onOffline = () => setStatus({ state: "offline", message: null });
  const onVisible = () => document.visibilityState === "visible" && void syncNow();
  const interval = setInterval(() => void syncNow(), 60_000);

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(interval);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Send EVERY local record to the server again. Needed after switching to a new,
 * empty database, because a normal sync only sends new changes.
 * Safe on the same database too: the newest version of a record always wins.
 */
export async function uploadEverything() {
  await running; // let a sync that already started finish first
  await db.transaction("rw", [...TABLE_NAMES.map(tableOf), db.outbox, db.meta], async () => {
    const pending = new Set((await db.outbox.toArray()).map((op) => op.id));
    for (const table of TABLE_NAMES) {
      const rows = ((await tableOf(table).toArray()) as { id: string }[]).filter((row) => !pending.has(row.id));
      await db.outbox.bulkAdd(rows.map((row) => ({ op: "put" as const, table, id: row.id, row })));
    }
    await db.meta.delete("cursor"); // start fresh with this database
  });
  await syncNow();
}

/** Wipe everything stored on this device (used on logout). */
export async function clearLocalData() {
  await db.transaction("rw", [...TABLE_NAMES.map(tableOf), db.outbox, db.meta], async () => {
    await Promise.all([...TABLE_NAMES.map((name) => tableOf(name).clear()), db.outbox.clear(), db.meta.clear()]);
  });
  setStatus({ state: "idle", lastSyncedAt: null, message: null });
}

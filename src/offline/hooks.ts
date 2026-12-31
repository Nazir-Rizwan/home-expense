"use client";
/**
 * React hooks for reading local data.
 * useLiveQuery re-renders the component automatically whenever the data
 * changes (after a save, a delete, or a sync from another device).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useSyncExternalStore } from "react";
import type { Row, TableName } from "@/lib/validation";
import { db, tableOf } from "./db";
import { isLoggedIn, subscribeSession } from "./session";
import { getSyncStatus, subscribeSyncStatus } from "./sync";

/** All records of a table. `undefined` while loading. */
export function useTable<T extends TableName>(name: T): Row<T>[] | undefined {
  return useLiveQuery(() => tableOf(name).toArray() as Promise<Row<T>[]>, [name]);
}

/** Number of local changes not yet sent to the server. */
export function usePendingCount(): number {
  return useLiveQuery(() => db.outbox.count(), []) ?? 0;
}

export function useSyncStatus() {
  return useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
}

const noop = () => () => {};

/** false during server rendering, true in the browser. */
export function useIsClient() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function useLoggedIn() {
  return useSyncExternalStore(subscribeSession, isLoggedIn, () => false);
}

/** Map of id -> record, handy for showing names. */
export function byId<T extends { id: string }>(rows: T[] | undefined): Map<string, T> {
  return new Map((rows ?? []).map((row) => [row.id, row]));
}

/**
 * The LOCAL database that lives inside the browser (IndexedDB, via Dexie.js).
 *
 * The whole UI reads and writes ONLY this database. That is why the app works
 * the same with or without internet. The sync engine (./sync.ts) copies
 * changes between this database and the server in the background.
 *
 * In the `stores` strings below, the first field is the primary key and the
 * others are indexes (fields we search by). Other fields are stored too,
 * they just are not indexed.
 */
import Dexie, { type EntityTable } from "dexie";
import type {
  Committee,
  CommitteeMember,
  CommitteePayment,
  Investment,
  InvestmentEntry,
  Loan,
  LoanPayment,
  Person,
  SyncOp,
  TableName,
  Transaction,
} from "@/lib/validation";

/** A change waiting to be sent to the server. */
export type OutboxItem = { seq?: number; op: SyncOp["op"]; table: TableName; id: string; row?: unknown };

class LocalDb extends Dexie {
  people!: EntityTable<Person, "id">;
  transactions!: EntityTable<Transaction, "id">;
  loans!: EntityTable<Loan, "id">;
  loanPayments!: EntityTable<LoanPayment, "id">;
  committees!: EntityTable<Committee, "id">;
  committeeMembers!: EntityTable<CommitteeMember, "id">;
  committeePayments!: EntityTable<CommitteePayment, "id">;
  investments!: EntityTable<Investment, "id">;
  investmentEntries!: EntityTable<InvestmentEntry, "id">;
  outbox!: EntityTable<OutboxItem, "seq">;
  meta!: EntityTable<{ key: string; value: unknown }, "key">;

  constructor() {
    super("home-ledger");
    // To add a table later, add a new this.version(N).stores({...}) at the end; never edit old versions.
    this.version(1).stores({
      people: "id, name",
      transactions: "id, date, type, personId",
      loans: "id, personId, direction",
      loanPayments: "id, loanId",
      committees: "id",
      committeeMembers: "id, committeeId, personId",
      committeePayments: "id, committeeId, memberId, month",
      investments: "id",
      outbox: "++seq, id",
      meta: "key",
    });
    // Version 2: money put into investments by me and by partners.
    this.version(2).stores({ investmentEntries: "id, investmentId, personId" });
  }
}

export const db = new LocalDb();

export function tableOf(name: TableName) {
  return db.table(name);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

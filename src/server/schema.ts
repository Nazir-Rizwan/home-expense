/**
 * Postgres tables (Drizzle ORM). Works the same on Neon, Supabase or any Postgres.
 *
 * Every synced table has:
 *   id         - UUID created on the device (so records can be created offline)
 *   updated_at - when the record was last edited on a device (conflict resolution)
 *   synced_at  - when the SERVER last stored it (used to find "what changed since X")
 *
 * There are no foreign keys on purpose: devices sync in any order while offline,
 * and the app itself deletes child rows (e.g. repayments of a deleted loan).
 * Field rules (allowed values, lengths) live in src/lib/validation.ts.
 *
 * After changing this file run:  npm run db:generate  then  npm run db:migrate
 */
import { bigint, date, index, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";

const money = (name: string) => bigint(name, { mode: "number" });

function syncColumns() {
  return {
    id: uuid("id").primaryKey(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    syncedAt: bigint("synced_at", { mode: "number" }).notNull(),
  };
}

export const people = pgTable(
  "people",
  {
    ...syncColumns(),
    name: text("name").notNull(),
    phone: text("phone"),
    note: text("note"),
  },
  (t) => [index("people_synced_at_idx").on(t.syncedAt)],
);

export const transactions = pgTable(
  "transactions",
  {
    ...syncColumns(),
    type: text("type").notNull(), // expense | income
    amount: money("amount").notNull(), // paisa
    category: text("category").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    method: text("method").notNull(),
    txnRef: text("txn_ref"),
    personId: uuid("person_id"),
    note: text("note"),
  },
  (t) => [index("transactions_synced_at_idx").on(t.syncedAt), index("transactions_date_idx").on(t.date)],
);

export const loans = pgTable(
  "loans",
  {
    ...syncColumns(),
    personId: uuid("person_id").notNull(),
    direction: text("direction").notNull(), // given | taken
    amount: money("amount").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    monthlyAmount: money("monthly_amount"), // agreed monthly return (optional)
    note: text("note"),
  },
  (t) => [index("loans_synced_at_idx").on(t.syncedAt)],
);

export const loanPayments = pgTable(
  "loan_payments",
  {
    ...syncColumns(),
    loanId: uuid("loan_id").notNull(),
    amount: money("amount").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    method: text("method").notNull(),
    txnRef: text("txn_ref"),
    note: text("note"),
  },
  (t) => [index("loan_payments_synced_at_idx").on(t.syncedAt)],
);

export const committees = pgTable(
  "committees",
  {
    ...syncColumns(),
    name: text("name").notNull(),
    monthlyAmount: money("monthly_amount").notNull(),
    totalMembers: integer("total_members").notNull(),
    startMonth: text("start_month").notNull(), // YYYY-MM
    myRole: text("my_role").notNull(), // organizer | member
    note: text("note"),
  },
  (t) => [index("committees_synced_at_idx").on(t.syncedAt)],
);

export const committeeMembers = pgTable(
  "committee_members",
  {
    ...syncColumns(),
    committeeId: uuid("committee_id").notNull(),
    personId: uuid("person_id"), // null = me
    payoutTurn: integer("payout_turn"),
  },
  (t) => [index("committee_members_synced_at_idx").on(t.syncedAt)],
);

export const committeePayments = pgTable(
  "committee_payments",
  {
    ...syncColumns(),
    committeeId: uuid("committee_id").notNull(),
    memberId: uuid("member_id").notNull(),
    kind: text("kind").notNull(), // installment | payout
    month: text("month").notNull(), // YYYY-MM
    amount: money("amount").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    method: text("method").notNull(),
    txnRef: text("txn_ref"),
    note: text("note"),
  },
  (t) => [index("committee_payments_synced_at_idx").on(t.syncedAt)],
);

export const investments = pgTable(
  "investments",
  {
    ...syncColumns(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    platform: text("platform"),
    invested: money("invested").notNull(),
    currentValue: money("current_value").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    status: text("status").notNull(), // active | sold
    note: text("note"),
  },
  (t) => [index("investments_synced_at_idx").on(t.syncedAt)],
);

export const investmentEntries = pgTable(
  "investment_entries",
  {
    ...syncColumns(),
    investmentId: uuid("investment_id").notNull(),
    personId: uuid("person_id"), // null = me
    kind: text("kind").notNull(), // contribution | withdrawal
    amount: money("amount").notNull(),
    month: text("month"), // YYYY-MM, null = one-time
    date: date("date", { mode: "string" }).notNull(),
    method: text("method").notNull(),
    txnRef: text("txn_ref"),
    note: text("note"),
  },
  (t) => [index("investment_entries_synced_at_idx").on(t.syncedAt)],
);

/**
 * When a record is deleted it is REALLY deleted from its table.
 * Only its id is kept here for 30 days so your other devices learn about
 * the delete; after that this row is removed too.
 */
export const deletedLog = pgTable(
  "deleted_log",
  {
    id: uuid("id").primaryKey(),
    tableName: text("table_name").notNull(),
    deletedAt: bigint("deleted_at", { mode: "number" }).notNull(),
  },
  (t) => [index("deleted_log_deleted_at_idx").on(t.deletedAt)],
);

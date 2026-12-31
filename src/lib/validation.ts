/**
 * ONE place that describes every record the app stores.
 *
 * These Zod schemas are used on BOTH sides:
 *  - in the browser, before a record is saved to the local (offline) database
 *  - on the server, before a synced record is written to Postgres
 *
 * The TypeScript types (Person, Transaction, ...) are generated from them,
 * so the shape of a record is defined only once.
 *
 * Money is always stored in PAISA (whole numbers): Rs 1,250.50 -> 125050.
 * That avoids floating-point rounding errors and keeps rows small.
 */
import { z } from "zod";

// ---------- Fixed choices (enums) ----------

export const METHODS = ["cash", "bank", "jazzcash", "easypaisa", "card", "other"] as const;
export const TRANSACTION_TYPES = ["expense", "income"] as const;
export const LOAN_DIRECTIONS = ["given", "taken"] as const; // given = maine diya, taken = maine liya
export const COMMITTEE_ROLES = ["organizer", "member"] as const;
export const COMMITTEE_PAYMENT_KINDS = ["installment", "payout"] as const;
export const INVESTMENT_KINDS = ["stock", "mutual_fund", "gold", "crypto", "savings", "property", "other"] as const;
export const INVESTMENT_STATUSES = ["active", "sold"] as const;
export const INVESTMENT_ENTRY_KINDS = ["contribution", "withdrawal"] as const; // money put in / given back

// ---------- Reusable field rules ----------

const id = z.uuid();
const amount = z.number().int().positive().max(100_000_000_000_00); // paisa, up to 100 billion rupees
const optionalAmount = z.number().int().min(0).max(100_000_000_000_00);
const day = z.iso.date(); // "YYYY-MM-DD"
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM");
const text = (max: number) => z.string().trim().max(max).nullable();

/** Every synced record has these two fields. */
const base = {
  id,
  updatedAt: z.number().int().positive(), // ms timestamp of the last edit (used to resolve conflicts)
};

// ---------- Tables ----------

export const schemas = {
  /** Anyone you deal with: relative, friend, committee member, shopkeeper... */
  people: z.object({
    ...base,
    name: z.string().trim().min(1, "Name is required").max(100),
    phone: text(30),
    note: text(500),
  }),

  /** Daily income and expense entries. */
  transactions: z.object({
    ...base,
    type: z.enum(TRANSACTION_TYPES),
    amount,
    category: z.string().trim().min(1, "Category is required").max(50),
    date: day,
    method: z.enum(METHODS),
    txnRef: text(100), // bank / JazzCash / Easypaisa transaction id (optional)
    personId: id.nullable(),
    note: text(500),
  }),

  /** Udhar: money you gave to someone, or took from someone. */
  loans: z.object({
    ...base,
    personId: id,
    direction: z.enum(LOAN_DIRECTIONS),
    amount,
    date: day,
    dueDate: day.nullable(),
    // Agreed amount to return every month (optional). default(null) keeps
    // records saved by an older version of the app valid.
    monthlyAmount: amount.nullable().default(null),
    note: text(500),
  }),

  /** Repayments against an udhar entry (partial or full). */
  loanPayments: z.object({
    ...base,
    loanId: id,
    amount,
    date: day,
    method: z.enum(METHODS),
    txnRef: text(100),
    note: text(500),
  }),

  /** Committee / BC: a group that saves a fixed amount every month. */
  committees: z.object({
    ...base,
    name: z.string().trim().min(1, "Name is required").max(100),
    monthlyAmount: amount, // what each member pays per month
    totalMembers: z.number().int().min(1).max(100), // also the number of months
    startMonth: month,
    myRole: z.enum(COMMITTEE_ROLES),
    note: text(500),
  }),

  /** Members of a committee. personId = null means "me". */
  committeeMembers: z.object({
    ...base,
    committeeId: id,
    personId: id.nullable(),
    payoutTurn: z.number().int().min(1).max(100).nullable(), // which month this member receives the pot
  }),

  /** Monthly installments paid in, and payouts given out. */
  committeePayments: z.object({
    ...base,
    committeeId: id,
    memberId: id,
    kind: z.enum(COMMITTEE_PAYMENT_KINDS),
    month,
    amount,
    date: day,
    method: z.enum(METHODS),
    txnRef: text(100),
    note: text(500),
  }),

  /** Stock market, gold, mutual funds... one row per holding. */
  investments: z.object({
    ...base,
    name: z.string().trim().min(1, "Name is required").max(100), // e.g. "ENGRO" or "Meezan Fund"
    kind: z.enum(INVESTMENT_KINDS),
    platform: text(100), // broker / app
    invested: optionalAmount, // MY starting amount (0 if all money comes in through investmentEntries)
    currentValue: optionalAmount, // worth now, for everybody's money together
    date: day,
    status: z.enum(INVESTMENT_STATUSES),
    note: text(500),
  }),

  /** Money put into (or given back from) an investment, by me or by a partner. */
  investmentEntries: z.object({
    ...base,
    investmentId: id,
    personId: id.nullable(), // null = me
    kind: z.enum(INVESTMENT_ENTRY_KINDS),
    amount,
    month: month.nullable(), // "2026-12" = monthly share for that month, null = one-time
    date: day,
    method: z.enum(METHODS),
    txnRef: text(100),
    note: text(500), // purpose
  }),
} as const;

export type TableName = keyof typeof schemas;
export const TABLE_NAMES = Object.keys(schemas) as TableName[];
export type Row<T extends TableName> = z.infer<(typeof schemas)[T]>;

export type Person = Row<"people">;
export type Transaction = Row<"transactions">;
export type Loan = Row<"loans">;
export type LoanPayment = Row<"loanPayments">;
export type Committee = Row<"committees">;
export type CommitteeMember = Row<"committeeMembers">;
export type CommitteePayment = Row<"committeePayments">;
export type Investment = Row<"investments">;

export type InvestmentEntry = Row<"investmentEntries">;

export type Method = (typeof METHODS)[number];
export type InvestmentKind = (typeof INVESTMENT_KINDS)[number];

// ---------- Sync request (browser -> server) ----------

export const syncOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("put"), table: z.enum(TABLE_NAMES), id, row: z.unknown() }),
  z.object({ op: z.literal("delete"), table: z.enum(TABLE_NAMES), id }),
]);
export type SyncOp = z.infer<typeof syncOpSchema>;

export const syncRequestSchema = z.object({
  since: z.number().int().min(0), // server cursor from the previous sync (0 = never synced)
  ops: z.array(syncOpSchema).max(500),
});

export type SyncResponse = {
  cursor: number;
  full: boolean; // true = "replace everything you have with this"
  changes: { [K in TableName]: Row<K>[] };
  deletes: { table: TableName; id: string }[];
};

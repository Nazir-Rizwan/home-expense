/** Checks the money calculations. Run:  npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { investmentSummary, investmentTotals, monthlyReturn, personLedger, splitRepayment, udharMonth, withBalances } from "../src/lib/calc";
import type { Investment, InvestmentEntry, Loan, LoanPayment } from "../src/lib/validation";

const loan = (id: string, amount: number, date: string, extra: Partial<Loan> = {}): Loan => ({
  id, updatedAt: 1, personId: "ali", direction: "given", amount, date, dueDate: null, monthlyAmount: null, note: null, ...extra,
});
const pay = (loanId: string, amount: number, date: string): LoanPayment => ({
  id: `${loanId}-${date}-${amount}`, updatedAt: 1, loanId, amount, date, method: "cash", txnRef: null, note: null,
});
const investment = (invested: number, currentValue: number): Investment => ({
  id: "i", updatedAt: 1, name: "ENGRO", kind: "stock", platform: null, invested, currentValue, date: "2026-01-01", status: "active", note: null,
});
const entry = (personId: string | null, kind: InvestmentEntry["kind"], amount: number): InvestmentEntry => ({
  id: `${personId}-${kind}-${amount}`, updatedAt: 1, investmentId: "i", personId, kind, amount, month: null, date: "2026-02-01", method: "cash", txnRef: null, note: null,
});

test("person ledger shows lent, returned and left for every month", () => {
  const loans = [loan("a", 5000, "2026-01-05"), loan("b", 5000, "2026-02-05"), loan("x", 900, "2026-02-05", { direction: "taken" })];
  const ledger = personLedger(loans, [pay("a", 2000, "2026-02-20"), pay("a", 1000, "2026-04-01")], "ali", "given");
  assert.deepEqual(ledger.months, [
    { month: "2026-01", lent: 5000, returned: 0, left: 5000 },
    { month: "2026-02", lent: 5000, returned: 2000, left: 8000 },
    { month: "2026-04", lent: 0, returned: 1000, left: 7000 },
  ]);
  assert.equal(ledger.left, 7000);
});

test("month record keeps both directions apart", () => {
  const loans = [loan("a", 5000, "2026-01-05"), loan("x", 900, "2026-02-05", { direction: "taken" })];
  const row = udharMonth(loans, [pay("a", 500, "2026-02-10"), pay("x", 100, "2026-02-11")], "2026-02");
  assert.deepEqual(row, { month: "2026-02", given: 0, gotBack: 500, taken: 900, paidBack: 100, receivable: 4500, payable: 800 });
});

test("a repayment is split over the oldest udhar first", () => {
  const loans = withBalances([loan("new", 5000, "2026-02-01"), loan("old", 3000, "2026-01-01")], [], "2026-03-01");
  assert.deepEqual(splitRepayment(loans, 4000), [{ loanId: "old", amount: 3000 }, { loanId: "new", amount: 1000 }]);
});

test("monthly return expects only what is left in the last month", () => {
  const payments = [pay("a", 4500, "2026-01-20")];
  const [l] = withBalances([loan("a", 5000, "2026-01-05", { monthlyAmount: 1000 })], payments, "2026-02-01");
  assert.deepEqual(monthlyReturn(l, payments, "2026-02"), { expected: 500, received: 0, done: false });
});

test("partners share profit by money put in, and giving money back changes only that partner", () => {
  const start = investmentSummary(investment(5000, 20000), [entry("ali", "contribution", 5000)]);
  assert.deepEqual(start.shares.map((s) => [s.personId, s.value, s.profit]), [[null, 10000, 5000], ["ali", 10000, 5000]]);
  const after = investmentSummary(investment(5000, 15000), [entry("ali", "contribution", 5000), entry("ali", "withdrawal", 5000)]);
  assert.deepEqual(after.shares.map((s) => [s.personId, s.value, s.profit]), [[null, 10000, 5000], ["ali", 5000, 5000]]);
  const totals = investmentTotals([investment(5000, 20000)], [entry("ali", "contribution", 5000)]);
  assert.equal(totals.mine.current, 10000);
  assert.equal(totals.total.current, 20000);
});

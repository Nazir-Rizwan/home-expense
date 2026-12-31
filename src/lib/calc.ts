/**
 * Calculations used by the dashboard and pages.
 * Pure functions: they take records and return numbers, nothing else.
 */
import { addMonths, monthsBetween } from "./format";
import type { Committee, CommitteeMember, CommitteePayment, Investment, InvestmentEntry, Loan, LoanPayment, Transaction } from "./validation";

// ---------- Income & expense ----------

export function monthTotals(transactions: Transaction[], month: string) {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (!t.date.startsWith(month)) continue;
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

/** Expense per category for one month, biggest first. */
export function expenseByCategory(transactions: Transaction[], month: string) {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type === "expense" && t.date.startsWith(month)) {
      totals.set(t.category, (totals.get(t.category) ?? 0) + t.amount);
    }
  }
  return [...totals.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Income and expense for the last `count` months, oldest first. */
export function lastMonths(transactions: Transaction[], currentMonth: string, count = 6) {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(currentMonth, i - count + 1);
    return { month, ...monthTotals(transactions, month) };
  });
}

// ---------- Udhar (loans) ----------

export type LoanWithBalance = Loan & { paid: number; remaining: number; overdue: boolean };

export function withBalances(loans: Loan[], payments: LoanPayment[], todayDate: string): LoanWithBalance[] {
  const paidByLoan = new Map<string, number>();
  for (const p of payments) paidByLoan.set(p.loanId, (paidByLoan.get(p.loanId) ?? 0) + p.amount);
  return loans.map((loan) => {
    const paid = paidByLoan.get(loan.id) ?? 0;
    const remaining = Math.max(loan.amount - paid, 0);
    return { ...loan, paid, remaining, overdue: remaining > 0 && !!loan.dueDate && loan.dueDate < todayDate };
  });
}

/** receivable = lena hai (you gave), payable = dena hai (you took) */
export function loanTotals(loans: LoanWithBalance[]) {
  let receivable = 0;
  let payable = 0;
  for (const l of loans) {
    if (l.direction === "given") receivable += l.remaining;
    else payable += l.remaining;
  }
  return { receivable, payable };
}

/** Udhar activity of one month, and what was still left at the end of it. */
export function udharMonth(loans: Loan[], payments: LoanPayment[], month: string) {
  const directionOf = new Map(loans.map((l) => [l.id, l.direction]));
  const row = { month, given: 0, gotBack: 0, taken: 0, paidBack: 0, receivable: 0, payable: 0 };
  for (const l of loans) {
    const m = l.date.slice(0, 7);
    if (m > month) continue;
    if (l.direction === "given") row.receivable += l.amount;
    else row.payable += l.amount;
    if (m === month) {
      if (l.direction === "given") row.given += l.amount;
      else row.taken += l.amount;
    }
  }
  for (const p of payments) {
    const m = p.date.slice(0, 7);
    const direction = directionOf.get(p.loanId);
    if (m > month || !direction) continue;
    if (direction === "given") row.receivable -= p.amount;
    else row.payable -= p.amount;
    if (m === month) {
      if (direction === "given") row.gotBack += p.amount;
      else row.paidBack += p.amount;
    }
  }
  return row;
}

/** One person's udhar in one direction: totals plus a row for every month with activity (oldest first). */
export function personLedger(loans: Loan[], payments: LoanPayment[], personId: string, direction: Loan["direction"]) {
  const theirs = loans.filter((l) => l.personId === personId && l.direction === direction);
  const ids = new Set(theirs.map((l) => l.id));
  const paid = payments.filter((p) => ids.has(p.loanId));
  const months = [...new Set([...theirs, ...paid].map((r) => r.date.slice(0, 7)))].sort().map((month) => {
    const m = udharMonth(theirs, paid, month);
    return direction === "given"
      ? { month, lent: m.given, returned: m.gotBack, left: m.receivable }
      : { month, lent: m.taken, returned: m.paidBack, left: m.payable };
  });
  const lent = theirs.reduce((sum, l) => sum + l.amount, 0);
  const returned = paid.reduce((sum, p) => sum + p.amount, 0);
  return { lent, returned, left: lent - returned, months };
}

/** Splits one repayment over several udhar entries, oldest first. */
export function splitRepayment(loans: LoanWithBalance[], amount: number): { loanId: string; amount: number }[] {
  const parts: { loanId: string; amount: number }[] = [];
  let rest = amount;
  for (const loan of [...loans].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt)) {
    const part = Math.min(loan.remaining, rest);
    if (part > 0) parts.push({ loanId: loan.id, amount: part });
    rest -= part;
  }
  return parts;
}

/** For an udhar with an agreed monthly return: how much is expected and received this month. */
export function monthlyReturn(loan: LoanWithBalance, payments: LoanPayment[], month: string) {
  if (!loan.monthlyAmount || loan.date.slice(0, 7) > month) return null;
  const received = payments.filter((p) => p.loanId === loan.id && p.date.startsWith(month)).reduce((sum, p) => sum + p.amount, 0);
  // The last instalment can be smaller than the agreed amount.
  const expected = Math.min(loan.monthlyAmount, loan.remaining + received);
  return expected > 0 ? { expected, received, done: received >= expected } : null;
}

// ---------- Committee ----------

/** Month number (1..totalMembers) of a committee for a given month, or null if not running. */
export function committeeMonthNumber(committee: Committee, month: string): number | null {
  const n = monthsBetween(committee.startMonth, month) + 1;
  return n >= 1 && n <= committee.totalMembers ? n : null;
}

export function committeeEndMonth(committee: Committee): string {
  return addMonths(committee.startMonth, committee.totalMembers - 1);
}

export function committeeMonthStatus(
  committee: Committee,
  members: CommitteeMember[],
  payments: CommitteePayment[],
  month: string,
) {
  const mine = members.filter((m) => m.committeeId === committee.id);
  const monthPayments = payments.filter((p) => p.committeeId === committee.id && p.month === month);
  const paidMemberIds = new Set(monthPayments.filter((p) => p.kind === "installment").map((p) => p.memberId));
  const collected = monthPayments.filter((p) => p.kind === "installment").reduce((sum, p) => sum + p.amount, 0);
  const payout = monthPayments.find((p) => p.kind === "payout") ?? null;
  const number = committeeMonthNumber(committee, month);
  const payoutMember = number ? (mine.find((m) => m.payoutTurn === number) ?? null) : null;
  const me = mine.find((m) => m.personId === null) ?? null;
  return {
    number,
    members: mine,
    paidMemberIds,
    paidCount: mine.filter((m) => paidMemberIds.has(m.id)).length,
    collected,
    payout,
    payoutMember,
    iPaid: me ? paidMemberIds.has(me.id) : false,
    myTurn: me?.payoutTurn ? addMonths(committee.startMonth, me.payoutTurn - 1) : null,
  };
}

// ---------- Investments ----------

export type InvestmentShare = {
  personId: string | null; // null = me
  putIn: number;
  takenOut: number;
  percent: number; // part of all money put in
  value: number; // what their part is worth now
  profit: number;
};

/**
 * Who put in how much, and what each part is worth now.
 *
 * Simple rule: profit and loss are shared by HOW MUCH each person put in,
 * not by WHEN they put it in. Money already given back is counted for the
 * person who received it, so all shares always add up to the current value.
 */
export function investmentSummary(investment: Investment, allEntries: InvestmentEntry[]) {
  const entries = allEntries.filter((e) => e.investmentId === investment.id);
  const people = new Map<string | null, { putIn: number; takenOut: number }>();
  const add = (personId: string | null, putIn: number, takenOut: number) => {
    const p = people.get(personId) ?? { putIn: 0, takenOut: 0 };
    people.set(personId, { putIn: p.putIn + putIn, takenOut: p.takenOut + takenOut });
  };
  if (investment.invested > 0) add(null, investment.invested, 0);
  for (const e of entries) add(e.personId, e.kind === "contribution" ? e.amount : 0, e.kind === "withdrawal" ? e.amount : 0);

  const totals = [...people.values()];
  const putIn = totals.reduce((sum, p) => sum + p.putIn, 0);
  const takenOut = totals.reduce((sum, p) => sum + p.takenOut, 0);
  const worth = investment.currentValue + takenOut; // everything the money has become so far
  const shares: InvestmentShare[] = [...people.entries()]
    .map(([personId, p]) => {
      const part = putIn ? p.putIn / putIn : 0;
      const total = Math.round(worth * part);
      return { personId, ...p, percent: part * 100, value: total - p.takenOut, profit: total - p.putIn };
    })
    .sort((a, b) => Number(b.personId === null) - Number(a.personId === null) || b.putIn - a.putIn);
  const profit = worth - putIn;
  return { entries, shares, putIn, takenOut, current: investment.currentValue, profit, percent: putIn ? (profit / putIn) * 100 : 0 };
}

/** Totals of everything still held: all money together, and only my part. */
export function investmentTotals(investments: Investment[], entries: InvestmentEntry[]) {
  const total = { putIn: 0, current: 0, profit: 0 };
  const mine = { putIn: 0, current: 0, profit: 0 };
  for (const i of investments) {
    if (i.status !== "active") continue;
    const summary = investmentSummary(i, entries);
    total.putIn += summary.putIn;
    total.current += summary.current;
    total.profit += summary.profit;
    const me = summary.shares.find((s) => s.personId === null);
    if (me) {
      mine.putIn += me.putIn;
      mine.current += me.value;
      mine.profit += me.profit;
    }
  }
  const percent = (t: { putIn: number; profit: number }) => (t.putIn ? (t.profit / t.putIn) * 100 : 0);
  return { total: { ...total, percent: percent(total) }, mine: { ...mine, percent: percent(mine) } };
}

/** Investment money per month: put in and given back, by me and by partners. */
export function investmentMonth(investments: Investment[], entries: InvestmentEntry[], month: string) {
  const row = { mine: 0, partners: 0, givenBack: 0 };
  for (const i of investments) if (i.date.startsWith(month)) row.mine += i.invested;
  for (const e of entries) {
    // Grouped by the date the money moved, like everything else on the monthly record.
    if (!e.date.startsWith(month)) continue;
    if (e.kind === "withdrawal") row.givenBack += e.amount;
    else if (e.personId === null) row.mine += e.amount;
    else row.partners += e.amount;
  }
  return row;
}

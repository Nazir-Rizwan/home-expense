"use client";
/**
 * Monthly record: everything that happened in one month, from every module,
 * and a 12-month overview. Nothing is stored for this page: it is calculated
 * from the other records, so it uses no database space.
 */
import { useState } from "react";
import { Button, Card, cn, Input, Loading, Money, PageHeader, StatCard } from "@/components/ui";
import { investmentMonth, monthTotals, udharMonth } from "@/lib/calc";
import { addMonths, formatDate, formatMoney, formatMonth, thisMonth } from "@/lib/format";
import { byId, useTable } from "@/offline/hooks";

type Activity = { id: string; date: string; title: string; detail: string; amount: number };

export default function MonthlyPage() {
  const [month, setMonth] = useState(thisMonth());
  const transactions = useTable("transactions");
  const loans = useTable("loans");
  const loanPayments = useTable("loanPayments");
  const people = useTable("people");
  const committees = useTable("committees");
  const members = useTable("committeeMembers");
  const committeePayments = useTable("committeePayments");
  const investments = useTable("investments");
  const entries = useTable("investmentEntries");

  if (!transactions || !loans || !loanPayments || !people || !committees || !members || !committeePayments || !investments || !entries) {
    return <Loading />;
  }

  const peopleById = byId(people);
  const loansById = byId(loans);
  const committeesById = byId(committees);
  const membersById = byId(members);
  const investmentsById = byId(investments);
  const who = (personId: string | null | undefined) => (personId === null ? "Me" : (peopleById.get(personId ?? "")?.name ?? "Unknown"));
  const detail = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

  const activities: Activity[] = [
    ...transactions.map((t) => ({
      id: t.id,
      date: t.date,
      title: `${t.type === "income" ? "Income" : "Expense"}: ${t.category}`,
      detail: detail(t.personId && who(t.personId), t.note),
      amount: t.amount,
    })),
    ...loans.map((l) => ({
      id: l.id,
      date: l.date,
      title: l.direction === "given" ? `Udhar given to ${who(l.personId)}` : `Udhar taken from ${who(l.personId)}`,
      detail: detail(l.note),
      amount: l.amount,
    })),
    ...loanPayments.flatMap((p) => {
      const loan = loansById.get(p.loanId);
      if (!loan) return [];
      const title = loan.direction === "given" ? `${who(loan.personId)} returned udhar` : `Udhar paid back to ${who(loan.personId)}`;
      return [{ id: p.id, date: p.date, title, detail: detail(p.txnRef && `Ref ${p.txnRef}`, p.note), amount: p.amount }];
    }),
    ...committeePayments.map((p) => ({
      id: p.id,
      date: p.date,
      title: `Committee ${p.kind}: ${who(membersById.get(p.memberId)?.personId)}`,
      detail: detail(committeesById.get(p.committeeId)?.name, `for ${formatMonth(p.month)}`, p.txnRef && `Ref ${p.txnRef}`, p.note),
      amount: p.amount,
    })),
    ...investments
      .filter((i) => i.invested > 0)
      .map((i) => ({ id: i.id, date: i.date, title: `Invested in ${i.name}: Me`, detail: "Starting amount", amount: i.invested })),
    ...entries.map((e) => ({
      id: e.id,
      date: e.date,
      title: `${e.kind === "withdrawal" ? "Given back from" : "Invested in"} ${investmentsById.get(e.investmentId)?.name ?? "investment"}: ${who(e.personId)}`,
      detail: detail(e.month && `for ${formatMonth(e.month)}`, e.txnRef && `Ref ${e.txnRef}`, e.note),
      amount: e.amount,
    })),
  ]
    .filter((a) => a.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));

  const totals = monthTotals(transactions, month);
  const udhar = udharMonth(loans, loanPayments, month);
  const invest = investmentMonth(investments, entries, month);
  const overview = Array.from({ length: 12 }, (_, i) => {
    const m = addMonths(month, -i);
    return { ...monthTotals(transactions, m), ...udharMonth(loans, loanPayments, m), ...investmentMonth(investments, entries, m) };
  });
  const columns = [
    ["Income", "income"],
    ["Expense", "expense"],
    ["Udhar given", "given"],
    ["Received back", "gotBack"],
    ["Udhar taken", "taken"],
    ["Paid back", "paidBack"],
    ["I invested", "mine"],
    ["Partners invested", "partners"],
    ["Lena hai", "receivable"],
    ["Dena hai", "payable"],
  ] as const;

  return (
    <>
      <PageHeader
        title="Monthly record"
        subtitle="Everything that happened in one month"
        action={
          <div className="flex items-center gap-1">
            <Button variant="secondary" size="sm" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
              ←
            </Button>
            <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
            <Button variant="secondary" size="sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
              →
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Income" value={formatMoney(totals.income)} tone="good" />
        <StatCard label="Expense" value={formatMoney(totals.expense)} tone="bad" />
        <StatCard label="Udhar given" value={formatMoney(udhar.given)} hint={`Received back ${formatMoney(udhar.gotBack)}`} />
        <StatCard label="Udhar taken" value={formatMoney(udhar.taken)} hint={`Paid back ${formatMoney(udhar.paidBack)}`} />
        <StatCard label="Lena hai" value={formatMoney(udhar.receivable)} hint="Left at month end" />
        <StatCard label="Dena hai" value={formatMoney(udhar.payable)} hint="Left at month end" />
        <StatCard label="I invested" value={formatMoney(invest.mine)} />
        <StatCard label="Partners invested" value={formatMoney(invest.partners)} hint={invest.givenBack ? `Given back ${formatMoney(invest.givenBack)}` : undefined} />
      </div>

      <Card title={`All records, ${formatMonth(month)} (${activities.length})`} className="mt-4">
        {activities.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Nothing recorded in this month.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activities.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-slate-500">{detail(formatDate(a.date), a.detail)}</p>
                </div>
                <span className="shrink-0">
                  <Money paisa={a.amount} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="12 months" className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 text-left font-medium">Month</th>
                {columns.map(([label, key]) => (
                  <th key={key} className="whitespace-nowrap py-2 pl-4 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.map((row) => (
                <tr key={row.month} className={cn(row.month === month && "bg-emerald-50")}>
                  <td className="whitespace-nowrap py-2 text-left">
                    <button className="font-medium text-emerald-700 hover:underline" onClick={() => setMonth(row.month)}>
                      {formatMonth(row.month)}
                    </button>
                  </td>
                  {columns.map(([, key]) => (
                    <td key={key} className="whitespace-nowrap py-2 pl-4">
                      {row[key] ? formatMoney(row[key]) : "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

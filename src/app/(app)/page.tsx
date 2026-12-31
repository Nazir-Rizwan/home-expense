"use client";
/** Dashboard: this month at a glance. */
import Link from "next/link";
import { BarList, MonthBars } from "@/components/charts";
import { Badge, Card, EmptyState, Loading, Money, PageHeader, StatCard } from "@/components/ui";
import {
  committeeMonthStatus,
  expenseByCategory,
  investmentTotals,
  lastMonths,
  loanTotals,
  monthTotals,
  withBalances,
} from "@/lib/calc";
import { formatDate, formatMoney, formatMonth, formatPercent, thisMonth, today } from "@/lib/format";
import { byId, useTable } from "@/offline/hooks";

export default function DashboardPage() {
  const transactions = useTable("transactions");
  const loans = useTable("loans");
  const loanPayments = useTable("loanPayments");
  const people = useTable("people");
  const committees = useTable("committees");
  const members = useTable("committeeMembers");
  const committeePayments = useTable("committeePayments");
  const investments = useTable("investments");
  const investmentEntries = useTable("investmentEntries");

  if (!transactions || !loans || !loanPayments || !people || !committees || !members || !committeePayments || !investments || !investmentEntries) {
    return <Loading />;
  }

  const month = thisMonth();
  const totals = monthTotals(transactions, month);
  const loansWithBalance = withBalances(loans, loanPayments, today());
  const udhar = loanTotals(loansWithBalance);
  const invest = investmentTotals(investments, investmentEntries).mine; // only my part, not the partners'
  const peopleById = byId(people);

  const openLoans = loansWithBalance
    .filter((l) => l.remaining > 0)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .slice(0, 5);
  const recent = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt).slice(0, 8);
  const runningCommittees = committees
    .map((c) => ({ committee: c, status: committeeMonthStatus(c, members, committeePayments, month) }))
    .filter((c) => c.status.number !== null);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={formatMonth(month)}
        action={<Link href="/monthly" className="text-sm font-medium text-emerald-700 hover:underline">Monthly record →</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Income" value={formatMoney(totals.income)} tone="good" hint="This month" />
        <StatCard label="Expense" value={formatMoney(totals.expense)} tone="bad" hint="This month" />
        <StatCard label="Lena hai" value={formatMoney(udhar.receivable)} tone="warn" hint="Others owe you" />
        <StatCard label="Dena hai" value={formatMoney(udhar.payable)} hint="You owe others" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Balance" value={formatMoney(totals.balance)} tone={totals.balance >= 0 ? "good" : "bad"} hint="Income − expense" />
        <StatCard
          label="My investments"
          value={formatMoney(invest.current)}
          tone={invest.profit >= 0 ? "good" : "bad"}
          hint={invest.putIn ? `${formatPercent(invest.percent)} on ${formatMoney(invest.putIn)}` : "Nothing yet"}
        />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card title="Last 6 months">
          <MonthBars months={lastMonths(transactions, month)} />
        </Card>
        <Card title="Expense by category (this month)">
          {expenseByCategory(transactions, month).length ? (
            <BarList items={expenseByCategory(transactions, month).slice(0, 7)} />
          ) : (
            <p className="py-8 text-center text-sm text-slate-400">No expenses this month.</p>
          )}
        </Card>

        <Card title="Committees this month" action={<Link href="/committee" className="text-xs text-emerald-700 hover:underline">Open</Link>}>
          {runningCommittees.length ? (
            <ul className="divide-y divide-slate-100">
              {runningCommittees.map(({ committee, status }) => (
                <li key={committee.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{committee.name}</p>
                    <p className="text-xs text-slate-500">
                      Month {status.number} of {committee.totalMembers}
                      {status.myTurn && ` · your payout ${formatMonth(status.myTurn)}`}
                    </p>
                  </div>
                  {committee.myRole === "organizer" ? (
                    <Badge tone={status.paidCount === status.members.length ? "good" : "warn"}>
                      {status.paidCount}/{status.members.length} paid
                    </Badge>
                  ) : (
                    <Badge tone={status.iPaid ? "good" : "warn"}>{status.iPaid ? "Paid" : "Not paid"}</Badge>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-slate-400">No running committee.</p>
          )}
        </Card>

        <Card title="Open udhar" action={<Link href="/udhar" className="text-xs text-emerald-700 hover:underline">Open</Link>}>
          {openLoans.length ? (
            <ul className="divide-y divide-slate-100">
              {openLoans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{peopleById.get(loan.personId)?.name ?? "Unknown"}</p>
                    <p className="text-xs text-slate-500">
                      {loan.direction === "given" ? "Owes you" : "You owe"}
                      {loan.dueDate && ` · due ${formatDate(loan.dueDate)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {loan.overdue && <Badge tone="bad">Overdue</Badge>}
                    <Money paisa={loan.remaining} tone={loan.direction === "given" ? "good" : "bad"} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-slate-400">No pending udhar.</p>
          )}
        </Card>
      </div>

      <Card title="Recent entries" className="mt-4" action={<Link href="/transactions" className="text-xs text-emerald-700 hover:underline">See all</Link>}>
        {recent.length ? (
          <ul className="divide-y divide-slate-100">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.category}</p>
                  <p className="truncate text-xs text-slate-500">
                    {formatDate(t.date)}
                    {t.note && ` · ${t.note}`}
                  </p>
                </div>
                <Money paisa={t.type === "income" ? t.amount : -t.amount} tone={t.type === "income" ? "good" : "bad"} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState text="No entries yet. Add your first income or expense." action={<Link href="/transactions" className="text-sm font-medium text-emerald-700">Add entry →</Link>} />
        )}
      </Card>
    </>
  );
}

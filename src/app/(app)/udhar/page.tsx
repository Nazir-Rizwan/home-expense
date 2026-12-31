"use client";
/** Udhar: money you gave (lena hai) and money you took (dena hai), with repayments. */
import { useState } from "react";
import { PersonStatement } from "@/components/PersonStatement";
import { Icon } from "@/components/icons";
import { Badge, Button, cn, confirmDelete, EmptyState, Loading, Modal, Money, PageHeader, StatCard } from "@/components/ui";
import { loanTotals, monthlyReturn, personLedger, withBalances, type LoanWithBalance } from "@/lib/calc";
import { formatDate, formatMoney, METHOD_LABELS, thisMonth, today } from "@/lib/format";
import type { Loan, LoanPayment, Person } from "@/lib/validation";
import { byId, useTable } from "@/offline/hooks";
import { remove } from "@/offline/repo";
import { LoanForm, LoanPaymentForm } from "./forms";

type Dialog =
  | { kind: "loan"; loan?: Loan; repeat?: Loan }
  | { kind: "payment"; loans: LoanWithBalance[]; payment?: LoanPayment }
  | { kind: "statement"; person: Person }
  | null;

export default function UdharPage() {
  const loans = useTable("loans");
  const payments = useTable("loanPayments");
  const people = useTable("people");
  const [tab, setTab] = useState<Loan["direction"]>("given");
  const [showSettled, setShowSettled] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (!loans || !payments || !people) return <Loading />;

  const peopleById = byId(people);
  const all = withBalances(loans, payments, today());
  const totals = loanTotals(all);
  const rows = all
    .filter((l) => l.direction === tab && (showSettled || l.remaining > 0))
    .sort((a, b) => b.date.localeCompare(a.date));
  const month = thisMonth();
  const persons = [...new Set(rows.map((l) => l.personId))]
    .flatMap((id) => peopleById.get(id) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Udhar"
        subtitle="Money given and taken"
        action={
          <Button onClick={() => setDialog({ kind: "loan" })}>
            <Icon name="plus" className="h-4 w-4" /> Add udhar
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Lena hai" value={formatMoney(totals.receivable)} tone="good" hint="Others owe you" />
        <StatCard label="Dena hai" value={formatMoney(totals.payable)} tone="bad" hint="You owe others" />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/60 p-1 text-sm">
          {(
            [
              ["given", "I gave"],
              ["taken", "I took"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className={cn("rounded-md px-4 py-1.5 font-medium", tab === value ? "bg-white shadow-sm" : "text-slate-500")}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showSettled} onChange={(e) => setShowSettled(e.target.checked)} className="accent-emerald-600" />
          Show settled
        </label>
      </div>

      <div className="mt-4 space-y-3">
        {persons.length > 0 && <h2 className="text-sm font-semibold text-slate-700">By person</h2>}
        {persons.map((person) => {
          const ledger = personLedger(loans, payments, person.id, tab);
          const theirs = all.filter((l) => l.personId === person.id && l.direction === tab);
          const latest = [...theirs].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)[0];
          return (
            <div key={person.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="truncate font-medium">{person.name}</p>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">{tab === "given" ? "I gave" : "I took"}</dt>
                  <dd><Money paisa={ledger.lent} /></dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{tab === "given" ? "Received back" : "Paid back"}</dt>
                  <dd><Money paisa={ledger.returned} /></dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Left</dt>
                  <dd className="font-semibold"><Money paisa={ledger.left} tone={tab === "given" ? "good" : "bad"} /></dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {ledger.left > 0 && (
                  <Button size="sm" onClick={() => setDialog({ kind: "payment", loans: theirs })}>
                    Add repayment
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "loan", repeat: latest })}>
                  {tab === "given" ? "Give again" : "Take again"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "statement", person })}>
                  Monthly statement
                </Button>
              </div>
            </div>
          );
        })}
        {rows.length > 0 && <h2 className="pt-2 text-sm font-semibold text-slate-700">All udhar entries</h2>}
        {rows.length === 0 && <EmptyState text={tab === "given" ? "Nobody owes you money." : "You don't owe anybody."} />}
        {rows.map((loan) => {
          const loanPayments = payments.filter((p) => p.loanId === loan.id).sort((a, b) => b.date.localeCompare(a.date));
          const open = openId === loan.id;
          const thisMonthReturn = monthlyReturn(loan, payments, month);
          return (
            <div key={loan.id} className="rounded-2xl border border-slate-200 bg-white">
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenId(open ? null : loan.id)}>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="truncate">{peopleById.get(loan.personId)?.name ?? "Unknown"}</span>
                    {loan.remaining === 0 ? <Badge tone="good">Settled</Badge> : loan.overdue ? <Badge tone="bad">Overdue</Badge> : null}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {formatDate(loan.date)} · total {formatMoney(loan.amount)}
                    {loan.paid > 0 && ` · returned ${formatMoney(loan.paid)}`}
                    {loan.dueDate && ` · due ${formatDate(loan.dueDate)}`}
                  </p>
                  {thisMonthReturn && (
                    <p className={cn("text-xs", thisMonthReturn.done ? "text-emerald-600" : "text-amber-600")}>
                      This month: {formatMoney(thisMonthReturn.received)} of {formatMoney(thisMonthReturn.expected)} returned
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <Money paisa={loan.remaining} tone={tab === "given" ? "good" : "bad"} />
                  <p className="text-[11px] text-slate-400">remaining</p>
                </div>
              </button>

              {open && (
                <div className="space-y-3 border-t border-slate-100 px-4 py-3">
                  {loan.note && <p className="text-sm text-slate-600">{loan.note}</p>}
                  {loanPayments.length > 0 ? (
                    <ul className="space-y-1.5">
                      {loanPayments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                          <button className="min-w-0 text-left" onClick={() => setDialog({ kind: "payment", loans: [loan], payment: p })}>
                            <span className="font-medium">{formatMoney(p.amount)}</span>
                            <span className="text-xs text-slate-500">
                              {" "}
                              · {formatDate(p.date)} · {METHOD_LABELS[p.method]}
                              {p.txnRef && ` · Ref ${p.txnRef}`}
                            </span>
                          </button>
                          <Button variant="ghost" size="sm" onClick={() => confirmDelete("this payment") && remove("loanPayments", p.id)} aria-label="Delete payment">
                            ✕
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">No repayment yet.</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {loan.remaining > 0 && (
                      <Button size="sm" onClick={() => setDialog({ kind: "payment", loans: [loan] })}>
                        Add repayment
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "loan", loan })}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost-danger"
                      onClick={() => confirmDelete("this udhar and its repayments") && remove("loans", loan.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Modal open={dialog?.kind === "loan"} onClose={() => setDialog(null)} title={dialog?.kind === "loan" && dialog.loan ? "Edit udhar" : "Add udhar"}>
        {dialog?.kind === "loan" && <LoanForm key={dialog.loan?.id ?? "new"} existing={dialog.loan} repeat={dialog.repeat} direction={tab} onDone={() => setDialog(null)} />}
      </Modal>
      <Modal open={dialog?.kind === "payment"} onClose={() => setDialog(null)} title="Repayment">
        {dialog?.kind === "payment" && (
          <LoanPaymentForm
            key={dialog.payment?.id ?? "new"}
            loans={dialog.loans}
            existing={dialog.payment}
            onDone={() => setDialog(null)}
          />
        )}
      </Modal>
      <Modal open={dialog?.kind === "statement"} onClose={() => setDialog(null)} title={dialog?.kind === "statement" ? dialog.person.name : ""}>
        {dialog?.kind === "statement" && <PersonStatement person={dialog.person} />}
      </Modal>
    </>
  );
}

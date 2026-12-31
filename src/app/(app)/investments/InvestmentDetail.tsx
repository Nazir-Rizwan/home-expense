"use client";
/** One investment: whose money is in it, every month's money, and the full history. */
import { useState } from "react";
import { Badge, Button, Card, confirmDelete, errorMessage, Modal, Money, PageHeader, StatCard } from "@/components/ui";
import { investmentSummary } from "@/lib/calc";
import { formatDate, formatMoney, formatMonth, formatPercent, INVESTMENT_KIND_LABELS, METHOD_LABELS, thisMonth } from "@/lib/format";
import type { Investment, InvestmentEntry } from "@/lib/validation";
import { changeInvestmentEntry, remove } from "@/offline/repo";
import { EntryForm, InvestmentForm, type EntryPreset } from "./forms";

type Dialog = { kind: "edit" } | { kind: "entry"; preset: EntryPreset; existing?: InvestmentEntry } | null;

export function InvestmentDetail({
  investment,
  entries,
  peopleNames,
  onBack,
}: {
  investment: Investment;
  entries: InvestmentEntry[];
  peopleNames: Map<string, string>;
  onBack: () => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const summary = investmentSummary(investment, entries);
  const name = (personId: string | null) => (personId === null ? "Me" : (peopleNames.get(personId) ?? "Unknown"));
  const current = thisMonth();
  const holding = investment.status === "active";

  const history = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  const lastMonthly = (personId: string | null) =>
    history.find((e) => e.personId === personId && e.kind === "contribution" && e.month !== null);

  // Money put in, grouped by the month it was FOR (one-time money: the month it came).
  const putIn = [
    ...(investment.invested > 0 ? [{ month: investment.date.slice(0, 7), personId: null, amount: investment.invested }] : []),
    ...entries
      .filter((e) => e.kind === "contribution")
      .map((e) => ({ month: e.month ?? e.date.slice(0, 7), personId: e.personId, amount: e.amount })),
  ];
  const months = [...new Set(putIn.map((p) => p.month))].sort().reverse();
  const sum = (month: string, personId?: string | null) =>
    putIn.filter((p) => p.month === month && (personId === undefined || p.personId === personId)).reduce((t, p) => t + p.amount, 0);

  async function deleteEntry(entry: InvestmentEntry) {
    if (!confirmDelete("this money entry")) return;
    await changeInvestmentEntry(investment.id, null, entry).catch((err) => window.alert(errorMessage(err)));
  }

  return (
    <>
      <button onClick={onBack} className="mb-3 text-sm text-emerald-700 hover:underline">
        ← All investments
      </button>
      <PageHeader
        title={investment.name}
        subtitle={[INVESTMENT_KIND_LABELS[investment.kind], investment.platform, `since ${formatDate(investment.date)}`, holding ? null : "Sold"].filter(Boolean).join(" · ")}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setDialog({ kind: "edit" })}>
              Update value
            </Button>
            <Button
              variant="ghost-danger"
              onClick={async () => {
                if (confirmDelete(`"${investment.name}" with all its money entries`)) {
                  await remove("investments", investment.id);
                  onBack();
                }
              }}
            >
              Delete
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total put in" value={formatMoney(summary.putIn)} />
        <StatCard label="Given back" value={formatMoney(summary.takenOut)} />
        <StatCard label={holding ? "Worth now" : "Still held"} value={formatMoney(summary.current)} />
        <StatCard label="Profit / loss" value={formatMoney(summary.profit)} tone={summary.profit >= 0 ? "good" : "bad"} hint={formatPercent(summary.percent)} />
      </div>
      {investment.note && <p className="mt-3 text-sm text-slate-600">{investment.note}</p>}

      <Card
        title="Whose money"
        className="mt-4"
        action={
          <div className="flex gap-2">
            {holding && (
              <Button size="sm" onClick={() => setDialog({ kind: "entry", preset: { kind: "contribution" } })}>
                + Add money
              </Button>
            )}
            {summary.current > 0 && (
              <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "entry", preset: { kind: "withdrawal" } })}>
                Give back
              </Button>
            )}
          </div>
        }
      >
        {summary.shares.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No money added yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {summary.shares.map((s) => {
              const monthly = holding ? lastMonthly(s.personId) : undefined;
              const paidThisMonth = entries.some((e) => e.personId === s.personId && e.kind === "contribution" && e.month === current);
              return (
                <li key={s.personId ?? "me"} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {name(s.personId)}
                      <Badge>{s.percent.toFixed(1)}%</Badge>
                      {monthly && paidThisMonth && <Badge tone="good">{formatMonth(current)} received</Badge>}
                    </p>
                    <p className="text-xs text-slate-500">
                      Put in {formatMoney(s.putIn)}
                      {s.takenOut > 0 && ` · given back ${formatMoney(s.takenOut)}`}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <Money paisa={s.value} />
                    <p className={`text-xs ${s.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{formatMoney(s.profit)} {s.profit >= 0 ? "profit" : "loss"}</p>
                  </div>
                  {monthly && !paidThisMonth && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() =>
                        setDialog({
                          kind: "entry",
                          preset: { kind: "contribution", personId: s.personId, amount: monthly.amount, month: current, method: monthly.method, note: monthly.note },
                        })
                      }
                    >
                      {formatMonth(current)} not received yet · add {formatMoney(monthly.amount)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {summary.shares.length > 1 && (
          <p className="mt-3 text-xs text-slate-500">Profit is shared by how much each person put in, not by when they put it in.</p>
        )}
      </Card>

      {months.length > 0 && (
        <Card title="Money put in, month by month" className="mt-4">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm tabular-nums">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 text-left font-medium">Month</th>
                  {summary.shares.map((s) => (
                    <th key={s.personId ?? "me"} className="py-2 pl-4 font-medium">
                      {name(s.personId)}
                    </th>
                  ))}
                  <th className="py-2 pl-4 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {months.map((m) => (
                  <tr key={m}>
                    <td className="whitespace-nowrap py-2 text-left">{formatMonth(m)}</td>
                    {summary.shares.map((s) => (
                      <td key={s.personId ?? "me"} className="whitespace-nowrap py-2 pl-4">
                        {sum(m, s.personId) ? formatMoney(sum(m, s.personId)) : "–"}
                      </td>
                    ))}
                    <td className="whitespace-nowrap py-2 pl-4 font-semibold">{formatMoney(sum(m))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {history.length > 0 && (
        <Card title="History" className="mt-4">
          <ul className="divide-y divide-slate-100">
            {history.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                <button className="min-w-0 flex-1 text-left" onClick={() => setDialog({ kind: "entry", preset: e, existing: e })}>
                  <p className="font-medium">
                    {name(e.personId)}{" "}
                    <span className="font-normal text-slate-500">
                      · {e.kind === "withdrawal" ? "Given back" : e.month ? `Monthly, ${formatMonth(e.month)}` : "One time"}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDate(e.date)} · {METHOD_LABELS[e.method]}
                    {e.txnRef && ` · Ref ${e.txnRef}`}
                    {e.note && ` · ${e.note}`}
                  </p>
                </button>
                <Money paisa={e.kind === "withdrawal" ? -e.amount : e.amount} />
                <Button variant="ghost" size="sm" aria-label="Delete money entry" onClick={() => void deleteEntry(e)}>
                  ✕
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={dialog?.kind === "edit"} onClose={() => setDialog(null)} title="Edit investment">
        <InvestmentForm key={investment.updatedAt} existing={investment} onDone={() => setDialog(null)} />
      </Modal>
      <Modal
        open={dialog?.kind === "entry"}
        onClose={() => setDialog(null)}
        title={dialog?.kind === "entry" && dialog.preset.kind === "withdrawal" ? "Give money back" : "Money put in"}
      >
        {dialog?.kind === "entry" && (
          <EntryForm investment={investment} entries={entries} preset={dialog.preset} existing={dialog.existing} onDone={() => setDialog(null)} />
        )}
      </Modal>
    </>
  );
}

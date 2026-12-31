"use client";
/**
 * Investments: stocks, mutual funds, gold... one row per holding.
 * Open one to see whose money is in it, month by month, and what each part is worth.
 */
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, EmptyState, Loading, Modal, Money, PageHeader, StatCard } from "@/components/ui";
import { investmentSummary, investmentTotals } from "@/lib/calc";
import { formatDate, formatMoney, formatPercent, INVESTMENT_KIND_LABELS } from "@/lib/format";
import { useTable } from "@/offline/hooks";
import { InvestmentForm } from "./forms";
import { InvestmentDetail } from "./InvestmentDetail";

export default function InvestmentsPage() {
  const investments = useTable("investments");
  const entries = useTable("investmentEntries");
  const people = useTable("people");
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSold, setShowSold] = useState(false);

  if (!investments || !entries || !people) return <Loading />;

  const selected = investments.find((i) => i.id === selectedId);
  if (selected) {
    return (
      <InvestmentDetail
        key={selected.id}
        investment={selected}
        entries={entries.filter((e) => e.investmentId === selected.id)}
        peopleNames={new Map(people.map((p) => [p.id, p.name]))}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  const { total, mine } = investmentTotals(investments, entries);
  const rows = investments.filter((i) => showSold || i.status === "active").sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHeader
        title="Investments"
        subtitle="Your money and your partners' money"
        action={
          <Button onClick={() => setAdding(true)}>
            <Icon name="plus" className="h-4 w-4" /> Add investment
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="I put in" value={formatMoney(mine.putIn)} />
        <StatCard label="My part now" value={formatMoney(mine.current)} />
        <StatCard
          label="My profit / loss"
          value={formatMoney(mine.profit)}
          tone={mine.profit >= 0 ? "good" : "bad"}
          hint={mine.putIn ? formatPercent(mine.percent) : undefined}
        />
        <StatCard label="Partners' part" value={formatMoney(total.current - mine.current)} hint={`Total value ${formatMoney(total.current)}`} />
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={showSold} onChange={(e) => setShowSold(e.target.checked)} className="accent-emerald-600" />
        Show sold
      </label>

      <div className="mt-3">
        {rows.length === 0 ? (
          <EmptyState text="No investments yet." action={<Button onClick={() => setAdding(true)}>Add investment</Button>} />
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {rows.map((i) => {
              const summary = investmentSummary(i, entries);
              const partners = summary.shares.filter((s) => s.personId !== null).length;
              return (
                <li key={i.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setSelectedId(i.id)}>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{i.name}</span>
                        <Badge>{INVESTMENT_KIND_LABELS[i.kind]}</Badge>
                        {i.status === "sold" && <Badge tone="warn">Sold</Badge>}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {formatDate(i.date)} · put in {formatMoney(summary.putIn)}
                        {partners > 0 && ` · ${partners} partner${partners > 1 ? "s" : ""}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <Money paisa={i.currentValue} />
                      <p className={`text-xs ${summary.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {formatMoney(summary.profit)} ({formatPercent(summary.percent)})
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add investment">
        <InvestmentForm
          onDone={(saved) => {
            setAdding(false);
            if (saved) setSelectedId(saved.id);
          }}
        />
      </Modal>
    </>
  );
}

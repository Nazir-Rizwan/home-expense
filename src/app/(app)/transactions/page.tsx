"use client";
/** Income & Expense: every daily entry, filtered by month. */
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, confirmDelete, EmptyState, Input, Loading, Modal, Money, PageHeader, Select, StatCard } from "@/components/ui";
import { monthTotals } from "@/lib/calc";
import { formatDate, formatMoney, formatMonth, METHOD_LABELS, thisMonth } from "@/lib/format";
import type { Transaction } from "@/lib/validation";
import { byId, useTable } from "@/offline/hooks";
import { remove } from "@/offline/repo";
import { TransactionForm } from "./TransactionForm";

export default function TransactionsPage() {
  const transactions = useTable("transactions");
  const people = useTable("people");
  const [month, setMonth] = useState(thisMonth());
  const [type, setType] = useState<"all" | Transaction["type"]>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Transaction | "new" | null>(null);

  if (!transactions || !people) return <Loading />;

  const peopleById = byId(people);
  const totals = monthTotals(transactions, month);
  const query = search.trim().toLowerCase();
  const rows = transactions
    .filter((t) => t.date.startsWith(month))
    .filter((t) => type === "all" || t.type === type)
    .filter(
      (t) =>
        !query ||
        [t.category, t.note, t.txnRef, peopleById.get(t.personId ?? "")?.name].some((v) => v?.toLowerCase().includes(query)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  const usedCategories = [...new Set(transactions.map((t) => t.category))];

  return (
    <>
      <PageHeader
        title="Income & Expense"
        subtitle={formatMonth(month)}
        action={
          <Button onClick={() => setEditing("new")}>
            <Icon name="plus" className="h-4 w-4" /> Add entry
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Income" value={formatMoney(totals.income)} tone="good" />
        <StatCard label="Expense" value={formatMoney(totals.expense)} tone="bad" />
        <StatCard label="Balance" value={formatMoney(totals.balance)} tone={totals.balance >= 0 ? "good" : "bad"} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[auto_auto_1fr]">
        <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
        <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Type">
          <option value="all">All</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
        </Select>
        <Input className="col-span-2 sm:col-span-1" placeholder="Search category, note, person, transaction ID…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="mt-4">
        {rows.length === 0 ? (
          <EmptyState text="No entries for this month." action={<Button onClick={() => setEditing("new")}>Add entry</Button>} />
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {rows.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(t)}>
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <span className="truncate">{t.category}</span>
                    <Badge>{METHOD_LABELS[t.method]}</Badge>
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {formatDate(t.date)}
                    {t.personId && ` · ${peopleById.get(t.personId)?.name ?? ""}`}
                    {t.txnRef && ` · Ref ${t.txnRef}`}
                    {t.note && ` · ${t.note}`}
                  </p>
                </button>
                <Money paisa={t.type === "income" ? t.amount : -t.amount} tone={t.type === "income" ? "good" : "bad"} />
                <Button variant="ghost" size="sm" onClick={() => confirmDelete("this entry") && remove("transactions", t.id)} aria-label="Delete">
                  ✕
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add entry" : "Edit entry"}>
        {editing !== null && (
          <TransactionForm
            key={editing === "new" ? "new" : editing.id}
            existing={editing === "new" ? undefined : editing}
            usedCategories={usedCategories}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
    </>
  );
}

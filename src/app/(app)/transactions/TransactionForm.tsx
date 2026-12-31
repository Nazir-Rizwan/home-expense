"use client";
import { useState } from "react";
import { PersonSelect, resolvePerson, type PersonChoice } from "@/components/PersonSelect";
import { Button, errorMessage, Field, FormError, FormRow, Input, Select, Textarea } from "@/components/ui";
import { EXPENSE_CATEGORIES, fromPaisa, INCOME_CATEGORIES, METHOD_LABELS, today, toPaisa } from "@/lib/format";
import { METHODS, type Method, type Transaction } from "@/lib/validation";
import { save } from "@/offline/repo";

export function TransactionForm({ existing, onDone, usedCategories }: { existing?: Transaction; onDone: () => void; usedCategories: string[] }) {
  const [type, setType] = useState<Transaction["type"]>(existing?.type ?? "expense");
  const [amount, setAmount] = useState(existing ? fromPaisa(existing.amount) : "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [date, setDate] = useState(existing?.date ?? today());
  const [method, setMethod] = useState<Method>(existing?.method ?? "cash");
  const [txnRef, setTxnRef] = useState(existing?.txnRef ?? "");
  const [person, setPerson] = useState<PersonChoice>({ id: existing?.personId ?? "", newName: "" });
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const suggestions = [...new Set([...(type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES), ...usedCategories])];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(amount);
    if (!paisa) return setError("Enter an amount greater than 0");
    try {
      await save("transactions", {
        id: existing?.id,
        type,
        amount: paisa,
        category,
        date,
        method,
        txnRef: txnRef || null,
        personId: await resolvePerson(person),
        note: note || null,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
        {(["expense", "income"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`rounded-md py-1.5 text-sm font-medium capitalize ${type === t ? (t === "expense" ? "bg-white text-rose-600 shadow-sm" : "bg-white text-emerald-600 shadow-sm") : "text-slate-500"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <FormRow>
        <Field label="Amount">
          <Input inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </FormRow>
      <Field label="Category">
        <Input list="category-options" placeholder="e.g. Grocery" value={category} onChange={(e) => setCategory(e.target.value)} required />
        <datalist id="category-options">
          {suggestions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <FormRow>
        <Field label="Paid by">
          <Select value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Transaction ID (optional)">
          <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} placeholder="Bank / wallet ref" />
        </Field>
      </FormRow>
      <PersonSelect label="Person (optional)" value={person} onChange={setPerson} optional />
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{existing ? "Save changes" : "Add entry"}</Button>
      </div>
    </form>
  );
}

"use client";
import { useState } from "react";
import { PersonSelect, resolvePerson, type PersonChoice } from "@/components/PersonSelect";
import { Button, errorMessage, Field, FormError, FormRow, Input, Select, Textarea } from "@/components/ui";
import { splitRepayment, type LoanWithBalance } from "@/lib/calc";
import { formatMoney, fromPaisa, METHOD_LABELS, today, toPaisa } from "@/lib/format";
import { METHODS, type Loan, type LoanPayment, type Method } from "@/lib/validation";
import { db } from "@/offline/db";
import { save } from "@/offline/repo";

/** Add / edit an udhar entry. `repeat` = same person and amount again (monthly udhar). */
export function LoanForm({ existing, repeat, direction, onDone }: { existing?: Loan; repeat?: Loan; direction: Loan["direction"]; onDone: () => void }) {
  const start = existing ?? repeat;
  const [dir, setDir] = useState<Loan["direction"]>(existing?.direction ?? direction);
  const [person, setPerson] = useState<PersonChoice>({ id: start?.personId ?? "", newName: "" });
  const [amount, setAmount] = useState(start ? fromPaisa(start.amount) : "");
  const [date, setDate] = useState(existing?.date ?? today());
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? "");
  const [monthly, setMonthly] = useState(existing?.monthlyAmount ? fromPaisa(existing.monthlyAmount) : "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(amount);
    if (!paisa) return setError("Enter an amount greater than 0");
    const monthlyPaisa = monthly.trim() ? toPaisa(monthly) : null;
    if (monthly.trim() && !monthlyPaisa) return setError("Monthly return is not a valid amount");
    try {
      if (existing) {
        const paid = (await db.loanPayments.where("loanId").equals(existing.id).toArray()).reduce((sum, p) => sum + p.amount, 0);
        if (paisa < paid) return setError(`${formatMoney(paid)} is already returned, so the amount cannot be less`);
      }
      const personId = await resolvePerson(person);
      if (!personId) return setError("Select a person");
      await save("loans", { id: existing?.id, personId, direction: dir, amount: paisa, date, dueDate: dueDate || null, monthlyAmount: monthlyPaisa, note: note || null });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
        {(
          [
            ["given", "I gave (lena hai)"],
            ["taken", "I took (dena hai)"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setDir(value)}
            className={`rounded-md py-1.5 text-sm font-medium ${dir === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <PersonSelect value={person} onChange={setPerson} />
      <FormRow>
        <Field label="Amount">
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Return by (optional)">
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Monthly return (optional)" hint="Agreed amount to return every month">
          <Input inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </Field>
      </FormRow>
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{existing ? "Save changes" : "Add udhar"}</Button>
      </div>
    </form>
  );
}

/**
 * Record a repayment. With several `loans` (all udhar of one person) the money
 * settles the oldest udhar first. `existing` edits one saved repayment.
 */
export function LoanPaymentForm({ loans, existing, onDone }: { loans: LoanWithBalance[]; existing?: LoanPayment; onDone: () => void }) {
  const max = loans.reduce((sum, l) => sum + l.remaining, 0) + (existing?.amount ?? 0);
  const suggested = loans.reduce((sum, l) => sum + Math.min(l.monthlyAmount || l.remaining, l.remaining), 0);
  const [amount, setAmount] = useState(existing ? fromPaisa(existing.amount) : suggested ? fromPaisa(suggested) : "");
  const [date, setDate] = useState(existing?.date ?? today());
  const [method, setMethod] = useState<Method>(existing?.method ?? "cash");
  const [txnRef, setTxnRef] = useState(existing?.txnRef ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(amount);
    if (!paisa) return setError("Enter an amount greater than 0");
    if (paisa > max) return setError(`Only ${formatMoney(max)} is left`);
    const parts = existing ? [{ loanId: existing.loanId, amount: paisa }] : splitRepayment(loans, paisa);
    try {
      // One transaction: either every part is saved or none.
      await db.transaction("rw", db.loanPayments, db.outbox, async () => {
        for (const part of parts) {
          await save("loanPayments", { id: existing?.id, ...part, date, method, txnRef: txnRef || null, note: note || null });
        }
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormRow>
        <Field label="Amount returned" hint={`Left: ${formatMoney(max)}`}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Transaction ID (optional)">
          <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} />
        </Field>
      </FormRow>
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Save payment</Button>
      </div>
    </form>
  );
}

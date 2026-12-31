"use client";
import { useState } from "react";
import { PersonSelect, resolvePerson, type PersonChoice } from "@/components/PersonSelect";
import { Button, errorMessage, Field, FormError, FormRow, Input, Select, Textarea } from "@/components/ui";
import { investmentSummary } from "@/lib/calc";
import { formatMoney, fromPaisa, INVESTMENT_KIND_LABELS, METHOD_LABELS, thisMonth, today, toPaisa } from "@/lib/format";
import { INVESTMENT_KINDS, METHODS, type Investment, type InvestmentEntry, type InvestmentKind, type Method } from "@/lib/validation";
import { changeInvestmentEntry, save } from "@/offline/repo";

function Actions({ onCancel, label }: { onCancel: () => void; label: string }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <Button type="button" variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit">{label}</Button>
    </div>
  );
}

/** Add / edit an investment (one holding). */
export function InvestmentForm({ existing, onDone }: { existing?: Investment; onDone: (saved?: Investment) => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [kind, setKind] = useState<InvestmentKind>(existing?.kind ?? "stock");
  const [platform, setPlatform] = useState(existing?.platform ?? "");
  const [invested, setInvested] = useState(existing ? fromPaisa(existing.invested) : "");
  const [currentValue, setCurrentValue] = useState(existing ? fromPaisa(existing.currentValue) : "");
  const [date, setDate] = useState(existing?.date ?? today());
  const [status, setStatus] = useState<Investment["status"]>(existing?.status ?? "active");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const investedPaisa = toPaisa(invested);
    if (investedPaisa === null) return setError("My starting amount is not a valid amount");
    // For a new investment an empty value means "worth what I paid".
    const currentPaisa = currentValue.trim() ? toPaisa(currentValue) : investedPaisa;
    if (currentPaisa === null) return setError("Current value is not a valid amount");
    try {
      const saved = await save("investments", {
        id: existing?.id,
        name,
        kind,
        platform: platform || null,
        invested: investedPaisa,
        currentValue: currentPaisa,
        date,
        status,
        note: note || null,
      });
      onDone(saved);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormRow>
        <Field label="Name / symbol">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ENGRO, Meezan fund" required autoFocus />
        </Field>
        <Field label="Type">
          <Select value={kind} onChange={(e) => setKind(e.target.value as InvestmentKind)}>
            {INVESTMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {INVESTMENT_KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
      </FormRow>
      <FormRow>
        <Field label="My starting amount" hint="0 if money will come monthly or from partners">
          <Input inputMode="decimal" value={invested} onChange={(e) => setInvested(e.target.value)} required />
        </Field>
        <Field
          label={status === "sold" ? "Sale money still held" : "Current value"}
          hint={existing ? "Everybody's money together" : "Leave empty = same as starting amount"}
        >
          <Input inputMode="decimal" value={currentValue} onChange={(e) => setCurrentValue(e.target.value)} required={!!existing} />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Start date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as Investment["status"])}>
            <option value="active">Holding</option>
            <option value="sold">Sold</option>
          </Select>
        </Field>
      </FormRow>
      <Field label="Broker / platform (optional)">
        <Input value={platform} onChange={(e) => setPlatform(e.target.value)} />
      </Field>
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <Actions onCancel={() => onDone()} label={existing ? "Save changes" : "Add investment"} />
    </form>
  );
}

/** Values to start the money form with (e.g. the same monthly amount again). */
export type EntryPreset = Partial<InvestmentEntry> & Pick<InvestmentEntry, "kind">;

/** Money put in by me or a partner, or given back to them. */
export function EntryForm({
  investment,
  entries,
  preset,
  existing,
  onDone,
}: {
  investment: Investment;
  entries: InvestmentEntry[];
  preset: EntryPreset;
  existing?: InvestmentEntry;
  onDone: () => void;
}) {
  const start = existing ?? preset;
  const isBack = start.kind === "withdrawal";
  const [who, setWho] = useState<"me" | "partner">(start.personId === null ? "me" : "partner");
  const [person, setPerson] = useState<PersonChoice>({ id: start.personId ?? "", newName: "" });
  const [amount, setAmount] = useState(start.amount ? fromPaisa(start.amount) : "");
  const [monthly, setMonthly] = useState(!isBack && start.month !== null);
  const [month, setMonth] = useState(start.month ?? thisMonth());
  const [date, setDate] = useState(existing?.date ?? today());
  const [method, setMethod] = useState<Method>(start.method ?? "cash");
  const [txnRef, setTxnRef] = useState(existing?.txnRef ?? "");
  const [note, setNote] = useState(start.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const purposeRequired = !isBack && !monthly && who === "partner";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(amount);
    if (!paisa) return setError("Enter an amount greater than 0");
    if (isBack) {
      // Nobody can take out more than their own part.
      const before = { ...investment, currentValue: investment.currentValue + (existing?.amount ?? 0) };
      const personId = who === "me" ? null : person.id;
      const share = investmentSummary(before, entries.filter((x) => x.id !== existing?.id)).shares.find((s) => s.personId === personId);
      const available = Math.max(share?.value ?? 0, 0);
      if (paisa > available) return setError(`Their part is worth ${formatMoney(available)}`);
    }
    try {
      const personId = who === "me" ? null : await resolvePerson(person);
      if (who === "partner" && !personId) return setError("Select a person");
      await changeInvestmentEntry(
        investment.id,
        {
          id: existing?.id,
          investmentId: investment.id,
          personId,
          kind: start.kind,
          amount: paisa,
          month: monthly ? month : null,
          date,
          method,
          txnRef: txnRef || null,
          note: note || null,
        },
        existing,
      );
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormRow>
        <Field label={isBack ? "Give back to" : "Whose money"}>
          <Select value={who} onChange={(e) => setWho(e.target.value as typeof who)}>
            <option value="partner">Family / partner</option>
            <option value="me">Me</option>
          </Select>
        </Field>
        {!isBack && (
          <Field label="How">
            <Select value={monthly ? "monthly" : "once"} onChange={(e) => setMonthly(e.target.value === "monthly")}>
              <option value="monthly">Monthly (like a committee)</option>
              <option value="once">One time</option>
            </Select>
          </Field>
        )}
      </FormRow>
      {who === "partner" && <PersonSelect label="Person" value={person} onChange={setPerson} />}
      <FormRow>
        <Field label="Amount">
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        {monthly && (
          <Field label="For month">
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
          </Field>
        )}
        <Field label={isBack ? "Given on" : "Received on"}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
      </FormRow>
      <Field label="Transaction ID (optional)">
        <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} />
      </Field>
      <Field label={purposeRequired ? "Purpose" : "Purpose / note (optional)"}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} required={purposeRequired} placeholder="Why was this money given?" />
      </Field>
      <FormError message={error} />
      <Actions onCancel={onDone} label="Save" />
    </form>
  );
}

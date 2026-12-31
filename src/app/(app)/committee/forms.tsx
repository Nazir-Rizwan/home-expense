"use client";
import { useState } from "react";
import { PersonSelect, resolvePerson, type PersonChoice } from "@/components/PersonSelect";
import { Button, errorMessage, Field, FormError, FormRow, Input, Select, Textarea } from "@/components/ui";
import { fromPaisa, METHOD_LABELS, thisMonth, today, toPaisa } from "@/lib/format";
import { METHODS, type Committee, type CommitteeMember, type CommitteePayment, type Method } from "@/lib/validation";
import { save } from "@/offline/repo";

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

/** Create / edit a committee. A new committee automatically gets "Me" as a member when you join it. */
export function CommitteeForm({ existing, onDone }: { existing?: Committee; onDone: (saved?: Committee) => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [monthlyAmount, setMonthlyAmount] = useState(existing ? fromPaisa(existing.monthlyAmount) : "");
  const [totalMembers, setTotalMembers] = useState(String(existing?.totalMembers ?? 10));
  const [startMonth, setStartMonth] = useState(existing?.startMonth ?? thisMonth());
  const [myRole, setMyRole] = useState<Committee["myRole"]>(existing?.myRole ?? "member");
  const [includeMe, setIncludeMe] = useState(true);
  const [myTurn, setMyTurn] = useState("");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(monthlyAmount);
    if (!paisa) return setError("Enter the monthly amount");
    try {
      const saved = await save("committees", {
        id: existing?.id,
        name,
        monthlyAmount: paisa,
        totalMembers: Number(totalMembers),
        startMonth,
        myRole,
        note: note || null,
      });
      if (!existing && (includeMe || myRole === "member")) {
        await save("committeeMembers", { committeeId: saved.id, personId: null, payoutTurn: myTurn ? Number(myTurn) : null });
      }
      onDone(saved);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field label="Committee name">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Family committee 2027" required autoFocus />
      </Field>
      <FormRow>
        <Field label="Amount per member / month">
          <Input inputMode="decimal" value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value)} required />
        </Field>
        <Field label="Members (= months)">
          <Input type="number" min={1} max={100} value={totalMembers} onChange={(e) => setTotalMembers(e.target.value)} required />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Start month">
          <Input type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} required />
        </Field>
        <Field label="My role">
          <Select value={myRole} onChange={(e) => setMyRole(e.target.value as Committee["myRole"])}>
            <option value="member">I am a member</option>
            <option value="organizer">I run this committee</option>
          </Select>
        </Field>
      </FormRow>
      {!existing && (
        <FormRow>
          {myRole === "organizer" && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
              <input type="checkbox" checked={includeMe} onChange={(e) => setIncludeMe(e.target.checked)} className="accent-emerald-600" />
              I also pay in as a member
            </label>
          )}
          {(includeMe || myRole === "member") && (
            <Field label="My payout turn (optional)" hint="1 = first month">
              <Input type="number" min={1} max={Number(totalMembers) || 100} value={myTurn} onChange={(e) => setMyTurn(e.target.value)} />
            </Field>
          )}
        </FormRow>
      )}
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <Actions onCancel={() => onDone()} label={existing ? "Save changes" : "Create committee"} />
    </form>
  );
}

/** Add / edit a member of a committee. */
export function MemberForm({ committee, existing, onDone }: { committee: Committee; existing?: CommitteeMember; onDone: () => void }) {
  const [person, setPerson] = useState<PersonChoice>({ id: existing?.personId ?? "", newName: "" });
  const [turn, setTurn] = useState(existing?.payoutTurn ? String(existing.payoutTurn) : "");
  const [error, setError] = useState<string | null>(null);
  const isMe = existing && existing.personId === null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const personId = isMe ? null : await resolvePerson(person);
      if (!isMe && !personId) return setError("Select a person");
      await save("committeeMembers", { id: existing?.id, committeeId: committee.id, personId, payoutTurn: turn ? Number(turn) : null });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {isMe ? <p className="text-sm font-medium">Me</p> : <PersonSelect label="Member" value={person} onChange={setPerson} />}
      <Field label="Payout turn (optional)" hint={`Which month (1–${committee.totalMembers}) this member receives the committee`}>
        <Input type="number" min={1} max={committee.totalMembers} value={turn} onChange={(e) => setTurn(e.target.value)} />
      </Field>
      <FormError message={error} />
      <Actions onCancel={onDone} label={existing ? "Save member" : "Add member"} />
    </form>
  );
}

/** Record an installment (paid in) or a payout (the pot given to a member). */
export function CommitteePaymentForm({
  committee,
  members,
  memberName,
  initial,
  onDone,
}: {
  committee: Committee;
  members: CommitteeMember[];
  memberName: (m: CommitteeMember) => string;
  initial: Partial<CommitteePayment> & Pick<CommitteePayment, "kind" | "month">;
  onDone: () => void;
}) {
  const defaultAmount = initial.kind === "payout" ? committee.monthlyAmount * committee.totalMembers : committee.monthlyAmount;
  const [kind, setKind] = useState(initial.kind);
  const [memberId, setMemberId] = useState(initial.memberId ?? "");
  const [month, setMonth] = useState(initial.month);
  const [amount, setAmount] = useState(fromPaisa(initial.amount ?? defaultAmount));
  const [date, setDate] = useState(initial.date ?? today());
  const [method, setMethod] = useState<Method>(initial.method ?? "cash");
  const [txnRef, setTxnRef] = useState(initial.txnRef ?? "");
  const [note, setNote] = useState(initial.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const paisa = toPaisa(amount);
    if (!paisa) return setError("Enter an amount greater than 0");
    if (!memberId) return setError("Select a member");
    try {
      await save("committeePayments", {
        id: initial.id,
        committeeId: committee.id,
        memberId,
        kind,
        month,
        amount: paisa,
        date,
        method,
        txnRef: txnRef || null,
        note: note || null,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormRow>
        <Field label="Type">
          <Select value={kind} onChange={(e) => setKind(e.target.value as CommitteePayment["kind"])}>
            <option value="installment">Installment (paid in)</option>
            <option value="payout">Payout (committee given)</option>
          </Select>
        </Field>
        <Field label="Member">
          <Select value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
            <option value="">Select member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {memberName(m)}
              </option>
            ))}
          </Select>
        </Field>
      </FormRow>
      <FormRow>
        <Field label="For month">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
        </Field>
        <Field label="Amount">
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Paid on">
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
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError message={error} />
      <Actions onCancel={onDone} label="Save" />
    </form>
  );
}

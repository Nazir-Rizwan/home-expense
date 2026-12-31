"use client";
/**
 * Committee (BC): members pay a fixed amount every month and one member
 * receives the whole pot each month, in turn.
 */
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, confirmDelete, EmptyState, Loading, Modal, Money, PageHeader } from "@/components/ui";
import { committeeEndMonth, committeeMonthNumber, committeeMonthStatus } from "@/lib/calc";
import { addMonths, formatDate, formatMoney, formatMonth, METHOD_LABELS, monthsBetween, thisMonth } from "@/lib/format";
import type { Committee, CommitteeMember, CommitteePayment } from "@/lib/validation";
import { byId, useTable } from "@/offline/hooks";
import { remove } from "@/offline/repo";
import { CommitteeForm, CommitteePaymentForm, MemberForm } from "./forms";

type Dialog =
  | { kind: "committee"; committee?: Committee }
  | { kind: "member"; member?: CommitteeMember }
  | { kind: "payment"; initial: Partial<CommitteePayment> & Pick<CommitteePayment, "kind" | "month"> }
  | null;

export default function CommitteePage() {
  const committees = useTable("committees");
  const members = useTable("committeeMembers");
  const payments = useTable("committeePayments");
  const people = useTable("people");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (!committees || !members || !payments || !people) return <Loading />;

  const selected = committees.find((c) => c.id === selectedId);
  const committeeDialog = (
    <Modal open={dialog?.kind === "committee"} onClose={() => setDialog(null)} title={dialog?.kind === "committee" && dialog.committee ? "Edit committee" : "New committee"}>
      {dialog?.kind === "committee" && (
        <CommitteeForm
          key={dialog.committee?.id ?? "new"}
          existing={dialog.committee}
          onDone={(saved) => {
            setDialog(null);
            if (saved) setSelectedId(saved.id);
          }}
        />
      )}
    </Modal>
  );

  if (!selected) {
    const month = thisMonth();
    return (
      <>
        <PageHeader
          title="Committee"
          subtitle="Monthly committees (BC) you run or are part of"
          action={
            <Button onClick={() => setDialog({ kind: "committee" })}>
              <Icon name="plus" className="h-4 w-4" /> New committee
            </Button>
          }
        />
        {committees.length === 0 ? (
          <EmptyState text="No committee yet." action={<Button onClick={() => setDialog({ kind: "committee" })}>Create committee</Button>} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...committees]
              .sort((a, b) => b.startMonth.localeCompare(a.startMonth))
              .map((c) => {
                const status = committeeMonthStatus(c, members, payments, month);
                const finished = monthsBetween(committeeEndMonth(c), month) > 0;
                return (
                  <button key={c.id} onClick={() => setSelectedId(c.id)} className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-emerald-300">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{c.name}</p>
                      <Badge tone={finished ? "neutral" : status.number ? "good" : "warn"}>{finished ? "Finished" : status.number ? "Running" : "Not started"}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatMoney(c.monthlyAmount)} × {c.totalMembers} members
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatMonth(c.startMonth)} – {formatMonth(committeeEndMonth(c))} · {c.myRole === "organizer" ? "You run it" : "You are a member"}
                    </p>
                    {status.number && (
                      <p className="mt-2 text-xs font-medium text-slate-600">
                        Month {status.number}: {status.paidCount}/{status.members.length} paid
                      </p>
                    )}
                  </button>
                );
              })}
          </div>
        )}
        {committeeDialog}
      </>
    );
  }

  return (
    <>
      <CommitteeDetail
        committee={selected}
        members={members.filter((m) => m.committeeId === selected.id)}
        payments={payments.filter((p) => p.committeeId === selected.id)}
        peopleNames={new Map([...byId(people)].map(([id, p]) => [id, p.name]))}
        onBack={() => setSelectedId(null)}
        dialog={dialog}
        setDialog={setDialog}
      />
      {committeeDialog}
    </>
  );
}

function CommitteeDetail({
  committee,
  members,
  payments,
  peopleNames,
  onBack,
  dialog,
  setDialog,
}: {
  committee: Committee;
  members: CommitteeMember[];
  payments: CommitteePayment[];
  peopleNames: Map<string, string>;
  onBack: () => void;
  dialog: Dialog;
  setDialog: (d: Dialog) => void;
}) {
  // Start on the current month, kept inside the committee's months.
  const current = thisMonth();
  const end = committeeEndMonth(committee);
  const initialMonth = current < committee.startMonth ? committee.startMonth : current > end ? end : current;
  const [month, setMonth] = useState(initialMonth);

  const memberName = (m: CommitteeMember) => (m.personId === null ? "Me" : (peopleNames.get(m.personId) ?? "Unknown"));
  const sortedMembers = [...members].sort((a, b) => (a.payoutTurn ?? 999) - (b.payoutTurn ?? 999) || memberName(a).localeCompare(memberName(b)));
  const status = committeeMonthStatus(committee, members, payments, month);
  const number = committeeMonthNumber(committee, month);
  const installmentsFor = (memberId: string) => payments.filter((p) => p.memberId === memberId && p.month === month && p.kind === "installment");
  const history = [...payments].sort((a, b) => b.month.localeCompare(a.month) || b.date.localeCompare(a.date));
  const totalPaidByMe = payments
    .filter((p) => p.kind === "installment" && members.find((m) => m.id === p.memberId)?.personId === null)
    .reduce((s, p) => s + p.amount, 0);

  return (
    <>
      <button onClick={onBack} className="mb-3 text-sm text-emerald-700 hover:underline">
        ← All committees
      </button>
      <PageHeader
        title={committee.name}
        subtitle={`${formatMoney(committee.monthlyAmount)} × ${committee.totalMembers} · ${formatMonth(committee.startMonth)} – ${formatMonth(end)}`}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setDialog({ kind: "committee", committee })}>
              Edit
            </Button>
            <Button
              variant="ghost-danger"
              onClick={async () => {
                if (confirmDelete(`"${committee.name}" with all its members and payments`)) {
                  await remove("committees", committee.id);
                  onBack();
                }
              }}
            >
              Delete
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2">
        <Button variant="ghost" size="sm" disabled={month <= committee.startMonth} onClick={() => setMonth(addMonths(month, -1))}>
          ← Prev
        </Button>
        <div className="text-center">
          <p className="text-sm font-semibold">{formatMonth(month)}</p>
          <p className="text-xs text-slate-500">{number ? `Month ${number} of ${committee.totalMembers}` : "Outside committee period"}</p>
        </div>
        <Button variant="ghost" size="sm" disabled={month >= end} onClick={() => setMonth(addMonths(month, 1))}>
          Next →
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card
          title={`Members (${members.length}/${committee.totalMembers})`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "member" })} disabled={members.length >= committee.totalMembers}>
              + Add member
            </Button>
          }
        >
          {sortedMembers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Add the members of this committee.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sortedMembers.map((m) => {
                const paid = installmentsFor(m.id);
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setDialog({ kind: "member", member: m })}>
                      <p className="truncate text-sm font-medium">
                        {memberName(m)}
                        {status.payoutMember?.id === m.id && <span className="ml-2 text-xs font-normal text-amber-600">★ gets payout</span>}
                      </p>
                      <p className="text-xs text-slate-500">{m.payoutTurn ? `Turn ${m.payoutTurn} · ${formatMonth(addMonths(committee.startMonth, m.payoutTurn - 1))}` : "No turn set"}</p>
                    </button>
                    {paid.length ? (
                      <button onClick={() => setDialog({ kind: "payment", initial: paid[0] })} className="text-right">
                        <Badge tone="good">Paid {formatDate(paid[0].date)}</Badge>
                        {paid[0].txnRef && <p className="text-[11px] text-slate-400">Ref {paid[0].txnRef}</p>}
                      </button>
                    ) : (
                      <Button size="sm" onClick={() => setDialog({ kind: "payment", initial: { kind: "installment", month, memberId: m.id } })} disabled={!number}>
                        Mark paid
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Remove member"
                      onClick={() => confirmDelete(`member "${memberName(m)}" and their payments`) && remove("committeeMembers", m.id)}
                    >
                      ✕
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="This month">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Collected</dt>
                <dd>
                  <Money paisa={status.collected} /> <span className="text-slate-400">/ {formatMoney(committee.monthlyAmount * committee.totalMembers)}</span>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Paid members</dt>
                <dd>
                  {status.paidCount} / {members.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Payout to</dt>
                <dd>{status.payoutMember ? memberName(status.payoutMember) : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Payout</dt>
                <dd>{status.payout ? <Badge tone="good">Given {formatDate(status.payout.date)}</Badge> : <Badge tone="warn">Not yet</Badge>}</dd>
              </div>
            </dl>
            <Button
              size="sm"
              variant="secondary"
              className="mt-3 w-full"
              disabled={!number || members.length === 0}
              onClick={() =>
                setDialog({
                  kind: "payment",
                  initial: status.payout ?? { kind: "payout", month, memberId: status.payoutMember?.id },
                })
              }
            >
              {status.payout ? "View payout" : "Record payout"}
            </Button>
          </Card>
          <Card title="My summary">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">I have paid in</dt>
                <dd>
                  <Money paisa={totalPaidByMe} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">My payout month</dt>
                <dd>{status.myTurn ? formatMonth(status.myTurn) : "—"}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      <Card title="Payment history" className="mt-4">
        {history.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No payments recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((p) => {
              const member = members.find((m) => m.id === p.memberId);
              return (
                <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setDialog({ kind: "payment", initial: p })}>
                    <p className="truncate font-medium">
                      {member ? memberName(member) : "Removed member"} <span className="font-normal text-slate-500">· {p.kind === "payout" ? "Payout" : "Installment"}</span>
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {formatMonth(p.month)} · paid {formatDate(p.date)} · {METHOD_LABELS[p.method]}
                      {p.txnRef && ` · Ref ${p.txnRef}`}
                    </p>
                  </button>
                  <Money paisa={p.amount} tone={p.kind === "payout" ? "good" : undefined} />
                  <Button variant="ghost" size="sm" aria-label="Delete payment" onClick={() => confirmDelete("this payment") && remove("committeePayments", p.id)}>
                    ✕
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal open={dialog?.kind === "member"} onClose={() => setDialog(null)} title={dialog?.kind === "member" && dialog.member ? "Edit member" : "Add member"}>
        {dialog?.kind === "member" && <MemberForm key={dialog.member?.id ?? "new"} committee={committee} existing={dialog.member} onDone={() => setDialog(null)} />}
      </Modal>
      <Modal open={dialog?.kind === "payment"} onClose={() => setDialog(null)} title="Committee payment">
        {dialog?.kind === "payment" && (
          <CommitteePaymentForm
            key={dialog.initial.id ?? `${dialog.initial.kind}-${dialog.initial.memberId}`}
            committee={committee}
            members={sortedMembers}
            memberName={memberName}
            initial={dialog.initial}
            onDone={() => setDialog(null)}
          />
        )}
      </Modal>
    </>
  );
}

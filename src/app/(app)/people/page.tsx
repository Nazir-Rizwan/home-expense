"use client";
/** People: everyone you deal with, and where you stand with each of them. */
import { useState } from "react";
import { PersonStatement } from "@/components/PersonStatement";
import { Icon } from "@/components/icons";
import { Button, EmptyState, errorMessage, Field, FormError, Input, Loading, Modal, Money, PageHeader, Textarea } from "@/components/ui";
import { withBalances } from "@/lib/calc";
import { today } from "@/lib/format";
import type { Person } from "@/lib/validation";
import { useTable } from "@/offline/hooks";
import { remove, save } from "@/offline/repo";

export default function PeoplePage() {
  const people = useTable("people");
  const loans = useTable("loans");
  const loanPayments = useTable("loanPayments");
  const transactions = useTable("transactions");
  const members = useTable("committeeMembers");
  const investmentEntries = useTable("investmentEntries");
  const [viewing, setViewing] = useState<Person | null>(null);
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [search, setSearch] = useState("");

  if (!people || !loans || !loanPayments || !transactions || !members || !investmentEntries) return <Loading />;

  const balances = withBalances(loans, loanPayments, today());
  const query = search.trim().toLowerCase();
  const rows = people
    .filter((p) => !query || p.name.toLowerCase().includes(query) || p.phone?.includes(query))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => {
      const theirLoans = balances.filter((l) => l.personId === p.id);
      // positive = they owe you, negative = you owe them
      const net = theirLoans.reduce((sum, l) => sum + (l.direction === "given" ? l.remaining : -l.remaining), 0);
      const links = theirLoans.length + transactions.filter((t) => t.personId === p.id).length + members.filter((m) => m.personId === p.id).length + investmentEntries.filter((e) => e.personId === p.id).length;
      return { person: p, net, links };
    });

  async function onDelete(person: Person, links: number) {
    if (links > 0) {
      window.alert(`${person.name} is used in ${links} record(s) (udhar, entries, committees or investments). Delete or change those first.`);
      return;
    }
    if (window.confirm(`Delete ${person.name}? This permanently removes them from this device and the database.`)) {
      await remove("people", person.id);
    }
  }

  return (
    <>
      <PageHeader
        title="People"
        subtitle="Relatives, friends, committee members…"
        action={
          <Button onClick={() => setEditing("new")}>
            <Icon name="plus" className="h-4 w-4" /> Add person
          </Button>
        }
      />
      <Input placeholder="Search name or phone…" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4" />

      {rows.length === 0 ? (
        <EmptyState text="No people yet." action={<Button onClick={() => setEditing("new")}>Add person</Button>} />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {rows.map(({ person, net, links }) => (
            <li key={person.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-700">
                {person.name.slice(0, 1).toUpperCase()}
              </span>
              <button className="min-w-0 flex-1 text-left" onClick={() => setViewing(person)}>
                <p className="truncate text-sm font-medium">{person.name}</p>
                <p className="truncate text-xs text-slate-500">{[person.phone, person.note].filter(Boolean).join(" · ") || "—"}</p>
              </button>
              {net !== 0 && (
                <div className="text-right">
                  <Money paisa={Math.abs(net)} tone={net > 0 ? "good" : "bad"} />
                  <p className="text-[11px] text-slate-400">{net > 0 ? "owes you" : "you owe"}</p>
                </div>
              )}
              <Button variant="ghost" size="sm" aria-label="Delete" onClick={() => onDelete(person, links)}>
                ✕
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.name ?? ""}>
        {viewing && (
          <>
            <PersonStatement person={viewing} />
            <div className="mt-4 flex justify-end">
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(viewing);
                  setViewing(null);
                }}
              >
                Edit details
              </Button>
            </div>
          </>
        )}
      </Modal>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add person" : "Edit person"}>
        {editing !== null && <PersonForm key={editing === "new" ? "new" : editing.id} existing={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}

function PersonForm({ existing, onDone }: { existing?: Person; onDone: () => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await save("people", { id: existing?.id, name, phone: phone || null, note: note || null });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </Field>
      <Field label="Phone (optional)">
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Field label="Note (optional)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. cousin, neighbour" />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{existing ? "Save changes" : "Add person"}</Button>
      </div>
    </form>
  );
}

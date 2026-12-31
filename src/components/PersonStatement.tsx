"use client";
/**
 * Full statement of one person: udhar in both directions month by month,
 * their money in investments, and other entries linked to them.
 */
import { investmentSummary, personLedger } from "@/lib/calc";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import type { Person } from "@/lib/validation";
import { useTable } from "@/offline/hooks";
import { Loading, Money } from "./ui";

export function PersonStatement({ person }: { person: Person }) {
  const loans = useTable("loans");
  const payments = useTable("loanPayments");
  const investments = useTable("investments");
  const entries = useTable("investmentEntries");
  const transactions = useTable("transactions");
  if (!loans || !payments || !investments || !entries || !transactions) return <Loading />;

  const given = personLedger(loans, payments, person.id, "given");
  const taken = personLedger(loans, payments, person.id, "taken");
  const shares = investments.flatMap((investment) => {
    const share = investmentSummary(investment, entries).shares.find((s) => s.personId === person.id);
    return share ? [{ investment, share }] : [];
  });
  const linked = transactions.filter((t) => t.personId === person.id).sort((a, b) => b.date.localeCompare(a.date));
  const nothing = !given.months.length && !taken.months.length && !shares.length && !linked.length;

  return (
    <div className="space-y-5">
      {nothing && <p className="py-4 text-center text-sm text-slate-400">No records with {person.name} yet.</p>}
      {given.months.length > 0 && <Ledger title={`I gave ${person.name}`} labels={["Given", "Received back", "Left to receive"]} ledger={given} />}
      {taken.months.length > 0 && <Ledger title={`I took from ${person.name}`} labels={["Taken", "Paid back", "Left to pay"]} ledger={taken} />}

      {shares.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Money in investments</h3>
          <ul className="space-y-2">
            {shares.map(({ investment, share }) => (
              <li key={investment.id} className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{investment.name}</p>
                  <p className="text-xs text-slate-500">
                    Put in {formatMoney(share.putIn)}
                    {share.takenOut > 0 && ` · given back ${formatMoney(share.takenOut)}`}
                  </p>
                </div>
                <div className="text-right">
                  <Money paisa={share.value} />
                  <p className={`text-xs ${share.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {formatMoney(share.profit)} {share.profit >= 0 ? "profit" : "loss"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {linked.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Income &amp; expense entries</h3>
          <ul className="divide-y divide-slate-100">
            {linked.map((t) => (
              <li key={t.id} className="flex justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  {t.category} <span className="text-xs text-slate-500">· {formatDate(t.date)}{t.note && ` · ${t.note}`}</span>
                </span>
                <Money paisa={t.type === "income" ? t.amount : -t.amount} tone={t.type === "income" ? "good" : "bad"} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Ledger({ title, labels, ledger }: { title: string; labels: [string, string, string]; ledger: ReturnType<typeof personLedger> }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1.5 text-left font-medium">Month</th>
              {labels.map((label) => (
                <th key={label} className="py-1.5 pl-3 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...ledger.months].reverse().map((m) => (
              <tr key={m.month}>
                <td className="whitespace-nowrap py-1.5 text-left">{formatMonth(m.month)}</td>
                <td className="py-1.5 pl-3">{m.lent ? formatMoney(m.lent) : "–"}</td>
                <td className="py-1.5 pl-3">{m.returned ? formatMoney(m.returned) : "–"}</td>
                <td className="py-1.5 pl-3">{formatMoney(m.left)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-300 font-semibold">
            <tr>
              <td className="py-1.5 text-left">Total</td>
              <td className="py-1.5 pl-3">{formatMoney(ledger.lent)}</td>
              <td className="py-1.5 pl-3">{formatMoney(ledger.returned)}</td>
              <td className="py-1.5 pl-3">{formatMoney(ledger.left)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

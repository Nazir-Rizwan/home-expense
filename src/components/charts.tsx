/**
 * Very small charts made with plain HTML + CSS (no chart library).
 */
import { formatMoney, formatMonth } from "@/lib/format";

/** Horizontal bars, e.g. expense by category. */
export function BarList({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1 flex justify-between gap-2 text-xs">
            <span className="truncate text-slate-600">{item.label}</span>
            <span className="tabular-nums font-medium text-slate-800">{formatMoney(item.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-rose-400" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Income vs expense per month (vertical bars). */
export function MonthBars({ months }: { months: { month: string; income: number; expense: number }[] }) {
  const max = Math.max(...months.flatMap((m) => [m.income, m.expense]), 1);
  return (
    <div>
      <div className="flex h-40 items-end gap-2 sm:gap-4">
        {months.map((m) => (
          <div key={m.month} className="flex h-full flex-1 items-end justify-center gap-1" title={`${formatMonth(m.month)}: income ${formatMoney(m.income)}, expense ${formatMoney(m.expense)}`}>
            <div className="w-1/2 max-w-5 rounded-t bg-emerald-500" style={{ height: `${(m.income / max) * 100}%` }} />
            <div className="w-1/2 max-w-5 rounded-t bg-rose-400" style={{ height: `${(m.expense / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-4">
        {months.map((m) => (
          <span key={m.month} className="flex-1 text-center text-[11px] text-slate-500">
            {formatMonth(m.month).split(" ")[0]}
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Income</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />Expense</span>
      </div>
    </div>
  );
}

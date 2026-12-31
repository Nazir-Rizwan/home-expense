"use client";
/** Settings: sync status, backup download, logout. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, PageHeader } from "@/components/ui";
import { today } from "@/lib/format";
import { TABLE_NAMES } from "@/lib/validation";
import { db, tableOf } from "@/offline/db";
import { usePendingCount, useSyncStatus } from "@/offline/hooks";
import { markLoggedOut } from "@/offline/session";
import { clearLocalData, syncNow, uploadEverything } from "@/offline/sync";

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Quotes a value for CSV (Excel / Google Sheets). */
function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function SettingsPage() {
  const router = useRouter();
  const status = useSyncStatus();
  const pending = usePendingCount();
  const [busy, setBusy] = useState(false);

  async function exportJson() {
    const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), note: "Amounts are in paisa (divide by 100)." };
    for (const name of TABLE_NAMES) data[name] = await tableOf(name).toArray();
    download(`home-ledger-backup-${today()}.json`, JSON.stringify(data, null, 2), "application/json");
  }

  async function exportCsv() {
    const people = new Map((await db.people.toArray()).map((p) => [p.id, p.name]));
    const rows = (await db.transactions.orderBy("date").toArray()).map((t) =>
      [t.date, t.type, t.category, (t.amount / 100).toFixed(2), t.method, t.txnRef, t.personId ? people.get(t.personId) : "", t.note].map(csvCell).join(","),
    );
    download(`home-ledger-entries-${today()}.csv`, ["Date,Type,Category,Amount,Method,Transaction ID,Person,Note", ...rows].join("\n"), "text/csv");
  }

  async function logout() {
    if (pending > 0 && !window.confirm(`${pending} change(s) are not synced yet and will be lost. Log out anyway?`)) return;
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearLocalData();
    markLoggedOut();
    router.replace("/login");
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Sync">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd className="capitalize">{status.state.replace("-", " ")}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Last synced</dt>
              <dd>{status.lastSyncedAt ? new Date(status.lastSyncedAt).toLocaleString() : "Never"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Changes waiting</dt>
              <dd>{pending}</dd>
            </div>
            {status.message && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">{status.message}</p>}
          </dl>
          <Button className="mt-4" onClick={() => void syncNow()} disabled={status.state === "syncing"}>
            Sync now
          </Button>
          <p className="mt-3 text-xs text-slate-500">
            Everything you add is saved on this device first and works offline. It is sent to the database automatically when you are online.
          </p>
        </Card>

        <Card title="Backup">
          <p className="text-sm text-slate-600">Download a copy of your data at any time. Works offline too.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportJson}>
              Full backup (JSON)
            </Button>
            <Button variant="secondary" onClick={exportCsv}>
              Entries (CSV / Excel)
            </Button>
          </div>
        </Card>

        <Card title="Changed the database?">
          <p className="text-sm text-slate-600">
            After moving to a new, empty database, press this once on the device that has all your data. It sends every record again.
          </p>
          <Button variant="secondary" className="mt-4" onClick={() => void uploadEverything()} disabled={status.state === "syncing"}>
            Upload everything
          </Button>
        </Card>

        <Card title="Install as an app">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Android / Chrome: browser menu → “Install app” or “Add to Home screen”.</li>
            <li>iPhone / Safari: Share button → “Add to Home Screen”.</li>
            <li>Desktop Chrome / Edge: install icon in the address bar.</li>
          </ul>
        </Card>

        <Card title="Account">
          <p className="text-sm text-slate-600">Logging out removes all data from this device. Your data stays safe in the database.</p>
          <Button variant="danger" className="mt-4" onClick={logout} disabled={busy}>
            Log out
          </Button>
        </Card>
      </div>
    </>
  );
}

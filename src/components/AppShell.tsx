"use client";
/**
 * The frame around every page: navigation (sidebar on desktop, bottom bar on
 * phones), the sync indicator, the login check and automatic syncing.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useIsClient, useLoggedIn, usePendingCount, useSyncStatus } from "@/offline/hooks";
import { startAutoSync, syncNow } from "@/offline/sync";
import { Icon, type IconName } from "./icons";
import { cn } from "./ui";

const NAV: { href: string; label: string; icon: IconName; short?: string; mobile?: boolean }[] = [
  { href: "/", label: "Dashboard", short: "Home", icon: "home", mobile: true },
  { href: "/transactions", label: "Income & Expense", short: "Entries", icon: "list", mobile: true },
  { href: "/udhar", label: "Udhar", icon: "swap", mobile: true },
  { href: "/committee", label: "Committee", icon: "group", mobile: true },
  { href: "/monthly", label: "Monthly record", icon: "calendar" },
  { href: "/investments", label: "Investments", icon: "chart" },
  { href: "/people", label: "People", icon: "users" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const isClient = useIsClient();
  const loggedIn = useLoggedIn();
  const router = useRouter();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (isClient && !loggedIn) router.replace("/login");
  }, [isClient, loggedIn, router]);

  useEffect(() => {
    if (loggedIn) return startAutoSync();
  }, [loggedIn]);

  // Data lives in the browser, so nothing is rendered on the server.
  if (!isClient || !loggedIn) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  return (
    <div className="min-h-dvh bg-slate-50 md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold text-slate-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
          Home Ledger
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                isActive(pathname, item.href) ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>
        <SyncIndicator />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <span className="flex items-center gap-2 font-semibold text-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="h-7 w-7 rounded-lg" />
            Home Ledger
          </span>
          <SyncIndicator compact />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-8">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.filter((item) => item.mobile).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMoreOpen(false)}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
              isActive(pathname, item.href) ? "text-emerald-600" : "text-slate-500",
            )}
          >
            <Icon name={item.icon} />
            {item.short ?? item.label}
          </Link>
        ))}
        <button
          onClick={() => setMoreOpen((open) => !open)}
          className={cn(
            "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
            NAV.some((i) => !i.mobile && isActive(pathname, i.href)) ? "text-emerald-600" : "text-slate-500",
          )}
        >
          <Icon name="more" />
          More
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/30 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-3 bottom-20 rounded-2xl bg-white p-2 shadow-xl">
            {NAV.filter((item) => !item.mobile).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function timeAgo(ms: number) {
  const minutes = Math.floor((Date.now() - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

/** Shows whether data is saved to the server, and lets you sync by tapping. */
export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const status = useSyncStatus();
  const pending = usePendingCount();

  let dot = "bg-emerald-500";
  let text = status.lastSyncedAt ? `Synced ${timeAgo(status.lastSyncedAt)}` : "Not synced yet";
  if (status.state === "syncing") {
    dot = "bg-sky-500 animate-pulse";
    text = "Syncing…";
  } else if (status.state === "offline") {
    dot = "bg-amber-500";
    text = pending ? `Offline · ${pending} waiting` : "Offline";
  } else if (status.state === "error") {
    dot = "bg-rose-500";
    text = "Sync error · tap to retry";
  } else if (pending) {
    dot = "bg-amber-500";
    text = `${pending} waiting to sync`;
  }

  return (
    <button
      onClick={() => void syncNow()}
      title={status.message ?? "Tap to sync now"}
      className={cn(
        "flex items-center gap-2 rounded-lg text-left text-xs text-slate-500 hover:bg-slate-100",
        compact ? "px-2 py-1" : "w-full border border-slate-200 px-3 py-2",
      )}
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} />
      <span className="truncate">{text}</span>
    </button>
  );
}

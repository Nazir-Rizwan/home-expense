"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, FormError, Input } from "@/components/ui";
import { useIsClient, useLoggedIn } from "@/offline/hooks";
import { markLoggedIn } from "@/offline/session";
import { syncNow } from "@/offline/sync";

export default function LoginPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const loggedIn = useLoggedIn();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loggedIn) router.replace("/");
  }, [loggedIn, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Login failed");
      }
      markLoggedIn();
      void syncNow();
    } catch (err) {
      setError(isClient && !navigator.onLine ? "You are offline. Log in once while online." : err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
          <div>
            <h1 className="text-lg font-semibold">Home Ledger</h1>
            <p className="text-xs text-slate-500">Enter your household password</p>
          </div>
        </div>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        </Field>
        <FormError message={error} />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Checking…" : "Log in"}
        </Button>
      </form>
    </main>
  );
}

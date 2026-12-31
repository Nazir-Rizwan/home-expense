"use client";
/**
 * Registers public/sw.js (the service worker that makes the app open offline).
 * Only in production: in development it would cache old code and confuse you.
 */
import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(async () => {
        // When online, ask the service worker to re-download all pages so the
        // offline copy always matches the latest deployed version.
        const registration = await navigator.serviceWorker.ready;
        if (navigator.onLine) registration.active?.postMessage("refresh");
      })
      .catch((error) => console.warn("Service worker registration failed", error));
  }, []);
  return null;
}

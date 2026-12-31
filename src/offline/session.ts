/**
 * Remembers on this device that the user has logged in.
 *
 * The real proof of login is the httpOnly cookie checked by the server.
 * This flag only decides which screen to show, so the app can open
 * offline without asking the server.
 */
const KEY = "hl_logged_in";
const listeners = new Set<() => void>();

export function isLoggedIn() {
  return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
}

export function markLoggedIn() {
  localStorage.setItem(KEY, "1");
  listeners.forEach((l) => l());
}

export function markLoggedOut() {
  localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

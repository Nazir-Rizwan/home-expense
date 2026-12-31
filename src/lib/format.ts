/**
 * Money and date helpers.
 * Money is stored in paisa (integer). Dates are stored as "YYYY-MM-DD" text
 * and months as "YYYY-MM", in the user's LOCAL time (not UTC).
 */
import type { InvestmentKind, Method } from "./validation";

const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "PKR";

const moneyFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 125050 -> "Rs 1,250.50" */
export function formatMoney(paisa: number): string {
  return moneyFormatter.format(paisa / 100);
}

/** "1,250.50" -> 125050. Returns null if it is not a valid positive amount. */
export function toPaisa(input: string): number | null {
  const value = Number(input.replace(/,/g, "").trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/** 125050 -> "1250.5" (for filling an input box) */
export function fromPaisa(paisa: number): string {
  return String(paisa / 100);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date as "YYYY-MM-DD" in local time. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** This month as "YYYY-MM". */
export function thisMonth(): string {
  return today().slice(0, 7);
}

/** "2026-12-18" -> "18 Dec 2026" */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "2026-12" -> "Dec 2026" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

/** addMonths("2026-12", 1) -> "2027-01" */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** monthsBetween("2026-01", "2026-03") -> 2 */
export function monthsBetween(from: string, to: string): number {
  const [y1, m1] = from.split("-").map(Number);
  const [y2, m2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function formatPercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

export const METHOD_LABELS: Record<Method, string> = {
  cash: "Cash",
  bank: "Bank transfer",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
  card: "Card",
  other: "Other",
};

export const INVESTMENT_KIND_LABELS: Record<InvestmentKind, string> = {
  stock: "Stocks",
  mutual_fund: "Mutual fund",
  gold: "Gold",
  crypto: "Crypto",
  savings: "Savings / certificates",
  property: "Property",
  other: "Other",
};

export const EXPENSE_CATEGORIES = [
  "Grocery",
  "Utility bills",
  "Rent",
  "Fuel & transport",
  "Education",
  "Health",
  "Mobile & internet",
  "Dining out",
  "Shopping",
  "Family",
  "Charity",
  "Other",
];

export const INCOME_CATEGORIES = ["Salary", "Business", "Freelance", "Rent received", "Profit", "Gift", "Other"];

# Home Ledger

A small, free-to-run, **offline-first** web app to manage home money:

- daily **income & expenses**
- **udhar**: money you gave (lena hai) and money you took (dena hai), with repayments
- **committee / BC**: monthly installments, payouts, payout turns, transaction IDs
- **investments**: stocks, mutual funds, gold, crypto and more, with your money and your family partners' money kept apart
- **people**: everyone you deal with, and what they owe you or you owe them
- a **dashboard** that shows all of it at a glance

It works **without internet**. Everything is saved on the device first and synced to
a free Postgres database (Neon or Supabase) when you are online. It can be installed on
a phone or PC like a normal app (PWA), and it runs on free plans (Vercel + Neon or Supabase).

---

## Table of contents

1. [Modules](#1-modules)
2. [Architecture](#2-architecture)
3. [Run it on your computer](#3-run-it-on-your-computer)
4. [Database: Neon or Supabase](#4-database-neon-or-supabase)
5. [Deploy free on Vercel](#5-deploy-free-on-vercel)
6. [How offline sync works](#6-how-offline-sync-works)
7. [Database tables](#7-database-tables)
8. [Folder structure](#8-folder-structure)
9. [How to add a new feature (scaling the app)](#9-how-to-add-a-new-feature-scaling-the-app)
10. [Security](#10-security)
11. [What to learn (learning path)](#11-what-to-learn-learning-path)
12. [Roadmap ideas](#12-roadmap-ideas)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Modules

| Module | Page | What you can do |
|---|---|---|
| **Dashboard** | `/` | This month's income, expense and balance; *lena hai* / *dena hai* totals; investment value and profit; a 6-month income vs expense chart; expense by category; running committees; open and overdue udhar; recent entries |
| **Income & Expense** | `/transactions` | Add, edit and delete entries with amount, category, date, method (cash, bank, JazzCash, Easypaisa, card), optional **transaction ID**, optional person and a note. Filter by month and type, and search by category, note, person or transaction ID |
| **Udhar** | `/udhar` | "I gave" and "I took" tabs. **By person**: total given, received back and left, *Give again* (the same udhar next month), one repayment that settles the oldest udhar first, and a **monthly statement**. Each udhar can have a *return by* date and an agreed **monthly return**, with this month's progress |
| **Committee** | `/committee` | Create a committee (amount per member, number of members = months, start month, *I run it* or *I am a member*). Add members with **payout turns**, **mark each member's monthly installment paid** (date, method, transaction ID), record the **payout**, step through months, and see the full payment history |
| **Investments** | `/investments` | Each holding shows **whose money is in it**: you and your partners, **monthly** (like a committee) or **one time with a purpose**. Month-by-month table per person, each person's part and profit/loss, and money given back |
| **Monthly record** | `/monthly` | Pick a month: every record from every module in one list, udhar left at month end, and a 12-month table |
| **People** | `/people` | Add anyone once (name, phone, note) and use them everywhere. Tap a person for their **full statement** (udhar by month, investments, entries). A person still used by records cannot be deleted by mistake |
| **Settings** | `/settings` | Sync status and **Sync now**, download a **full backup (JSON)** or **entries as CSV** (opens in Excel), install instructions, log out |

**Deleting** is permanent: the record is removed from the device **and from the database**.
Deleting an udhar also deletes its repayments, deleting a committee deletes its members
and payments, and deleting an investment deletes its money entries.

**How investment shares are calculated** (`investmentSummary` in `src/lib/calc.ts`):

- Profit and loss are shared by **how much** each person put in, not by **when** they put it in.
  If you put in Rs 50,000, Sara Rs 40,000 and Ali Rs 10,000, a Rs 20,000 profit is shared
  Rs 10,000 / 8,000 / 2,000.
- Adding or giving back money moves the investment's current value by the same amount.
  When the market price changes, press **Update value** and type the new total.
- Someone who takes out their whole part still counts in the split of later profit. When a
  partner leaves for good, it is cleaner to start a new investment for those who stay.
- Udhar, committee and investment entries are **not** added to Income & Expense automatically.

---

## 2. Architecture

```
┌────────────────────────── BROWSER (phone / laptop) ──────────────────────────┐
│                                                                               │
│  ① UI: Next.js pages + React + Tailwind      src/app/(app)/*                  │
│        reads and writes ONLY the local database                               │
│                         │                                                     │
│  ② LOCAL DATABASE: IndexedDB via Dexie.js     src/offline/db.ts               │
│        all your data  +  "outbox" (changes waiting to be sent)                │
│                         │                                                     │
│  ③ SYNC ENGINE                                src/offline/sync.ts             │
│        push outbox ──►   POST /api/sync   ◄── pull changes since last sync    │
│                                                                               │
│  ④ SERVICE WORKER: makes pages open offline   public/sw.js                    │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │ HTTPS, only when online
┌──────────────────────── VERCEL (free Hobby plan) ─────────────────────────────┐
│  ⑤ API (Next.js Route Handlers)                src/app/api/*                   │
│        /api/sync   /api/auth/login   /api/auth/logout   /api/health           │
│        validation: Zod (src/lib/validation.ts)   database: Drizzle ORM        │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │ DATABASE_URL
┌──────────────────── NEON or SUPABASE (free Postgres) ─────────────────────────┐
│  ⑥ Postgres tables                             src/server/schema.ts           │
└───────────────────────────────────────────────────────────────────────────────┘
```

| Layer | Technology | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router) + TypeScript | Frontend and backend in one project; deploys free on Vercel |
| Styling | **Tailwind CSS 4** | Responsive (phone and desktop) without writing CSS files |
| Local database | **IndexedDB** via **Dexie.js** | Stores all data in the browser, so the app works offline |
| Offline pages | **Service worker** (`public/sw.js`) + web app manifest | Opens without internet; installable as an app |
| Validation | **Zod** | One definition of every record, used by both browser and server |
| Database access | **Drizzle ORM** + `postgres` driver | Type-safe SQL, simple migrations, works with any Postgres |
| Database | **Postgres** on Neon or Supabase | Free plan, tiny data, switch providers by changing one variable |
| Login | Password + signed cookie (**jose** JWT) | Simple and safe for a household; no third-party account needed |

**Storage is tiny.** Money is stored as whole numbers in paisa, and rows have no images
or files. One row is about 150–250 bytes, so even 50 entries a day is only about 5 MB per year.
A 500 MB free database would take many decades to fill.

---

## 3. Run it on your computer

**You need:** Node.js 20.12 or newer, and a free Neon or Supabase database (section 4).

```powershell
npm install
```

```powershell
copy .env.example .env.local
```

Open `.env.local` and fill in:

| Variable | What to put |
|---|---|
| `DATABASE_URL` | Your Postgres connection string (see section 4) |
| `DIRECT_DATABASE_URL` | Optional. A direct (non-pooled) string, used only by migrations |
| `APP_PASSWORD` | The password you will type to open the app |
| `AUTH_SECRET` | A random string of at least 32 characters (command below) |
| `NEXT_PUBLIC_CURRENCY` | Optional currency code. Default `PKR` |

Generate `AUTH_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Create the tables in your database (run once, and again whenever the schema changes):

```powershell
npm run db:migrate
```

Start the app:

```powershell
npm run dev
```

Open http://localhost:3000 and log in with `APP_PASSWORD`.
To check that the server and database are configured, open http://localhost:3000/api/health.

> **Note:** offline mode (the service worker) is enabled only in the production build.
> To try it locally, run `npm run build` and then `npm start`.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` / `npm start` | Production build / run it |
| `npm run lint` / `npm run typecheck` | Check code quality / TypeScript types |
| `npm test` | Check the money calculations (udhar, shares, monthly totals) |
| `npm run db:generate` | Create a new SQL migration after you change `src/server/schema.ts` |
| `npm run db:migrate` | Apply migrations to the database |
| `npm run db:studio` | Browse your database in a web UI (Drizzle Studio) |
| `npm run icons` | Regenerate the app icons |
| `npm run dev:wasm` / `build:wasm` / `start:wasm` | Same as dev, build and start, for Windows PCs that block Next.js's compiler (see Troubleshooting) |

---

## 4. Database: Neon or Supabase

The app only needs **one connection string** (`DATABASE_URL`), so you can switch providers at
any time without code changes.

### Option A: Neon (recommended)

The free plan does not delete your project when it is idle. The database sleeps when unused
and wakes in about a second.

1. Sign up at https://neon.tech and create a project (pick the region closest to you).
2. Dashboard → **Connect** → copy the **pooled** connection string. Paste it as `DATABASE_URL`.
3. (Optional) Turn pooling off in the same dialog, copy that string, and paste it as `DIRECT_DATABASE_URL`.

### Option B: Supabase

1. Sign up at https://supabase.com and create a project.
2. Project → **Connect** → copy the **Transaction pooler** string (port `6543`) as `DATABASE_URL`.
3. Copy the **Session pooler** or **Direct connection** string as `DIRECT_DATABASE_URL` (used for migrations).
4. Note: Supabase may **pause free projects after about a week with no activity**. You can
   un-pause from its dashboard. Your data is still on the device, so nothing is lost meanwhile.

### Switching providers later

1. Open the app **online** on the device that has all your data, let it sync, then download a
   **full backup** from Settings.
2. Put the new `DATABASE_URL` (and `DIRECT_DATABASE_URL`) in `.env.local` and on Vercel, run
   `npm run db:migrate`, and redeploy.
3. On that same device open **Settings → Upload everything**. A normal sync sends only new
   changes, so this step is required to fill the new database.
4. Do step 3 **before** opening the app on other devices. Then log out and in on those devices.

Free plan limits change over time; check each provider's pricing page for current numbers.

---

## 5. Deploy free on Vercel

1. Push this project to a GitHub repository (private is fine). `.env.local` is ignored by git, so it is never uploaded.
2. Go to https://vercel.com → **Add New → Project** → import the repository.
3. Under **Environment Variables**, add `DATABASE_URL`, `APP_PASSWORD`, `AUTH_SECRET`
   and, optionally, `NEXT_PUBLIC_CURRENCY`.
4. Click **Deploy**. You get a free `https://your-app.vercel.app` address.
5. Run the migrations against that database once from your computer (`npm run db:migrate`),
   if you have not already.
6. Open the site on your phone and install it: **Add to Home Screen** (iPhone) or **Install app** (Android).

Every `git push` deploys a new version automatically. Open apps pick up the new version the
next time they open online.

The Vercel Hobby plan is for personal, non-commercial use, which fits a home app.

---

## 6. How offline sync works

1. **You save something**, for example an expense. `src/offline/repo.ts` writes it to the local
   database and adds it to the **outbox**, in one transaction. The screen updates immediately,
   online or offline.
2. **The sync engine** (`src/offline/sync.ts`) runs when the app opens, when the internet comes
   back, every minute, and shortly after each save. It sends the outbox to `POST /api/sync`.
3. **The server** (`src/server/sync.ts`):
   - writes each change to Postgres. If two devices edited the same record, the newer edit wins
     (it compares `updatedAt`);
   - **hard-deletes** deleted records and keeps only their id in `deleted_log` for 30 days, so
     your other devices also delete them;
   - replies with everything that changed since this device's last sync.
4. **The device** applies those changes and remembers a cursor for next time.

Other details:

- **IDs are UUIDs created on the device**, so records made offline on two phones never clash.
- A device that has been offline for **more than 30 days** gets a full fresh copy instead of a
  list of changes, so it never keeps records that were deleted elsewhere.
- Changes you make **while a sync is running** are never overwritten. They wait for the next sync.
- The service worker (`public/sw.js`) saves all pages and their JS/CSS, so the app also
  **opens** without internet, not only saves data.

**Delete flow:**

```
Tap Delete (even offline) → removed from this device now → "delete" waits in outbox
Online → server: DELETE FROM table WHERE id = …  (row is really gone)
       → deleted_log keeps only {id, table, time}
Other devices sync → they delete it too → after 30 days the log row is removed as well
```

---

## 7. Database tables

All amounts are in **paisa** (`125050` = Rs 1,250.50). Every synced table also has
`id` (UUID), `updated_at` and `synced_at`.

| Table | Fields |
|---|---|
| `people` | name, phone, note |
| `transactions` | type (expense/income), amount, category, date, method, txn_ref, person_id, note |
| `loans` (udhar) | person_id, direction (given/taken), amount, date, due_date, monthly_amount, note |
| `loan_payments` | loan_id, amount, date, method, txn_ref, note |
| `committees` | name, monthly_amount, total_members, start_month, my_role (organizer/member), note |
| `committee_members` | committee_id, person_id (empty = me), payout_turn |
| `committee_payments` | committee_id, member_id, kind (installment/payout), month, amount, date, method, txn_ref, note |
| `investments` | name, kind, platform, invested (my starting amount), current_value (everybody together), date, status (active/sold), note |
| `investment_entries` | investment_id, person_id (empty = me), kind (contribution/withdrawal), amount, month (empty = one time), date, method, txn_ref, note (purpose) |
| `deleted_log` | id, table_name, deleted_at (ids only, kept 30 days) |

The tables have no foreign keys on purpose. Devices can sync in any order while offline, and the
app deletes child rows itself. The allowed values and lengths are checked by Zod in
`src/lib/validation.ts`.

---

## 8. Folder structure

```
├─ public/
│  ├─ sw.js                    service worker (offline pages)
│  └─ icon-*.png               app icons
├─ drizzle/                    SQL migrations (generated, commit them)
├─ scripts/
│  ├─ generate-icons.mjs       draws the app icons
│  └─ next-wasm.mjs            fallback runner for blocked Windows PCs
├─ tests/                      checks for the money calculations
├─ src/
│  ├─ app/
│  │  ├─ (app)/                pages inside the app frame (need login)
│  │  │  ├─ page.tsx           dashboard
│  │  │  ├─ transactions/      income & expense (+ form)
│  │  │  ├─ udhar/             udhar (+ forms)
│  │  │  ├─ committee/         committee (+ forms)
│  │  │  ├─ investments/       investments
│  │  │  ├─ monthly/           everything, month by month
│  │  │  ├─ people/            people
│  │  │  └─ settings/          sync, backup, logout
│  │  ├─ login/                login page
│  │  ├─ api/                  server endpoints (sync, auth, health)
│  │  ├─ layout.tsx            root HTML, fonts, service worker registration
│  │  └─ manifest.ts           PWA manifest
│  ├─ components/              shared UI (buttons, cards, modal, nav, charts)
│  ├─ lib/
│  │  ├─ validation.ts         ★ every record's shape (Zod), shared by browser and server
│  │  ├─ calc.ts               totals and balances for the dashboard and pages
│  │  └─ format.ts             money, date and label helpers
│  ├─ offline/                 runs in the BROWSER
│  │  ├─ db.ts                 local IndexedDB database (Dexie)
│  │  ├─ repo.ts               save() / remove(): the only way the UI changes data
│  │  ├─ sync.ts               sync engine
│  │  ├─ hooks.ts              React hooks (live data, sync status)
│  │  └─ session.ts            "logged in on this device" flag
│  └─ server/                  runs on the SERVER only
│     ├─ schema.ts             Postgres tables (Drizzle)
│     ├─ db.ts                 database connection
│     ├─ sync.ts               server side of sync
│     └─ auth.ts               password check and session cookie
├─ .env.example                list of settings to copy into .env.local
└─ drizzle.config.ts           migration settings
```

**A good reading order** for the code: `lib/validation.ts` → `offline/db.ts` →
`offline/repo.ts` → `offline/sync.ts` → `server/sync.ts` → any page in `app/(app)/`.

---

## 9. How to add a new feature (scaling the app)

Every module follows the same pattern. Example: a **Budgets** module (monthly limit per category).

1. **Describe the record** in `src/lib/validation.ts`:
   ```ts
   budgets: z.object({ ...base, category: z.string().trim().min(1).max(50), month, limit: amount }),
   ```
2. **Add the Postgres table** in `src/server/schema.ts` (copy an existing table and use
   `...syncColumns()`), then add it to the `tables` map in `src/server/sync.ts`.
3. **Add it to the local database** in `src/offline/db.ts`: a new property, plus a **new version**:
   ```ts
   this.version(3).stores({ budgets: "id, month" }); // next free number; never edit old versions
   ```
4. **Create the migration** and apply it:
   ```powershell
   npm run db:generate
   ```
   ```powershell
   npm run db:migrate
   ```
5. **Build the page** in `src/app/(app)/budgets/page.tsx`. Read with `useTable("budgets")`,
   write with `save("budgets", {...})`, delete with `remove("budgets", id)`.
6. **Add it to the menu** in `src/components/AppShell.tsx` (`NAV` list) and to `PAGES` in
   `public/sw.js` (then change `CACHE_VERSION`).

Sync, offline support, validation and hard delete then work automatically for the new table.

**Adding a field** to an existing table works the same way: add it to the Zod schema (make it
`.nullable().default(null)` so old records stay valid), add it to `schema.ts`, then run generate and migrate.

**Rules that keep it small on free tiers:**

- store money as integers (paisa), never floats;
- don't store images or files in the database (use object storage if you ever need receipts);
- add an index only for fields you search or sync by;
- keep enums as short text values.

---

## 10. Security

- One household password (`APP_PASSWORD`). After login, the browser keeps an **httpOnly**,
  signed cookie valid for 90 days, so the app keeps working offline.
- Every `/api/sync` call checks the cookie. All data sent to the server is validated with Zod.
- Passwords are compared in constant time, and a wrong password waits 1 second (slows guessing).
- Secrets live only in environment variables (`.env.local` locally, Vercel settings in production).
  Never commit `.env.local`.
- Security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`) are set in `next.config.ts`.
- **Log out** on a shared device: it wipes all local data from that browser.
- Use a long password. To log every device out, change `AUTH_SECRET` and redeploy.

---

## 11. What to learn (learning path)

Learn in this order. Each topic lists **where it is used in this project**, so you can read
real code while you learn.

### Level 1: foundations

| Topic | What to learn | Used in | Resource |
|---|---|---|---|
| **HTML & CSS** | Forms, inputs, flexbox, grid, responsive design (media queries) | every page | MDN "Learn web development" |
| **Modern JavaScript** | `let`/`const`, arrow functions, destructuring, spread `...`, array `map`/`filter`/`reduce`, modules, **Promises and async/await**, `fetch` | everywhere | javascript.info |
| **TypeScript** | Types, interfaces, unions, generics, `as const`, type inference | `src/lib/validation.ts` | typescriptlang.org/docs/handbook |
| **Git & GitHub** | commit, branch, push, pull requests | deployment | GitHub Docs: Get started |

### Level 2: frontend

| Topic | What to learn | Used in | Resource |
|---|---|---|---|
| **React** | Components, props, `useState`, `useEffect`, lists and keys, controlled forms, lifting state up | all pages and forms | react.dev/learn |
| **Next.js App Router** | `app/` folder routing, layouts, route groups `(app)`, client vs server components (`"use client"`), Route Handlers (`route.ts`), environment variables | `src/app/` | nextjs.org/learn |
| **Tailwind CSS** | Utility classes, responsive prefixes (`sm:` `md:` `lg:`), spacing, colors | all components | tailwindcss.com/docs |

### Level 3: offline-first and PWA (the special part of this app)

| Topic | What to learn | Used in | Resource |
|---|---|---|---|
| **IndexedDB** | What it is (a database inside the browser), object stores, keys, indexes, transactions, versions | `src/offline/db.ts` | MDN "Using IndexedDB" |
| **Dexie.js** | `db.version().stores()`, `put`, `bulkPut`, `where().equals()`, `transaction()`, **`useLiveQuery`** | `src/offline/*` | dexie.org/docs/Tutorial |
| **Service workers** | Lifecycle (install → activate → fetch), the Cache API, caching strategies (network-first, cache-first, stale-while-revalidate), updating the worker | `public/sw.js` | web.dev "Learn PWA" (Service workers, Caching) |
| **PWA** | Web app manifest, icons, installability, HTTPS requirement, `display: standalone` | `src/app/manifest.ts` | web.dev "Learn PWA" |
| **Offline sync concepts** | Outbox / queue pattern, client-generated IDs (UUID), last-write-wins conflicts, tombstones (`deleted_log`), sync cursors | `src/offline/sync.ts`, `src/server/sync.ts` | Read those two files top to bottom; search "offline-first sync patterns" |
| **Browser APIs** | `navigator.onLine`, the `online`/`offline` events, `localStorage`, `visibilitychange` | `src/offline/sync.ts` | MDN |

### Level 4: backend and database

| Topic | What to learn | Used in | Resource |
|---|---|---|---|
| **HTTP & REST basics** | Methods (GET/POST), status codes (200, 400, 401, 500), JSON, headers, cookies | `src/app/api/` | MDN "An overview of HTTP" |
| **SQL & Postgres** | Tables, data types, primary keys, indexes, `SELECT`/`INSERT`/`UPDATE`/`DELETE`, `WHERE`, **upsert** (`ON CONFLICT`), transactions | `drizzle/0000_init.sql` | postgresqltutorial.com |
| **Drizzle ORM** | Defining tables, queries, `onConflictDoUpdate`, migrations with drizzle-kit | `src/server/` | orm.drizzle.team/docs |
| **Zod** | Schemas, `parse`/`safeParse`, `z.infer` types | `src/lib/validation.ts` | zod.dev |
| **Auth basics** | Password hashing vs comparison, cookies (`httpOnly`, `secure`, `sameSite`), JWT signing and verification | `src/server/auth.ts` | jwt.io/introduction, OWASP Cheat Sheets |
| **Environment variables & secrets** | `.env` files, never committing secrets | `.env.example` | Next.js docs: Environment Variables |

### Level 5: deploy and operate

| Topic | What to learn | Resource |
|---|---|---|
| **Vercel** | Import from GitHub, environment variables, deployments, logs | vercel.com/docs |
| **Neon / Supabase** | Projects, connection strings, pooled vs direct connections, backups | neon.tech/docs, supabase.com/docs |
| **Chrome DevTools** | Application tab (IndexedDB, Service Workers, Cache Storage, Manifest), Network tab (**Offline** mode), Console | developer.chrome.com/docs/devtools |

**Practice tip:** open DevTools → **Application** while using the app. You can watch your
records appear in **IndexedDB → home-ledger**, see pending changes in **outbox**, and turn on
**Network → Offline** to watch the app keep working.

---

## 12. Roadmap ideas

Ideas for later versions. Each fits the pattern in section 9.

- **Recurring entries** (rent, bills) created automatically each month
- **Budgets** per category, with warnings on the dashboard
- **Buy/sell lots and dividends** for investments, and profit shared by time as well as amount
- **Separate logins** for family members (a `users` table plus a `household_id` on each record)
- **Reminders** for due udhar and committee installments (Web Push)
- **Monthly report** as PDF
- **Restore from backup** (import the JSON file)
- **Dark mode**

---

## 13. Troubleshooting

| Problem | Fix |
|---|---|
| `/api/health` shows `database: false` | Check `DATABASE_URL`. For Supabase use the pooler string; make sure the password in the URL is correct and special characters are URL-encoded |
| Sync says "Please log in again" | The 90-day session expired or `AUTH_SECRET` changed. Log in again; unsynced changes are kept and sent after login |
| "Sync error" in the corner | Tap it to retry, and see the message in **Settings → Sync**. Changes stay safely in the outbox until they succeed |
| `npm run db:migrate` hangs or fails on Supabase | Set `DIRECT_DATABASE_URL` to the Session pooler or Direct connection string |
| Windows: **"An Application Control policy has blocked this file"** when running `npm run dev` or `npm run build` | Windows Smart App Control is blocking Next.js's compiler file. Use `npm run dev:wasm`, `npm run build:wasm` and `npm run start:wasm` instead (slower, same result). Vercel is not affected |
| The app shows an old version after a deploy | Open it once while online; it updates itself. To force it, reload, or clear site data in DevTools → Application |
| An entry is missing on another device | Open the app on the device that created it while online, so it can push its outbox |

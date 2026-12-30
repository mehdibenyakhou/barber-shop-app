# SPEC: Barber Shop Management App

Status: **Draft v1, awaiting owner review**
Owner: Mehdi
Last updated: 2026-12-13

---

## 1. Objective

### Problem
Running the shop today depends on memory, paper and phone calls: who is booked, which barber is free, how much came in today, which products are running out.

### Goal
A web app that runs Mehdi's own barber shop day to day, built so it can later be sold to other shops (multi-shop ready from day one, but only one shop is set up in v1).

### Users (three roles)
| Role | What they do |
|---|---|
| **Owner** | Manages the shop: services, prices, barbers, hours, stock, currency, language; sees all reports; can do anything a barber can. |
| **Barber** | Sees own schedule, marks appointments done or no-show, takes walk-ins, records payments, adds client notes. |
| **Client** | Books online without calling: picks service, barber (or "any"), date and time; sees, cancels or reschedules own bookings. |

### v1 features and acceptance criteria

**F1. Online booking**
- A client can book in 3 steps or fewer: service → barber (or "any") → time slot.
- Only real free slots are shown (barber working hours, minus days off, minus existing bookings, using the service duration).
- Two clients can never book the same barber at the same time (enforced in the database, not only in the UI).
- Client can cancel or reschedule up to a cutoff set by the owner (default 2 hours before).
- Owner and barbers can also create bookings for a client by phone.

**F2. Barber schedules**
- Owner sets weekly working hours per barber, plus breaks and days off.
- Each barber sees a day view and a week view of their own appointments; owner sees all barbers side by side.

**F3. Services and prices**
- Owner creates services with name (in FR/AR/EN), duration, price and active/inactive.
- Optional: a different price per barber for the same service.

**F4. Client records**
- Name, phone, optional email, notes (e.g. preferred cut), visit history and total spent.
- Clients create an account to book online (phone or email login).
- Search clients by name or phone.

**F5. Walk-in queue**
- Barber or owner adds a walk-in with name and service; the queue shows order and estimated wait.
- A walk-in can be assigned to the first free barber or a chosen one, and becomes a visit when started.

**F6. Payments (record only)**
- When a visit ends, staff record the amount, method (cash, card on terminal, other) and optional tip.
- No online card payments and no card data stored in v1.

**F7. In-app reminders and notifications**
- Clients see an in-app banner/notification for upcoming appointments (day before, and same day).
- Barbers get in-app notifications for new, cancelled and rescheduled bookings.
- Owner gets in-app alerts for low product stock.
- *SMS, WhatsApp and email reminders are out of scope for v1 (planned later).*

**F8. Reports**
*(Removed from v1 on 2026-12-16, added back at Mehdi's request on 2026-12-30.)*
- By day, week (Saturday to Friday), month, year or chosen dates, compared with the period before: revenue, paid visits, average per visit, tips.
- Sales over time, by payment method, barber, service, product (with its margin) and client; busiest days and hours; no-shows, cancellations and finished visits that were not checked out.
- A sale counts on the day it was paid, in the shop's time zone. Tips are never part of revenue.
- Owner only: barbers see no amounts.
- Export to CSV, ready for Excel.

**F9. Product stock**
- Owner tracks products (gel, shampoo, etc.): quantity, low-stock threshold, cost and sale price.
- Selling a product during a visit reduces stock and counts in revenue.

**F10. Languages and currency**
- Interface in **French, Arabic and English**; each user chooses their language. Arabic shows right-to-left.
- Owner chooses the shop currency in settings (e.g. USD, EUR, DZD, MAD, TND). All prices and reports show in that currency with correct formatting.
- Reading taken: one currency per shop (set by the owner), not a different currency per client.

**F11. Loyalty card** *(added at Mehdi's request, 2026-12-22)*
- Off by default; the owner turns it on in settings and chooses the number of stamps (default 10) and the reward text (FR/AR/EN).
- Every paid visit adds one stamp by itself; a visit charged 0 adds none. Staff give the reward from the client file, which takes the stamps of a full card.
- Clients see their card in the app and can add the shop to their phone's home screen from it (Android: install prompt; iPhone: short Safari instructions).
- Google Wallet and Apple Wallet buttons sit under it. Each button shows only when its keys are configured (see `docs/WALLET.md`).
- Staff see the clients who stopped coming (default 30 days, nothing booked) and can send an in-app reminder, at most once a week.

### Planned for phase 2: "you're near the shop" reminder
- When a client who opted in passes near the shop (e.g. within 150 to 300 m), the phone shows a notification such as "It's been 3 weeks since your last cut. Book now?".
- Needs a native mobile app (Expo / React Native with `expo-location` geofencing + `expo-task-manager` + local notifications). Browsers and PWAs cannot watch location in the background.
- Rules: only if the client allowed "always" location; only if last visit is older than N days (owner sets, default 21); at most once a week; never if they already have a booking; location is checked on the phone and never stored on the server.
- The v1 backend (Supabase) is reused as is; the mobile app is a second client.

### Out of scope for v1
- SMS, WhatsApp and email reminders
- Online card payments
- Selling to other shops: sign-up flow for new shops, subscriptions, billing
- Native iOS/Android apps (the web app is mobile-first and installable as a PWA)
- Gift cards, marketing campaigns

---

## 2. Tech stack (proposed default, to confirm)

| Layer | Choice | Why |
|---|---|---|
| Frontend + backend | **Next.js (App Router) + TypeScript** | One codebase for client, barber and owner screens |
| UI | Tailwind CSS + shadcn/ui | Fast, accessible, supports RTL |
| Database + auth | **Supabase** (Postgres, Auth, Row Level Security) | Roles and per-shop data isolation enforced in the database |
| i18n | next-intl (fr, ar, en) | Translations + RTL |
| Money | Integer minor units + `Intl.NumberFormat` | No floating-point rounding errors |
| Hosting | Vercel | Simple deploys and previews |
| Tests | Vitest, Playwright | Unit/integration + end-to-end |

Multi-shop readiness: every business table has a `shop_id`, and Row Level Security limits each user to their own shop.

---

## 3. Commands

```bash
npm install            # install dependencies
npm run dev            # local dev server (http://localhost:3000)
npm run build          # production build
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit + integration
npm run test:e2e       # Playwright end-to-end
npx supabase start     # local database
npx supabase db reset  # re-apply migrations + seed data
```

---

## 4. Project structure

```
/
├── SPEC.md
├── src/
│   ├── app/
│   │   ├── [locale]/
│   │   │   ├── (public)/        # shop page, client booking
│   │   │   ├── (client)/        # my bookings, profile
│   │   │   ├── (staff)/         # barber: schedule, queue, checkout
│   │   │   └── (owner)/         # settings, services, barbers, stock, reports
│   │   └── api/
│   ├── components/              # shared UI
│   ├── features/                # booking, schedule, queue, payments, stock, reports
│   ├── lib/                     # supabase client, money, dates, auth helpers
│   └── i18n/                    # fr.json, ar.json, en.json
├── supabase/
│   ├── migrations/              # SQL migrations (schema + RLS policies)
│   └── seed.sql
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

### Core data model
`shops` (name, currency, timezone, default language, cancel cutoff) · `profiles` (user, role, shop, language) · `barbers` · `working_hours` · `time_off` · `services` (+ translations) · `barber_service_prices` · `clients` · `appointments` (status: booked, done, cancelled, no_show) · `walk_ins` · `payments` · `products` · `stock_movements` · `notifications`

---

## 5. Code style

- TypeScript strict mode; no `any`.
- Validate all input at the edge with Zod schemas; parse once, then use typed data.
- Money is stored as integers in minor units (e.g. cents, centimes) with the shop currency code; never floats.
- Times stored in UTC; displayed in the shop timezone.
- No hard-coded user-facing text: every string comes from the translation files (fr, ar, en).
- Use logical CSS properties (`ms-`, `me-`, `start`, `end`) so RTL works without separate styles.
- Server Components by default; client components only where interaction needs it.
- Small, focused files grouped by feature. Conventional commit messages.

---

## 6. Testing strategy

| Level | What | Tool |
|---|---|---|
| Unit | Slot calculation, money formatting, queue wait estimate, report totals | Vitest |
| Integration | Database rules: no double booking, RLS (barber can't see another shop, client sees only own bookings), stock decrement | Vitest + local Supabase |
| End-to-end | Client books → barber sees it → visit done → payment recorded → shows in report; same flow in Arabic (RTL) | Playwright |

- Booking conflicts and permissions are the highest-risk areas; they must have tests before release.
- Every bug fix starts with a failing test.
- CI runs lint, typecheck and tests on every pull request.

---

## 7. Boundaries

**Always**
- Enforce roles and shop isolation with Row Level Security, not only in the UI.
- Keep all three languages complete when adding a screen.
- Run lint, typecheck and tests before opening a pull request.
- Use database migrations for every schema change.

**Ask first**
- Adding a paid service or new third-party dependency.
- Changing the data model in a way that breaks existing data.
- Anything that touches the live (production) database or deploys to production.
- Adding features listed as out of scope.

**Never**
- Store card numbers or payment card data.
- Send SMS, WhatsApp or email to real clients (not in v1).
- Commit secrets or API keys to the repository.
- Delete production data.

---

## 8. Open questions for Mehdi

1. Is the proposed stack (Next.js + Supabase + Vercel) OK, or do you have a preference?
2. Currency: one currency per shop set by the owner (my reading), correct?
3. Should clients be able to book without creating an account (just name + phone)?
4. Which country/timezone is the shop in, and what is the default language?
5. Do barbers have different prices for the same service?

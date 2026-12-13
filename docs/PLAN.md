# PLAN: Barber Shop Management App (v1)

Status: **v1.1, D1 and D3 confirmed by Mehdi**
Source: `/mnt/project-files/spec/SPEC.md`
Last updated: 2026-12-13

Each task is one pull request: small, reviewable, with lint + typecheck + tests green in CI.
Tasks are ordered by dependency. `Depends on` lists the tasks that must be merged first.

---

## Decisions this plan assumes (change any of them before coding starts)

| # | Topic | Default taken in this plan | Why |
|---|---|---|---|
| D1 | Login | **Email or phone number + password, no SMS provider** (confirmed by Mehdi). Phone is normalized (E.164, +213 by default) and mapped internally to a Supabase account, so no SMS is sent. | SMS provider (OTP, password reset by SMS) is added later. Until then a phone-only user who forgets their password is reset by the owner. |
| D2 | Booking without an account | **Not in v1.** Staff can book for phone-in clients without an account (F1). | Keeps auth and "my bookings" simple. Easy to add later. |
| D3 | Timezone / default language | **Africa/Algiers, French** (confirmed by Mehdi), editable in shop settings | |
| D4 | Per-barber prices | **Built** (optional override per barber) | Spec F3 lists it; cheap to add in the schema now. |
| D5 | Supabase | **New free-tier project** for the salon (your "PFE" project stays untouched) | Free plan allows 2 active projects. No paid resource. |
| D6 | Reminder timing (F7) | Scheduled job every 15 min with Supabase `pg_cron` (free) | No external service needed. |

---

## Milestones

| Milestone | After task | What you can do |
|---|---|---|
| **M0 Foundations** | T4 | Empty app online (preview), in FR/AR/EN, with login. |
| **M1 Booking works** | T11 | Clients book online; barbers see and manage their bookings. Usable in the shop. |
| **M2 Shop operations** | T15 | Walk-ins, checkout with payments and product sales, client records. |
| **M3 Full v1** | T19 | Notifications, stock, reports, settings. |
| **M4 Release** | T21 | Tested end to end, production deploy (with your approval). |

---

## Phase 0: Foundations

### T1. Repository and project scaffold
- Create private GitHub repo `barber-shop-app` under `mehdibenyakhou`.
- Next.js (App Router) + TypeScript strict, Tailwind, shadcn/ui, ESLint, Vitest, Playwright.
- GitHub Actions CI: lint, typecheck, unit tests, build on every PR.
- Folder layout from SPEC §4; SPEC.md and PLAN.md committed.

**Acceptance**
- `npm run lint`, `typecheck`, `test`, `build` all pass locally and in CI.
- A PR with a deliberate type error fails CI.

### T2. Languages and right-to-left (F10)
- next-intl with `fr`, `ar`, `en`; locale in the URL (`/fr/...`); language switcher.
- `<html dir="rtl">` for Arabic; logical CSS properties only.
- A check fails CI if a key exists in one language file but not the others.

**Acceptance**
- Switching language changes every visible string; no hard-coded text on the page.
- Arabic page renders right-to-left (menus and text aligned on the right).
- Removing a key from `ar.json` makes CI fail.
- Depends on: T1

### T3. Database foundation, auth and roles
- Create Supabase project (D5). Local Supabase for development.
- Migrations: `shops`, `profiles` (role: owner / barber / client, `shop_id`, language).
- Row Level Security helper functions (`current_shop_id()`, `current_role()`); RLS on by default on every table.
- Sign-up and login with **email or phone number + password** (D1), no SMS; owner can reset a barber's or client's password; owner account created by seed script.
- Seed: one shop (Mehdi's), one owner, two barbers, one client.

**Acceptance**
- Integration test: a user of shop A cannot read or write any row of shop B.
- Integration test: a client cannot change their own role.
- Login works with an email + password and with a phone number + password (`0555…` and `+213555…` both accepted); no SMS or e-mail is sent.
- Two accounts cannot share the same phone number or email.
- Login and logout work in all three languages.
- Depends on: T1

### T4. Money, dates and time zone library
- `lib/money.ts`: integer minor units + currency code; format with `Intl.NumberFormat` per locale (incl. DZD, MAD, TND, EUR, USD).
- `lib/dates.ts`: store UTC, display in shop timezone.
- First preview deploy on Vercel (preview only, not production).

**Acceptance**
- Unit tests: 1500 centimes EUR shows "15,00 €" in FR and "€15.00" in EN; DZD and MAD format correctly in AR; no float arithmetic anywhere in the module.
- Unit test: an appointment at 09:00 shop time across a DST change is stored and shown correctly.
- Preview URL opens the app.
- Depends on: T1

---

## Phase 1: Catalogue and staff

### T5. Services and prices (F3)
- Tables `services` (+ FR/AR/EN names), `barber_service_prices` (optional override).
- Owner screens: list, create, edit, activate/deactivate service.

**Acceptance**
- Owner creates "Coupe + barbe", 45 min, 1500 DZD, in 3 languages; client sees the name in their language.
- An override price for one barber is used for that barber only.
- Inactive services are hidden from booking. Barbers and clients cannot edit services (RLS test).
- Depends on: T2, T3, T4

### T6. Barbers, working hours, breaks and days off (F2)
- Tables `barbers`, `working_hours` (weekly, with breaks), `time_off`.
- Owner screens to invite a barber (email), set weekly hours, add days off.

**Acceptance**
- Owner sets Mon–Sat 09:00–19:00 with a 13:00–14:00 break for a barber; it is saved and shown.
- A barber can see but not change another barber's hours (RLS test).
- Depends on: T3

---

## Phase 2: Booking (highest risk)

### T7. Free-slot calculation
- Pure function: working hours − breaks − days off − existing bookings, sliced by service duration, in the shop timezone; "any barber" merges all barbers.

**Acceptance**
- Unit tests cover: break in the middle of the day, day off, back-to-back bookings, service longer than the remaining gap, "any barber", past slots today hidden, DST day.
- Depends on: T4, T5, T6

### T8. Appointments with no double booking (F1)
- Table `appointments` (status: booked, done, cancelled, no_show).
- Postgres **exclusion constraint** (`btree_gist`, time range per barber, active statuses only), so two bookings for the same barber can never overlap.
- RLS: client sees own; barber sees own; owner sees all in the shop.

**Acceptance**
- Integration test: two simultaneous inserts for the same barber and time → exactly one succeeds.
- Integration test: a cancelled appointment frees the slot.
- RLS tests for the three roles.
- Depends on: T3, T6

### T9. Client online booking flow (F1)
- 3 steps: service → barber (or "any") → time slot, then confirm.
- Mobile-first; works in FR/AR/EN.

**Acceptance**
- A client books in 3 steps or fewer and sees a confirmation.
- Only slots from T7 are shown; if the slot was taken meanwhile, the client sees a clear message and fresh slots (no error page).
- Playwright test of the full flow in FR and AR.
- Depends on: T7, T8

### T10. My bookings: cancel and reschedule (F1)
- Client page with upcoming and past bookings; cancel or reschedule until the owner's cutoff (default 2 h).

**Acceptance**
- Cancel/reschedule allowed 3 h before, refused 1 h before (enforced in the database, not only hidden in the UI).
- Rescheduling uses the same free-slot rules and the same no-double-booking guarantee.
- Depends on: T9

### T11. Staff booking by phone + barber schedule views (F1, F2)
- Barber and owner create a booking for a client (existing or new client record without login).
- Barber: day and week view of own appointments; mark done / no-show.
- Owner: all barbers side by side.

**Acceptance**
- Staff booking respects the same slot and conflict rules as online booking.
- Barber sees only their own column; owner sees all.
- Marking "no-show" updates the appointment and the client history.
- **Milestone M1 reached.**
- Depends on: T8, T9

---

## Phase 3: Shop operations

### T12. Client records and search (F4)
- Client file: name, phone, optional email, notes, visit history, total spent.
- Search by name or phone.

**Acceptance**
- Search by part of a phone number or name returns the client in under 1 s with 1,000 seeded clients.
- Total spent equals the sum of that client's payments (integration test).
- Barbers can add notes; clients cannot see staff notes.
- Depends on: T11

### T13. Walk-in queue (F5)
- Add walk-in (name, service); queue order and estimated wait; assign to first free barber or a chosen one; "start" turns it into a visit.

**Acceptance**
- Unit tests for the wait estimate (several barbers, booked appointments in between).
- Starting a walk-in creates a visit that cannot overlap an existing booking for that barber.
- Depends on: T8, T11

### T14. Products and stock (F9)
- Tables `products`, `stock_movements`. Owner screens: products, quantity, low-stock threshold, cost and sale price, manual adjustment.

**Acceptance**
- Stock quantity always equals the sum of movements (integration test).
- Stock can't go below zero without an explicit owner adjustment.
- Depends on: T3, T4

### T15. Checkout: payments and product sales (F6, F9)
- At the end of a visit: amount, method (cash / card on terminal / other), optional tip, optional products sold.
- One database transaction: payment + stock decrement + appointment marked done.

**Acceptance**
- If any part fails, nothing is saved (integration test).
- No card data field exists anywhere in the schema.
- Product sales count in revenue; tips are tracked separately.
- **Milestone M2 reached.**
- Depends on: T12, T13, T14

---

## Phase 4: Notifications, reports, settings

### T16. In-app notifications and reminders (F7)
- Table `notifications`; bell + banner in the UI, updated live (Supabase Realtime).
- Barbers: new / cancelled / rescheduled bookings. Owner: low stock. Clients: reminder the day before and the same day (`pg_cron`, D6).

**Acceptance**
- A booking made by a client appears in the barber's notifications within 5 s without page reload.
- Reminder job is idempotent: running it twice never creates two reminders for the same appointment.
- No email, SMS or WhatsApp is sent.
- Depends on: T11, T15

### T17. Reports and CSV export (F8)
- Daily and monthly: revenue, visits, no-shows, per-barber revenue and visits, top services; CSV export.

**Acceptance**
- Report totals match a hand-calculated seed dataset (unit + integration tests).
- A barber only sees their own numbers (RLS test).
- CSV opens correctly in Excel with Arabic text (UTF-8 with BOM).
- Depends on: T15

### T18. Shop settings (F10)
- Owner: shop name, currency, timezone, default language, cancellation cutoff, reminder options.

**Acceptance**
- Changing the currency updates how all prices and reports display.
- Changing the cutoff changes what clients are allowed to cancel (T10 tests re-run with a new value).
- Depends on: T4, T10

### T19. Installable app (PWA)
- Manifest, icons, add-to-home-screen on Android and iOS.

**Acceptance**
- Lighthouse PWA "installable" check passes; app opens full screen from the home screen.
- **Milestone M3 reached.**
- Depends on: T2

---

## Phase 5: Release

### T20. End-to-end tests and security pass
- Playwright: client books → barber sees it → visit done → payment recorded → shows in report, in FR and in AR.
- Review all RLS policies; Supabase security advisors show no warnings.

**Acceptance**
- E2E suite green in CI.
- Supabase advisors: 0 security warnings.
- Depends on: T16, T17, T18

### T21. Production launch (**needs your approval**)
- Production environment variables on Vercel; production Supabase data (your real services, barbers, hours).
- Optional: your own domain name (paid, only if you want it).

**Acceptance**
- You approve the go-live; production URL works on your phone in all three languages.
- **Milestone M4 reached.**
- Depends on: T20

---

## Phase 2 product work (after v1, not planned in detail)
- "You're near the shop" reminder: Expo / React Native app reusing the same Supabase backend (SPEC phase 2).
- SMS / WhatsApp / email reminders.
- Sign-up flow and billing for other shops.

## What I need from you before starting T1
1. Approve this plan (or tell me what to change).
2. Confirm or change decisions D1 to D6 above.

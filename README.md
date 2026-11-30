# KRAEV POS

Next.js Point of Sale for KRAEV, backed by **Supabase** (Postgres + Storage + Realtime) and **Resend** for outbound email. No Gemini or Genkit required.

## Setup

1. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` — [kraevdb project URL](https://supabase.com/dashboard/project/nmicnevhfvxndigtbvro)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or anon key)
   - `SUPABASE_SERVICE_ROLE_KEY` (server/seed only)
   - Optional: `RESEND_API_KEY` for EOD emails (see [Resend (no domain)](#resend-no-domain) below)

2. Apply migrations from `supabase/migrations/` (or use the Supabase dashboard / MCP).

3. Seed demo data:

```bash
npm run seed:supabase
```

4. Dev server:

```bash
npm run dev
```

Default seed login: **owner** / **password** (or **admin** / **password** on first login creates admin).

## Resend (no domain)

If you do not have a verified sending domain yet:

- Do **not** use `noreply@resend.com` or other unverified addresses.
- Leave `RESEND_FROM` unset in `.env.local`. The app defaults to **`KRAEV <onboarding@resend.dev>`** (Resend sandbox).
- In **System Settings → EOD report recipient**, use the **same email as your Resend account**. Sandbox sends only deliver to that address; other recipients return 403 until you verify a domain.
- Set `RESEND_API_KEY` and `NEXT_PUBLIC_EMAIL_OUTBOUND_ENABLED=true`.

When you verify a domain in [Resend](https://resend.com/domains), set `RESEND_FROM=KRAEV <noreply@yourdomain.com>` and any real EOD recipient you want. The mailbox does not need to exist in advance—only the domain must be verified.

## Pickup number announcements (Call)

Orders and Order Queue include a **Call** button that speaks the pickup number aloud (LifeHub-style **Piper** TTS in the browser, with speech-synthesis fallback).

1. One-time per machine: `npm run download:piper-voices` (~60MB per voice; defaults download female + male US voices).
2. On **Orders** or **Order Queue**, tap **Enable sound** once (browser autoplay unlock).
3. Tap **Call** on a transaction or **Call number** on a queue card.

Chime file is optional at `public/sfx/pickup-chime.wav`; announcements still work without it.

## Bluetooth thermal printers (kitchen + cashier)

Silent ESC/POS printing over **Web Bluetooth** (no browser print dialog when Bluetooth is enabled for a slot):

1. Use **Chrome** or **Edge** on desktop (not iOS Safari).
2. Serve the app over **HTTPS** or **localhost**.
3. In Chrome, enable **chrome://flags/#enable-web-bluetooth-new-permissions-backend**, restart the browser.
4. In the app: **Settings → Printers** — enable each slot, choose **Bluetooth**, tap **Choose device again** (first time only), then save if needed.
5. Wait for **Printer ready** on each saved slot (tap the status pill or **Reconnect** if it says offline). Use **Test print** to verify.

**Saved vs connected:** “Saved printer” in settings only means the device name/ID is stored. **Printer ready** means the browser has an active Bluetooth link. Use **Reconnect** / tap the status pill — not **Choose device again** — when the printer is already saved.

Pair once per origin; POS and Settings run automatic reconnect after reload. If a sale fails to print, a **Bluetooth printer not available** dialog offers **Reconnect** and **Choose device again** (Lifehub-style). Silent HTML print is not used when Bluetooth is enabled for that slot.

Optional **Kiosk printing** still uses the browser print dialog only when a slot is disabled or not using Bluetooth/USB/IP.

## Scripts

- `npm run seed:supabase` — seed categories, inventory, menu, main-branch store, owner user
- `npm run build` — production build (PWA enabled)
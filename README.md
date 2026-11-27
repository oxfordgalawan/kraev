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

## Scripts

- `npm run seed:supabase` — seed categories, inventory, menu, main-branch store, owner user
- `npm run build` — production build (PWA enabled)
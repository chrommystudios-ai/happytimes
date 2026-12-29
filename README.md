# Happy Times Bakes

Mobile-first ordering site for a home bakery in Coimbatore. React + Vite + TypeScript + Tailwind + Supabase (Google OAuth + Postgres + RLS + Edge Functions). INR, `Asia/Kolkata`, Cash on Delivery only.

## Supabase setup (Google sign-in via Supabase Auth)

1. Copy `.env.example` to `.env` and fill only publishable public variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, plus optional public `VITE_BAKERY_*` values). Never place `service_role` or `RESEND_API_KEY` in frontend env files.
2. In Supabase Dashboard → **Authentication → Providers → Google**: enable Google OAuth using server-managed client credentials.
3. In Supabase Dashboard → **Authentication → URL Configuration**: set Site URL and Redirect URLs (`/auth/callback`).
4. Apply the migrations in `supabase/migrations/` in order (`supabase db push`).
5. Sign in once with Google on the site, then promote the owner's email to admin via SQL Editor:

```sql
update public.profiles set role = 'admin'
where lower(email) = lower('owner@example.com');
```

## Production launch checklist

1. **Owner & customer emails (Resend):** Set Edge Function secrets and deploy `notify-owner`:

```sh
supabase secrets set RESEND_API_KEY=re_xxx OWNER_EMAIL=owner@example.com RESEND_FROM_EMAIL="Happy Times Bakes <orders@yourdomain.com>" SITE_URL="https://happytimes.vercel.app"
supabase functions deploy notify-owner --no-verify-jwt
```

2. **Database backups & security advisors:** Enable automated backups in Supabase and review Security Advisors cleanly.

## Server-enforced rules

- Prices and coupon discounts are recalculated on the server in `place_order()`; client totals are ignored. `1.5 kg = 1 kg + 0.5 kg`, `2 kg = 2 × 1 kg`. Brownies: `0.5 kg` and `1 kg` only.
- Earliest delivery is 48 hours (`72 hours` with tiered/shaped/photo customisations), computed in `Asia/Kolkata`.
- Capacity and idempotency use PostgreSQL advisory locks (`pg_advisory_xact_lock`).
- Server-side rate limiting applies to `place_order()`, `validate_coupon()`, `unsubscribe_by_token()`, and `notify-owner` email dispatch.
- Every table has Row-Level Security (RLS) enabled; `profiles.role` cannot be modified by customers.

## Checks

- Static typecheck, lint & production build: `npm run lint && npm run build`

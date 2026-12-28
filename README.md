# Happy Times

Mobile-first ordering site for a home bakery. React + Vite + TypeScript + Tailwind + Supabase (Auth + DB). INR, `Asia/Kolkata`, Cash on Delivery only.

## Supabase setup (Google sign-in via Supabase Auth)

1. Copy .env.example to .env and fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, plus business details (VITE_BAKERY_*).
2. Supabase Dashboard -> **Authentication -> Providers -> Google**: enable, paste the Google OAuth Client ID and Secret.
3. Supabase Dashboard -> **Authentication -> URL Configuration**: Site URL https://happytimes.vercel.app; Redirect URLs https://happytimes.vercel.app/auth/callback and http://localhost:5173/auth/callback.
4. Google Cloud Console -> OAuth client (Web): authorized redirect URI https://<project-ref>.supabase.co/auth/v1/callback; authorized JS origins https://happytimes.vercel.app.
5. Apply the migrations in supabase/migrations/ in order (supabase db push or SQL Editor), including ...000012_supabase_auth_google.sql.
6. Sign in once with Google on the site, then promote the owner's email to admin if needed:

`sql
update public.profiles set role = 'admin'
where lower(email) = lower('owner@example.com');
```

## Production launch checklist (Vercel + Supabase + Clerk + Resend)

1. **Clerk Production:** Switch your Clerk app to a **Production** instance on your live domain with your own Google OAuth client credentials, copy `VITE_CLERK_PUBLISHABLE_KEY` (`pk_live_...`) into Vercel environment variables, and add your production Clerk issuer domain in Supabase Third-Party Auth.
2. **Owner & customer emails (Resend):** Verify a sending domain in Resend, then set secrets and deploy `notify-owner` with JWT gateway check off (the function verifies Supabase Auth JWTs & RLS directly through PostgREST):

```sh
supabase secrets set RESEND_API_KEY=re_xxx OWNER_EMAIL=owner@example.com RESEND_FROM_EMAIL="Happy Times <orders@yourdomain.com>"
supabase functions deploy notify-owner --no-verify-jwt
```

3. **Separate dev & production projects:** Keep a separate Supabase project for staging/testing so schema changes are tested before pushing to production.
4. **Database backups:** Enable Daily Backups in Supabase (or take a logical dump before major changes with `pg_dump --clean --if-exists`), and verify restore on a fresh branch/staging project.

## Rules enforced by the database

- Prices are recalculated on the server in `place_order()`; client prices are ignored. `1.5 kg = 1 kg + 0.5 kg`, `2 kg = 2 × 1 kg`. Brownies: `0.5 kg` and `1 kg` only.
- Earliest delivery is 48 hours (`72 hours` with tiered/shaped/photo customisations), computed in `Asia/Kolkata`.
- Capacity and idempotency are protected with PostgreSQL advisory locks (`pg_advisory_xact_lock`) so simultaneous orders cannot exceed `daily_capacity` and double-taps return the original order.
- Per-user order creation is rate-limited in `place_order()` (5 distinct orders per 10 minutes).
- `cancel_order()` works for the owner only while status is `placed`.

## Placeholders to confirm with the owner

- Option prices (`custom_options`), eggless surcharge (`0`), serviceable pincodes (empty = all accepted), delivery fee (`₹60`), and daily capacity (`5`) are editable in `/admin`.
- Contact details, address, WhatsApp number, and FSSAI license number live in environment variables (`VITE_BAKERY_*`).

## Tests

- Static lint & production build: `npm run lint && npm run build`
- SQL rules, RLS, concurrency & capacity suite: `supabase test db` (uses `supabase/tests/01_orders.test.sql`)

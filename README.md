# Gombe State PDP Campaign Check-in

Mobile-first event schedules, voluntary anonymous check-in, and aggregate staff reporting for Gombe State. Event dates, check-in availability, and report buckets use Africa/Lagos.

## Local development

Use Node.js 24 LTS, npm, and Docker for the local Supabase stack.

```sh
npm ci
npx supabase start
cp .env.example .env.local
npm run dev
```

Copy the local API URL, publishable key and secret key from Supabase CLI status into `.env.local`. A legacy anon key and service-role key also work locally. Generate `CHECKIN_HMAC_KEY` with `openssl rand -hex 32`. Keep credentials in the ignored environment file. The public route shows a labeled schedule preview when configuration is absent. It cannot accept writes in that state.

## Supabase setup

1. Use a dedicated project. Apply the committed migration with `npx supabase link --project-ref <ref>` and `npx supabase db push`. The migration creates the tables, policies, database functions, audit trigger and six initial events.
2. Create the first staff user in Supabase Auth. After the user exists, run the following in the dedicated project's SQL Editor with the actual staff email.

   ```sql
   insert into public.gombe_admins(user_id)
   select id from auth.users
   where lower(email) = lower('staff@example.com')
   on conflict do nothing;
   ```

   Confirm a user matched before sharing staff access. Add any subsequent administrators the same way. To revoke access immediately, remove their `gombe_admins` row and revoke Auth sessions.
3. Add the canonical site URL to Auth URL Configuration and allow its exact `/admin/callback` redirect. Configure SMTP for reliable email delivery. Staff may use a password set through Supabase Auth or request a magic link on `/admin`. Open the magic link in the same browser so its PKCE verifier is available.
4. Disable public Auth registration in the dedicated project after provisioning. The application itself only requests sign-in links for existing users.

## Vercel deployment

Import the GitHub repository as a Next.js project. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CHECKIN_HMAC_KEY`, and `PRODUCTION_URL` to the Production environment. Use the exact HTTPS origin with no path. Mark secrets sensitive. Set `QR_RELEASED=0` for the first deployment. Use a separate Supabase project for write-enabled previews.

Verify the live public schedule, staff access, and a dedicated testing event before accepting real check-ins. Check the build log and the deployed commit. Once the permanent public domain has been verified, set `QR_RELEASED=1`, redeploy, and open `/qr`. It serves a 2,400-pixel PNG, vector SVG, and an A4 PDF with scan instructions. Decode an exported code and confirm the exact production destination before printing. Preserve the public origin or keep a working redirect from it indefinitely.

## Adding the next five locations

Sign in at `/admin`. Under **Events and queues**, open **Add an event** and enter the event name, the new location, and its WAT date. Set the initial queue status and keep **Publish and enable on event date** checked to list it publicly. Repeat for the remaining four locations. Use exactly the same spelling for repeat events at an existing location. The public site reads the schedule from the database, so additions use the existing QR code immediately.

Open an event to edit its details, change queue status, or disable public listing and check-in. Completed events can be archived. Archived events remain available in aggregate reports. These reports filter by scheduled event date and location. The hourly export includes the original check-in date and hour. Event reports use the event’s current name and location.

## Tests

```sh
npm run build
npm run test:database
npx playwright install chromium
npm test
```

The database suite runs the migration on embedded PostgreSQL and verifies seed data, row-level security, staff permissions, event audit writes, idempotent check-in, rate limiting and aggregates. The browser suite checks narrow-screen layout and unauthenticated access. To run authenticated write tests against a disposable local or staging instance, start the app with that project's settings and set `TEST_BASE_URL`, `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, and `TEST_ALLOW_WRITES=1`. The test inserts and disables a staging event. Set `TEST_QR_RELEASED=1` only for a site where QR release is already verified.

## Data handling

The server records an event-scoped HMAC of a random browser identifier and a timestamp. It uses a short-lived HMAC of the Vercel-provided IP address for network rate limiting. The app does not store raw IP addresses or request attendee identity or political data. Rate buckets expire on subsequent requests. PostgreSQL serializes duplicate writes and updates aggregate counts in the same transaction. Treat the HMAC key as persistent during the event series, since rotating it changes duplicate identifiers.

A person can submit again using another browser or after clearing browser storage. Raw QR visits are excluded from all reports. The figures reflect submitted check-ins and cannot establish physical presence or unique attendance. Queue labels are qualitative staff updates. Ordinary rate-limiter refusals are excluded from duplicate totals. Keep admin access limited to staff.

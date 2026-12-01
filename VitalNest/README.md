# VitalNest

A personal medical-report history application built with React 18, TypeScript, Vite, Tailwind CSS, React Router, Zustand, Supabase/PostgreSQL and Supabase Auth. Heroicons provide icons; jsPDF and jsPDF-AutoTable generate portable health records.

## Run locally

Requires Node.js **22.18+** and npm.

```powershell
npm install
npm run dev
```

Open the address printed by Vite. Without Supabase environment variables, the app opens in **demo mode**, populated with fictional, dynamically dated reports. Demo data and all edits live in memory only and reset on refresh. Do not use demo mode to keep real medical history.

```powershell
npm test
npm run lint
npm run build
npm run preview
```

Tests use the native Node.js test runner and native TypeScript type stripping. No test transpiler is required.

## Connect Supabase

1. Create a Supabase project.
2. Apply [the reports migration](supabase/migrations/202611300001_create_reports.sql), [the profiles migration](supabase/migrations/202611300002_create_profiles.sql), and [the structured results migration](supabase/migrations/202611300003_structured_results.sql), in order, once in the project's SQL editor. Existing installations must apply any missing migrations before using this version. Alternatively, link the Supabase CLI and run `supabase db push`.
3. Copy `.env.example` to `.env.local`, and set:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
   ```

   These are browser-visible values. **Never use a service-role or secret key.** The app intentionally has no privileged backend credentials.
4. In Supabase Authentication, enable email/password sign-in and email confirmation. The signup and password-reset forms accept four or more characters, but the project's Supabase password policy is authoritative and can require a longer password. Four-character passwords are weak and not recommended for medical records; configure a stronger policy and MFA before production use. Configure the Site URL and allow redirect URLs for your development and production origins, including `/reset-password`. For local development, these are normally `http://127.0.0.1:5173` and `http://127.0.0.1:5173/reset-password`.
5. Configure production SMTP and appropriate Auth rate limits. Restart Vite after changing environment variables.
6. Create an account and confirm your email. The connected app starts with an **empty** history; fictional data is never copied into real accounts.

### Enable Google sign-in

Email/password sign-in remains available. Google sign-in also creates an account for a new user.

1. In Google Cloud, configure the OAuth consent screen and create a **Web application** OAuth client. Include the `openid`, `email`, and `profile` scopes. Add your app origins, such as `http://127.0.0.1:5173` and your production origin, as authorized JavaScript origins.
2. Add the Supabase callback URL shown on the Google provider page (normally `https://YOUR_PROJECT.supabase.co/auth/v1/callback`) as an authorized redirect URI in Google Cloud.
3. In Supabase Authentication → Providers → Google, enable the provider and enter the Google client ID and client secret. Keep the secret in Supabase; do not put it in this app's environment files or source code.
4. In Supabase Auth URL Configuration, allow the exact app callback URLs, such as `http://127.0.0.1:5173/login` and `https://YOUR_DOMAIN/login`. Test the Google flow in the same browser and origin where it started. If the Google consent screen is in testing mode, add intended test users.
5. Test both Google and email/password sign-in. Supabase can automatically link eligible identities with the same verified email; a different Google email can create a separate account with its own reports. Review [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking) before relying on an existing account.

The migrations create private `reports` and `profiles` tables, structured JSONB result validation, an owner/date index, and SELECT/INSERT/UPDATE/DELETE row-level policies. They create **no storage bucket or image column**. Each report and profile belongs to one `auth.users` account. Only project administrators and the account owner should have access. Removing an auth user cascades to their reports and profile.

Run [the transactional RLS smoke test](supabase/tests/reports_rls.sql) in a **development** project's SQL editor after all migrations to verify owner access and cross-account read/write/delete isolation. It rolls back all fixtures. A live Supabase project is required; these integration checks are not part of `npm test`.

Personal information is optional: date of birth (age is calculated on display), free-text gender, and current height in centimetres and weight in kilograms. These measurements do not maintain a history or affect reference ranges. The profile is stored in the account's private database row, not in Auth metadata; the account name remains in Auth. Demo profile changes are in memory only.

## Report workflow and limitations

1. Upload a JPG, PNG, WebP or PDF, or use the camera on supported mobile browsers. Files are limited to 15 MB, images to 25 megapixels and PDFs to 20 pages. Camera behavior depends on the device; HTTPS is required in production. HEIC and password-protected PDFs are not supported.
2. PDF.js reads embedded text locally, with Tesseract.js English OCR for image files and PDF pages without recognizable numeric result rows. On pages mixing selectable text and images, some results can be missed if text results were detected; always compare with the original. Tesseract's engine and language assets are downloaded from public CDNs. Report files are never included in these requests. A network connection is needed to load OCR assets on first use; browser settings, CSP or CDN outages can prevent extraction.
3. The parser supports numeric test names beyond a fixed list and common table layouts containing a test name, result, unit, optional method, and reference range after the unit. Numeric rows without a unit may be suggested when a results-table header is recognized; a unit must be entered before saving. It attempts to extract explicitly labeled, unambiguous collection or report dates, common report titles, laboratory names, specimen names, numeric test methods, and simple qualitative findings into the review form and notes. Qualitative extraction only recognizes certain clearly separated terms and can miss or misread rows. Dates such as `01/02/2026` are left blank because their order is ambiguous. Recognized titles suggest a category; otherwise imports default to Other. It does **not** infer ranges based on age/sex and cannot reliably read every layout, unit, handwritten result, inequality such as `<5`, or complex table. OCR may omit decimal points and misread exponents. Some suspicious units are prefilled with a possible correction; others are left blank. For recognizable image tables, a second local OCR pass may suggest a different reference range, flagged in the form. These are suggestions, not guaranteed corrections.
4. Review every field against the original, including decimals, units and reference ranges. The temporary original preview helps with comparison; PDFs open in a separate tab. Add missing numeric or qualitative results manually and explicitly confirm review before saving. Only numeric results can be graphed or compared against numeric reference limits; qualitative results are not interpreted. Specimen is recorded per report and method per result. Automatically detected notes should also be checked and corrected. Extraction is assistance, not automated clinical interpretation.
5. Only the reviewed structured fields are sent to Supabase. Temporary files, previews and extracted text are not persisted by the app. The original remains on your device; a photo taken using the device's camera may also be saved by the device itself.
6. Charts use test name **and case-sensitive unit** to group observations. Different units are never merged or converted. On the trends page you can temporarily compare explicitly selected names with the same unit; confirm they represent the same test and specimen, since a shared unit does not establish equivalence. The original names and values are unchanged and comparisons reset when the page is reloaded. Points use actual test dates; "latest" means newest test date, then creation timestamp. Reference flags use saved bounds inclusively, with missing ranges labeled as unknown. Report-level flags summarize numeric results and mark reports containing uninterpreted qualitative results as unknown unless a numeric result is out of range; they are not diagnoses.
7. Filter reports by test name, inclusive test-date range, category, status, or search text. Open a report to edit its saved details and results. Editing requires review against your original; the app does not retain the original file.
8. Export an individual report, filtered reports, or all records as a PDF. Settings also provides a versioned JSON export of reports and structured results, not the personal profile or original files. The app does not import JSON, so it is not a full backup or restore mechanism. Exports are generated locally and contain sensitive data; store them securely. The standard PDF font primarily supports Latin text; validate rendered exports before sharing non-Latin names or notes.

## Backup and restore verification

Backups and retention are managed by the Supabase project owner, not this application. Confirm the plan's backup/PITR availability and retention, encryption, access controls, and recovery procedure with your provider. JSON export does not include Auth users, profiles, configuration, or original files and cannot restore this app.

Before handling real data, practice recovery in an **isolated development project** using synthetic accounts and reports only. Follow the provider's current instructions to restore a development backup into an isolated destination; never overwrite production to test. Record the backup timestamp, recovery time and retention expectations. Verify migrations, synthetic users, reports (including qualitative results and methods), profiles, sign-in, and two-user isolation with the RLS smoke test. Verify Auth/provider configuration and secrets separately as appropriate; do not assume they are included in database backups. Document results and repeat periodically. This procedure has not yet been exercised against a live Supabase backup.

## Architecture

```text
src/
  domain/             Models, repository interfaces, validation, OCR parser, trend calculations
  application/        Report use cases and Zustand orchestration
  infrastructure/     Supabase adapters, isolated in-memory demo repository, OCR and PDF adapters
  presentation/       Routed React pages and reusable UI components
  composition.ts      Wires concrete adapters into application interfaces
```

The domain has no framework/database dependency; application modules do not import concrete infrastructure adapters. `ReportService` validates and whitelists the persistence payload; repositories implement the domain interface and are injected at the composition root. Zustand coordinates account/demo mode and guards against stale data after account switches. Supabase RLS, not UI filters, enforces account boundaries. Authentication tokens use Supabase's browser session persistence; medical history is not stored in localStorage. There is no analytics or remote AI extraction service.

## Deploy to Vercel

1. Push this project to your own Git repository and import it into Vercel.
2. Use the Vite preset, build command `npm run build`, and output directory `dist`.
3. Add both `VITE_SUPABASE_*` variables in the Vercel project settings before building.
4. Apply all migrations to the production Supabase project and configure Auth Site URL/redirect URLs for the Vercel/custom domain, including `/login` and `/reset-password`. Configure the Google provider separately if using Google sign-in.
5. Deploy. [vercel.json](vercel.json) provides client-side route rewrites and basic browser headers. Rebuild whenever public environment variables change.
6. Confirm signup, email confirmation, email/password and Google sign-in (if enabled), reset-password, upload/review/save, delete, export, refresh persistence and two-user isolation against the production configuration before onboarding users.

## Before handling real health data

This is a working starter application, **not a certification of medical, privacy or regulatory compliance**. Assess the laws applicable to your users, hosting region, consent, data-retention and backup policies, access auditing, incident response, and required provider agreements (including any BAA). Review Supabase project roles and database permissions. Enable MFA/appropriate password protections, configure SMTP, and perform security and accessibility reviews before production use. Avoid health data in logs, issue trackers, crash-reporting tools, or public screenshots. Do not enable service-worker or CDN caching of authenticated API responses.

Use only your own device/account for private records and sign out on shared devices. Project administrators must handle account deletion and explain backup retention. This application does not diagnose, recommend treatment, replace a clinician, or provide emergency care.

# ETEF Module 09 — Production QA, Security, Performance & Handover

Built directly on **Module 08 — Production Hardening + Partners/Sponsors**.

## Included

### 1. API security baseline
- Request IDs (`X-Request-ID`) for support/debugging.
- Lightweight in-memory request and mutation rate limiting; no Redis or worker required.
- Dedicated login rate limiting by IP + email.
- State-changing `Origin` validation when an Origin header is supplied.
- Trusted-proxy option via `TRUST_PROXY`.
- Safer upload static serving with dotfiles denied.
- Request-size errors return HTTP 413 instead of a generic 500.
- Production error responses include request ID but never expose stack traces.

### 2. Session maintenance
- Expired admin sessions are removed at startup and periodically every six hours.
- Existing secure HttpOnly/SameSite session and CSRF design remains intact.

### 3. Audit trail
Migration `server/database/migration_0009_production_hardening.sql` adds `audit_logs`.
Authenticated state-changing admin requests are recorded with admin ID, action/path, entity ID when available, status code, request ID, IP and user-agent. Passwords and request bodies are never stored.

### 4. Database performance
Adds indexes for public FAQ, vacancy, gallery, membership, gallery-item, partner/session and audit queries.

### 5. CMS completeness
Added `DELETE /api/v1/admin/vacancies/:id` so vacancies can be fully managed (create, edit, delete) from the CMS API.

## Migration order
Run Module 09 after Modules 01–08:
1. `migration_0001...` through `migration_0008...`
2. `migration_0009_production_hardening.sql`

If using the existing migration runner, place the file in the migration directory used by your deployment and run the normal migration command.

## Production environment
At minimum:
- `NODE_ENV=production`
- `DATABASE_URL=<Supabase Session Pooler connection string>`
- `CLIENT_ORIGIN=https://your-public-client-domain`
- `PORT=<host-assigned Node port>`
- `UPLOAD_DIR=uploads`
- `MAX_UPLOAD_BYTES=5242880`
- `DB_POOL_MAX=5`
- `TRUST_PROXY=true` only when the host's reverse proxy is trusted.

Never commit `.env` or admin credentials.

## Shared-host deployment checklist
- [ ] Node.js 18+ is available; Node 20/22 preferred.
- [ ] PostgreSQL/Supabase outbound connection works from the host.
- [ ] API runs behind HTTPS.
- [ ] `CLIENT_ORIGIN` exactly matches the public frontend origin.
- [ ] `uploads/`, `uploads/.tmp/`, `uploads/gallery/`, and `uploads/partners/` are writable by the Node process.
- [ ] Frontend production build completes locally/CI before upload.
- [ ] Only the frontend `dist/` is exposed as the static website.
- [ ] API is exposed through its own Node app/subdomain or the host's supported reverse proxy.
- [ ] No `.env`, database dumps, source maps (if not wanted), or admin scripts are publicly served.
- [ ] HTTPS is enabled before admin login is used.
- [ ] Supabase database backups are enabled.
- [ ] Upload directory backups are included in the operational backup plan.

## QA matrix

### Public pages
- Home
- About / Vision / Mission
- Membership registration
- Partners & Sponsors
- Gallery
- Vacancies
- FAQ
- Contact/social links

### Admin
- Login / logout / session expiry
- FAQ create/edit/delete/publish
- Vacancy create/edit/delete/open/closed
- Gallery album create/edit/publish
- Gallery photo upload/delete
- Partner/Sponsor create/edit/delete/publish/logo upload
- Membership application list/filter/status update
- Site settings
- About/Vision/Mission editing

### Bilingual QA
For every editable content item:
- English is complete.
- Amharic is optional and falls back to English where intentionally absent.
- Navigation labels switch consistently.
- Long Amharic text does not overflow cards, tables, forms or mobile layouts.
- Dates/numbers remain readable in both languages.

### Upload security QA
Attempt and confirm rejection of:
- SVG
- executable/script files
- renamed non-image files
- oversized images
- more than the allowed number of gallery files
- malformed multipart requests

Confirm accepted JPEG/PNG/WebP files are renamed to randomized server filenames and are not executable.

### API QA
Expected examples:
- `GET /api/v1/health` → 200 when DB is reachable.
- Unknown API route → 404 with request ID.
- Oversized JSON → 413.
- Unauthenticated admin API → 401.
- Missing/invalid CSRF → 403.
- Excessive requests → 429.
- Invalid partner URL → 400.
- Invalid upload → 400.

## Performance targets
Keep the production architecture intentionally lightweight:
- PostgreSQL pool max 5 by default.
- No Redis, queue, worker or server-side image processing.
- Public content queries use indexes and bounded payloads.
- Membership admin list is capped at 100 in the current CMS; pagination can be added if the application volume grows.
- Images are cached aggressively after upload because filenames are immutable.

## Backup and restore
Database:
- Use Supabase's managed backup/PITR facilities where available.
- Before major schema changes, export a database backup.

Uploads:
- Back up the `server/uploads/` directory separately from the database.
- A database backup alone does not contain uploaded gallery/partner logo files.

Restore test:
1. Restore database to a non-production project.
2. Restore the matching uploads directory.
3. Set the test API `DATABASE_URL` and `UPLOAD_DIR`.
4. Run health check.
5. Verify gallery, partner logos and admin CMS.

## Handover acceptance
The system is ready for final client acceptance only after:
- Production migration succeeds.
- Admin account is created securely.
- Public pages work in English and Amharic.
- Partners/Sponsors can be maintained by admin.
- Upload security tests pass.
- Database and uploads backup procedures are documented and tested.
- HTTPS and correct CORS/origin settings are confirmed.
- Final mobile checks pass on a real Android/iPhone browser.

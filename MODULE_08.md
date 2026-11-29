# ETEF Module 08 — Production Hardening, Testing Foundation & Partners/Sponsors

Continues Module 07. Adds the requested **Our Partners** area and a server-side CMS manager for organizations that work with or sponsor ETEF.

## Partners/Sponsors
- English + Amharic organization name
- English + Amharic description
- Category: Partner, Sponsor, or Partner & Sponsor
- Optional website URL
- Optional JPEG/PNG/WebP logo (2 MB max)
- Publish/unpublish
- Display order
- Admin add/edit/delete
- Public `/partners` page
- Home-page partners preview
- Uploaded logos stored under `server/uploads/partners`

## Database
Run `server/database/migration_0008_partners.sql` once in Supabase SQL Editor.

## API
- `GET /api/v1/partners`
- `GET /api/v1/admin/partners`
- `POST /api/v1/admin/partners` multipart field `logo`
- `PATCH /api/v1/admin/partners/:id` multipart field `logo` optional
- `DELETE /api/v1/admin/partners/:id`

Admin mutations require authenticated session + CSRF.

## Production hardening included
- Partner IDs validated as UUIDs
- Website URL validation
- File signature validation after upload
- Upload size/type limits
- Randomized logo filenames
- Safe path cleanup
- Existing session/CSRF protection retained
- Existing body and upload limits retained
- Public partner content returns only published records
- No server-side image processing added, keeping shared-host resource use low

## Local run
```powershell
cd server
npm install
npm run dev
```
Second terminal:
```powershell
cd client
npm install
npm run dev
```

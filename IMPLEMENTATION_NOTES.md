# ETEF Homepage & CMS update

## Included
- Removed the homepage trade-corridor/port-clearance tracker from both language templates and its homepage event handlers. Other general transport-corridor references within existing services are intentionally unchanged.
- Updated the sector-coverage heading.
- Added responsive Services, Partners (slow, pausable logo marquee), and FAQ homepage sections; gentle hover and reduced-motion-friendly CSS.
- Added an authenticated homepage content editor at `/admin` with login, drafts and publishing using the existing server-side session and CSRF protection.
- Added PostgreSQL migration `migration_0012_homepage_cms.sql` and `/api/v1/homepage` public endpoint, plus admin edit/publish endpoints.
- The existing hero imagery rotation and site fonts/classes remain unchanged.

## Deployment
1. In the server folder, configure your existing `.env` variables (see `src/config/env.js`). **Do not upload local secrets from the original zip**.
2. Run `npm ci`, `npm run migrate`, `npm run create-admin` (if a server admin user has not yet been created), and `npm start`.
3. In the client folder, run `npm ci`, `npm run build`. Deploy the newly built `dist/`; the old prebuilt `dist/` was removed from this source package to prevent accidental deployment of stale code.
4. Set frontend `VITE_API_BASE_URL` before building, to the full API root (`https://api.example.com/api/v1`) when frontend/backend hosts differ. When served behind the same host with `/api/v1` reverse proxy it may be omitted.
5. Add the frontend origin to the backend `ALLOWED_ORIGINS` configuration and deploy over HTTPS so secure cross-origin cookies work.

## Important limitations / validation
- The new editor handles hero text, coverage heading, services, partner carousel, and homepage FAQs. Other existing hardcoded homepage sections and the pre-existing localStorage-based admin features have **not** been fully migrated to authenticated database publishing; they will need further integration before every homepage element is manageable.
- Images in the added editor are referenced by existing `/images` or `/uploads` paths; it does not yet include an image upload picker.
- The existing unlinked corridor modal data in `src/modals.ts` is legacy frontend code, not a server endpoint; it is no longer invoked from the homepage.
- External reference site blocked automated fetch (403). The behavior is an original implementation inspired by the requested pattern, not an exact copied template.
- Database-backed integration and cross-browser validation were not possible here without the deployed PostgreSQL database and application credentials. The existing dependency installation also timed out in this environment, so the frontend production build could not be confirmed.

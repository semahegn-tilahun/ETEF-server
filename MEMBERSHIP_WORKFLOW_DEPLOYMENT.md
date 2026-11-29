# ETEF Membership Workflow Deployment Notes

## What this update adds

- Member-account registration and sign-in remain in place.
- Signed-in members can submit the membership application with a hand-drawn signature and an organisation seal image.
- Signature and seal files are stored under `private_uploads/membership`; they are not exposed through the public `/uploads` static route.
- Members can open their own application document from the member portal.
- Administrators can inspect and download an application's A4 print view from the admin applications list.
- Changing an application to `APPROVED` sends the applicant a time-limited secure link to the approved membership document. Other status changes do not send an approval email.

## Backend deployment

1. Keep your existing production environment variables outside the source archive. Do not upload `.env.example` as `.env`.
2. Configure `DATABASE_URL`, `CLIENT_ORIGINS`, and either `RESEND_API_KEY` or the SMTP variables in cPanel. `CLIENT_ORIGINS` must contain the exact deployed frontend origin (scheme + hostname), with no path.
3. For a brand-new database, apply `database/schema.sql` once as the baseline. Do not reapply it to an existing database that already contains the ETEF tables. Then install dependencies and run the numbered migrations from the server application root:

   ```bash
   npm install --omit=dev
   npm run migrate
   ```

4. Set `PUBLIC_API_ORIGIN` to the public API origin only (scheme + hostname, no `/api/v1` path), for example `https://api.your-domain.example`. This is used to build the one-time/expiring document URL in approval emails.
5. Ensure the server application user can write to `private_uploads/membership` and `uploads/`. Keep `private_uploads` out of public static hosting and backups that are accessible to ordinary web users.
6. Restart the Node.js application and verify `/api/v1/health`.

## Frontend deployment

Set the Vercel environment variable `VITE_API_BASE_URL` to the backend API base, for example `https://api.your-domain.example/api/v1`, then rebuild/redeploy the frontend. If the API shares the frontend domain, leave the variable unset and use `/api/v1`.

## Email behavior

The approval status change is saved even if the email provider is unavailable. The admin UI reports whether the notification email was sent. The email contains a time-limited link to the approved A4 application document; it does not attach a PDF file.

## A4 application copy

The document endpoint returns a print-optimized A4 HTML page containing the submitted details, signature, and seal. The applicant or administrator chooses **Print → Save as PDF** in the browser. This is a print-ready HTML document rather than a server-generated PDF attachment. For a single-page output, use A4 portrait, default scale, and disable browser headers/footers. The browser print engine can still paginate unusually long content or enlarged print settings.

## Security reminders

- Rotate any database or email credentials that may have been exposed in earlier source archives.
- Keep `.env`, `private_uploads/`, session tokens, and member document URLs private.
- Verify the production frontend origin in `CLIENT_ORIGINS` and `VITE_API_BASE_URL` before testing cross-origin requests.

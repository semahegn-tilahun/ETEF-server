# ETEF API — cPanel deployment

## cPanel Node.js Application

- Application root: `etef.admin` (or the directory selected in cPanel)
- Application URL: the API subdomain assigned to this application
- Application startup file: `src/server.js`
- Application mode: `Production`
- Node.js: 18+; Node 20 or 22 is recommended when available

## Environment variables

Configure these in cPanel's Node.js application environment-variable section:

```env
NODE_ENV=production
PORT=5000
DATABASE_URL=YOUR_SUPABASE_SESSION_POOLER_CONNECTION_STRING
CLIENT_ORIGINS=https://etef.vercel.app,https://etef.admin.azaelprinting.com,https://YOUR_CUSTOM_FRONTEND_DOMAIN
DB_POOL_MAX=5
UPLOAD_DIR=uploads
MAX_UPLOAD_BYTES=5242880
TRUST_PROXY=true
```

Do not upload `.env` or commit database credentials.

## Terminal commands

```bash
cd ~/etef.admin
npm install --omit=dev
mkdir -p uploads/cms uploads/gallery uploads/partners uploads/hero uploads/.tmp
npm run migrate
npm run create-admin
```

Then restart the application from cPanel → Setup Node.js App.

## Health checks

```text
https://YOUR_API_HOST/
https://YOUR_API_HOST/api/v1/health
```

The health endpoint should return `success: true` and `database: connected`.

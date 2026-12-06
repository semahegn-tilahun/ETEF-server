# Database migrations

From the `server` directory, configure your `.env` with the working PostgreSQL/Supabase connection string, then run:

```bash
npm install
npm run migrate
```

The migration runner automatically:

- creates the `_migrations` tracking table;
- discovers `migration_*.sql` files in `server/database`;
- executes them in numeric filename order;
- records each successfully applied file;
- skips migrations already applied;
- rolls back the current migration if an error occurs.

Current add-on migrations include:
- `migration_0015_admin_cms_and_contact_inquiries.sql`: shared JSONB CMS persistence and the relational public-contact inbox.
- `migration_0016_membership_revision_notes.sql`: member-portal tables/columns, private document fields, and administrator revision feedback.
- `migration_0017_membership_file_fields.sql`: idempotent safety migration ensuring private signature/seal paths and document-token storage exist on databases where earlier migration files were already tracked.
- `migration_0018_membership_directory_status.sql`: adds persistent Active/Suspended status for approved member-directory entries without deleting applications.

These migrations are additive and use `IF NOT EXISTS`; keep a database backup before deploying them. The numbered migration runner applies them automatically.

Do not manually execute migration files in the Supabase SQL Editor when using this runner. Keep database backups before production migrations.

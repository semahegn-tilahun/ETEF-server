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

Do not manually execute migration files in the Supabase SQL Editor when using this runner. Keep database backups before production migrations.

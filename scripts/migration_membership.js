import { query } from "../src/config/db.js";

async function run() {
  console.log("Running migration for membership and member_users...");
  await query(`
    CREATE TABLE IF NOT EXISTS member_users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      full_name VARCHAR(150) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      phone VARCHAR(50),
      organization_name VARCHAR(255),
      password_hash TEXT NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS member_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      member_user_id UUID NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE membership_applications ADD COLUMN IF NOT EXISTS form_data JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE membership_applications ADD COLUMN IF NOT EXISTS user_id UUID;
  `);
  console.log("Migration executed successfully!");
  process.exit(0);
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});


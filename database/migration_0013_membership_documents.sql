-- PostgreSQL-safe private membership application document support.
-- This migration is intentionally additive and idempotent.
ALTER TABLE membership_applications
  ADD COLUMN IF NOT EXISTS signature_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS seal_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS user_id UUID,
  ADD COLUMN IF NOT EXISTS review_note TEXT;

CREATE TABLE IF NOT EXISTS membership_document_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES membership_applications(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_membership_document_tokens_expiry
  ON membership_document_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_membership_applications_user_date
  ON membership_applications(user_id, submitted_at DESC);

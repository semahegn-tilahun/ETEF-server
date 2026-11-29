-- Short-lived, unguessable links for the approved membership document emailed to the applicant.
CREATE TABLE IF NOT EXISTS membership_document_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES membership_applications(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_membership_document_tokens_expiry
  ON membership_document_tokens(expires_at);

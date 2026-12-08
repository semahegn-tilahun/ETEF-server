-- Migration 0020: Member portal forgot/reset password tokens
CREATE TABLE IF NOT EXISTS member_password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_user_id UUID NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_user
  ON member_password_reset_tokens(member_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_expiry
  ON member_password_reset_tokens(expires_at);

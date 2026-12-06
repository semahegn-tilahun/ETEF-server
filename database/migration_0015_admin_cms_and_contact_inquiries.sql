-- Durable CMS collections and public contact inbox.
-- Existing relational CMS tables remain intact; this table persists the remaining
-- bilingual/page-builder collections already used by the current admin UI.
CREATE TABLE IF NOT EXISTS admin_content_store (
  collection_key VARCHAR(80) PRIMARY KEY,
  content JSONB NOT NULL,
  updated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(180) NOT NULL,
  email VARCHAR(320) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  subject VARCHAR(255) NOT NULL DEFAULT 'Website Contact Form',
  message TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'READ', 'REPLIED')),
  admin_note TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_inquiries_status_date
  ON contact_inquiries(status, submitted_at DESC);

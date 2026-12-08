CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'ADMIN',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS membership_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name VARCHAR(255) NOT NULL,
  organization_type VARCHAR(100),
  transport_sector VARCHAR(100),
  region VARCHAR(120),
  city VARCHAR(120),
  sub_city VARCHAR(120),
  woreda VARCHAR(120),
  office_address TEXT,
  phone VARCHAR(50),
  email VARCHAR(255),
  member_count INTEGER,
  vehicle_count INTEGER,
  general_manager_name VARCHAR(180),
  general_manager_phone VARCHAR(50),
  general_manager_email VARCHAR(255),
  federation_representative_name VARCHAR(180),
  federation_representative_phone VARCHAR(50),
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  user_id UUID,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  review_note TEXT,
  directory_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  signature_path VARCHAR(255),
  seal_path VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_en TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  question_am TEXT,
  answer_am TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gallery_albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en VARCHAR(255) NOT NULL,
  title_am VARCHAR(255),
  description_en TEXT,
  description_am TEXT,
  cover_image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  event_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id UUID NOT NULL REFERENCES gallery_albums(id) ON DELETE CASCADE,
  title_en VARCHAR(255),
  title_am VARCHAR(255),
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_vacancies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en VARCHAR(255) NOT NULL,
  title_am VARCHAR(255),
  description_en TEXT,
  description_am TEXT,
  requirements_en TEXT,
  requirements_am TEXT,
  location VARCHAR(255),
  employment_type VARCHAR(100),
  closing_date DATE,
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_membership_status ON membership_applications(status);
CREATE INDEX IF NOT EXISTS idx_membership_submitted_at ON membership_applications(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_faq_published_order ON faqs(is_published, sort_order);
CREATE INDEX IF NOT EXISTS idx_gallery_published_date ON gallery_albums(is_published, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_gallery_items_album ON gallery_items(album_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_vacancies_status_date ON job_vacancies(status, closing_date);

INSERT INTO site_settings (setting_key, setting_value)
VALUES
  ('organization_email', ''),
  ('facebook_url', ''),
  ('telegram_url', ''),
  ('linkedin_url', ''),
  ('youtube_url', '')
ON CONFLICT (setting_key) DO NOTHING;


CREATE TABLE IF NOT EXISTS admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  csrf_token CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_hash ON admin_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);

-- Module 07: bilingual editable public content
CREATE TABLE IF NOT EXISTS site_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_key VARCHAR(100) NOT NULL UNIQUE,
  title_en TEXT,
  title_am TEXT,
  body_en TEXT,
  body_am TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_site_content_published_key ON site_content(is_published, content_key);
INSERT INTO site_content (content_key,title_en,title_am,body_en,body_am) VALUES
('about','About ETEF','ስለ ETEF','The Ethiopian Transport Employers Federation is a premier apex organization established in accordance with international conventions and local laws, dedicated to safeguarding the rights and benefits of its members within the transportation sector.','የኢትዮጵያ ትራንስፖርት አሰሪዎች ፌዴሬሽን በዓለም አቀፍ ስምምነቶችና በአገር ውስጥ ሕጎች መሠረት የተቋቋመ ከፍተኛ የዘርፉ ድርጅት ሲሆን በትራንስፖርት ዘርፍ የአባላቱን መብትና ጥቅም ለመጠበቅ ይሰራል.')
ON CONFLICT (content_key) DO NOTHING;
INSERT INTO site_content (content_key,title_en,title_am,body_en,body_am) VALUES
('vision','Vision','ራዕይ','Seeing strong and representing voice in Ethiopian transport industry.','በኢትዮጵያ የትራንስፖርት ኢንዱስትሪ ጠንካራ እና ተወካይ ድምፅ ማየት።')
ON CONFLICT (content_key) DO NOTHING;
INSERT INTO site_content (content_key,title_en,title_am,body_en,body_am) VALUES
('mission','Mission','ተልዕኮ','ETEF will work to safeguard the Economical, legal, social and other rights and benefits of its members and supporting the performance of its members by delivering different trainings, education and legal support using current technologies and working with its local, international and social partners towards Industrial peace.','ETEF የአባላቱን ኢኮኖሚያዊ፣ ሕጋዊ፣ ማህበራዊና ሌሎች መብቶችና ጥቅሞች ለመጠበቅ እና በሥልጠና፣ ትምህርት፣ የሕግ ድጋፍ፣ ዘመናዊ ቴክኖሎጂና ከአገር ውስጥ፣ ከዓለም አቀፍ እና ከማህበራዊ አጋሮች ጋር በመስራት የኢንዱስትሪ ሰላምን ለማስፈን ይሰራል.')
ON CONFLICT (content_key) DO NOTHING;


-- Admin profile, secure reset, shared CMS content, and member portal structures.
ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

CREATE TABLE IF NOT EXISTS admin_password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_password_reset_tokens_user ON admin_password_reset_tokens(admin_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_password_reset_tokens_expiry ON admin_password_reset_tokens(expires_at);

CREATE TABLE IF NOT EXISTS member_password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_user_id UUID NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_user ON member_password_reset_tokens(member_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_expiry ON member_password_reset_tokens(expires_at);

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
CREATE INDEX IF NOT EXISTS idx_contact_inquiries_status_date ON contact_inquiries(status, submitted_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_member_sessions_token_hash ON member_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_membership_applications_user_date ON membership_applications(user_id, submitted_at DESC);


CREATE TABLE IF NOT EXISTS membership_document_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES membership_applications(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_membership_document_tokens_expiry ON membership_document_tokens(expires_at);

ALTER TABLE membership_applications
  ADD COLUMN IF NOT EXISTS trade_license_path TEXT,
  ADD COLUMN IF NOT EXISTS payment_channel VARCHAR(120),
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(160),
  ADD COLUMN IF NOT EXISTS payment_amount VARCHAR(64),
  ADD COLUMN IF NOT EXISTS payment_proof_path TEXT,
  ADD COLUMN IF NOT EXISTS payment_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(40) NOT NULL UNIQUE,
  name_en VARCHAR(160) NOT NULL,
  name_am VARCHAR(160),
  account_name VARCHAR(200) NOT NULL,
  account_number VARCHAR(120) NOT NULL,
  instructions_en TEXT,
  instructions_am TEXT,
  fee_amount_etb NUMERIC(12, 2) NOT NULL DEFAULT 2500.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audience VARCHAR(16) NOT NULL CHECK (audience IN ('ADMIN', 'MEMBER')),
  member_user_id UUID REFERENCES member_users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES membership_applications(id) ON DELETE CASCADE,
  category VARCHAR(48) NOT NULL DEFAULT 'Memberships',
  status_code VARCHAR(32),
  title_en VARCHAR(255) NOT NULL,
  title_am VARCHAR(255),
  message_en TEXT NOT NULL,
  message_am TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_portal_notifications_member ON portal_notifications(audience, member_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_portal_notifications_admin ON portal_notifications(audience, created_at DESC);

-- Migration 0019: Membership payment channels, payment proof attachments, trade license file, and portal notifications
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

INSERT INTO payment_methods (code, name_en, name_am, account_name, account_number, instructions_en, instructions_am, fee_amount_etb, is_active, sort_order)
VALUES
  (
    'CBE',
    'Commercial Bank of Ethiopia (CBE)',
    'የኢትዮጵያ ንግድ ባንክ (CBE)',
    'Ethiopian Transport Employers Federation',
    '1000234567891',
    'Transfer the membership registration fee via CBE Branch, CBE Birr, or Mobile Banking and attach a clear photo or screenshot of your deposit slip/receipt.',
    'የአባልነት መመዝገቢያ ክፍያውን በኢትዮጵያ ንግድ ባንክ (CBE) ወይም በCBE Birr ያስተላልፉና የክፍያ ደረሰኝ ፎቶ/ስክሪንሾት ያያይዙ።',
    2500.00,
    TRUE,
    1
  ),
  (
    'TELEBIRR',
    'Telebirr Merchant Pay',
    'ቴሌብር (Telebirr)',
    'ETEF Secretariat Finance Desk',
    '+251 980 724 573',
    'Send the registration fee using Telebirr Transfer / Merchant Payment and upload the confirmation receipt screenshot.',
    'የመመዝገቢያ ክፍያውን በቴሌብር (Telebirr) ይክፈሉና የማረጋገጫ ደረሰኙን ምስል ይጫኑ።',
    2500.00,
    TRUE,
    2
  ),
  (
    'AWASH',
    'Awash Bank',
    'አዋሽ ባንክ (Awash Bank)',
    'Ethiopian Transport Employers Federation',
    '01320089451200',
    'Deposit or transfer to ETEF Awash Bank account and attach the bank transaction slip or mobile receipt image.',
    'ወደ ኢትራአፌ አዋሽ ባንክ ሂሳብ ቁጥር ገቢ ያድርጉና የባንክ ደረሰኙን ፎቶ ያያይዙ።',
    2500.00,
    TRUE,
    3
  )
ON CONFLICT (code) DO NOTHING;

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

CREATE INDEX IF NOT EXISTS idx_portal_notifications_member
  ON portal_notifications(audience, member_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_portal_notifications_admin
  ON portal_notifications(audience, created_at DESC);

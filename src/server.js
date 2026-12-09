import express from "express";
import cors from "cors";
import helmet from "helmet";
import env from "./config/env.js";
import healthRouter from "./routes/health.js";
import authRouter from "./routes/auth.js";
import passwordResetRouter from "./routes/passwordReset.js";
import cmsRouter from "./routes/cms.js";
import adminContentRouter from "./routes/adminContent.js";
import { ensureUploadDirectories } from "./controllers/galleryController.js";
import { ensurePartnerUploadDirectory } from "./controllers/partnerController.js";
import galleryRouter from "./routes/gallery.js";
import partnersRouter from "./routes/partners.js";
import heroRouter from "./routes/hero.js";
import memberAuthRouter from "./routes/memberAuth.js";
import membershipDocumentsRouter from "./routes/membershipDocuments.js";
import { ensureHeroUploadDirectory } from "./controllers/heroController.js";
import { ensureCmsUploadDirectory } from "./controllers/adminContentController.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import { requestId, requestRateLimit, sameOriginForStateChanges } from "./middleware/security.js";
import { query } from "./config/db.js";

const app = express();

async function cleanupExpiredSessions() {
  try { await query("DELETE FROM admin_sessions WHERE expires_at <= NOW()"); }
  catch (error) { console.error("Session cleanup failed:", error.message); }
}

async function ensureAdminSchemaExtensions() {
  try {
    await query(`
      ALTER TABLE admin_users
        ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
        ADD COLUMN IF NOT EXISTS avatar_url TEXT;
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
        ('CBE', 'Commercial Bank of Ethiopia (CBE)', 'የኢትዮጵያ ንግድ ባንክ (CBE)', 'Ethiopian Transport Employers Federation', '1000234567891', 'Transfer the membership registration fee via CBE Branch, CBE Birr, or Mobile Banking and attach a clear photo or screenshot of your deposit slip/receipt.', 'የአባልነት መመዝገቢያ ክፍያውን በኢትዮጵያ ንግድ ባንክ (CBE) ወይም በCBE Birr ያስተላልፉና የክፍያ ደረሰኝ ፎቶ/ስክሪንሾት ያያይዙ።', 2500.00, TRUE, 1),
        ('TELEBIRR', 'Telebirr Merchant Pay', 'ቴሌብር (Telebirr)', 'ETEF Secretariat Finance Desk', '+251 980 724 573', 'Send the registration fee using Telebirr Transfer / Merchant Payment and upload the confirmation receipt screenshot.', 'የመመዝገቢያ ክፍያውን በቴሌብር (Telebirr) ይክፈሉና የማረጋገጫ ደረሰኙን ምስል ይጫኑ።', 2500.00, TRUE, 2),
        ('AWASH', 'Awash Bank', 'አዋሽ ባንክ (Awash Bank)', 'Ethiopian Transport Employers Federation', '01320089451200', 'Deposit or transfer to ETEF Awash Bank account and attach the bank transaction slip or mobile receipt image.', 'ወደ ኢትራአፌ አዋሽ ባንክ ሂሳብ ቁጥር ገቢ ያድርጉና የባንክ ደረሰኙን ፎቶ ያያይዙ።', 2500.00, TRUE, 3)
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
      CREATE INDEX IF NOT EXISTS idx_portal_notifications_member ON portal_notifications(audience, member_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_portal_notifications_admin ON portal_notifications(audience, created_at DESC);
      CREATE TABLE IF NOT EXISTS member_password_reset_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        member_user_id UUID NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
        token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_user ON member_password_reset_tokens(member_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_member_password_reset_tokens_expiry ON member_password_reset_tokens(expires_at);
    `);
  } catch (error) {
    console.error("Admin schema check warning:", error.message);
  }
}

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(requestId);
app.use(helmet({ crossOriginResourcePolicy: false }));
const corsOptions = {
  origin(origin, callback) {
    if (env.isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    // Keep rejected origins as a normal CORS denial rather than throwing an
    // application error that pollutes the server log with a stack trace.
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-ID", "Authorization", "X-Member-Token"],
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(requestRateLimit);
app.use(sameOriginForStateChanges);
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use("/uploads", express.static(env.uploadDir, {
  fallthrough: false,
  index: false,
  dotfiles: "deny",
  setHeaders(res) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
  },
}));

app.get("/", (req, res) => {
  res.json({
    name: "Ethiopian Transport Employers Federation API",
    status: "running",
    version: "1.0.0",
  });
});

app.use("/api/v1/health", healthRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/auth", passwordResetRouter);
app.use("/api/v1", cmsRouter);
app.use("/api/v1", adminContentRouter);
app.use("/api/v1", galleryRouter);
app.use("/api/v1", partnersRouter);
app.use("/api/v1", heroRouter);
app.use("/api/v1/members", memberAuthRouter);
app.use("/api/v1", membershipDocumentsRouter);
app.use(notFoundHandler);
app.use(errorHandler);

Promise.all([ensureUploadDirectories(), ensurePartnerUploadDirectory(), ensureHeroUploadDirectory(), ensureCmsUploadDirectory(), ensureAdminSchemaExtensions(), cleanupExpiredSessions()]).then(() => {
  setInterval(cleanupExpiredSessions, 6 * 60 * 60 * 1000).unref();
  app.listen(env.port, () => {
    console.log(`ETEF API running on port ${env.port}`);
  });
}).catch((error) => {
  console.error("Unable to initialize upload directories:", error);
  process.exit(1);
});

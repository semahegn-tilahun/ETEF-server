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
    `);
  } catch (error) {
    console.error("Admin schema check warning:", error.message);
  }
}

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(requestId);
app.use(requestRateLimit);
app.use(sameOriginForStateChanges);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
  origin(origin, callback) {
    const normalized = String(origin || "").replace(/\/$/, "");
    if (!origin || env.allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    // Keep rejected origins as a normal CORS denial rather than throwing an
    // application error that pollutes the server log with a stack trace.
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-ID", "Authorization", "X-Member-Token"],
}));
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

Promise.all([ensureUploadDirectories(), ensurePartnerUploadDirectory(), ensureHeroUploadDirectory(), ensureAdminSchemaExtensions(), cleanupExpiredSessions()]).then(() => {
  setInterval(cleanupExpiredSessions, 6 * 60 * 60 * 1000).unref();
  app.listen(env.port, () => {
    console.log(`ETEF API running on port ${env.port}`);
  });
}).catch((error) => {
  console.error("Unable to initialize upload directories:", error);
  process.exit(1);
});

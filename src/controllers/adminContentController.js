import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import env from "../config/env.js";
import { query } from "../config/db.js";
import { cleanString, isValidEmail, isUuid } from "../utils.js";

const cmsUploadRoot = path.resolve(process.cwd(), env.uploadDir, "cms");
const cmsTmpRoot = path.resolve(process.cwd(), env.uploadDir, ".tmp");

async function removeUploadSafe(filePath) {
  try { await fs.unlink(filePath); } catch (e) { if (e.code !== "ENOENT") throw e; }
}

function formatHumanBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${n} B`;
}

async function detectCmsFileMeta(filePath, originalName, mimeType) {
  const ext = path.extname(originalName || "").toLowerCase();
  const mime = String(mimeType || "").toLowerCase();
  const handle = await fs.open(filePath, "r");
  try {
    const b = Buffer.alloc(16);
    await handle.read(b, 0, b.length, 0);
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: ".jpg", mediaType: "image", format: "JPG" };
    if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { ext: ".png", mediaType: "image", format: "PNG" };
    if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return { ext: ".webp", mediaType: "image", format: "WEBP" };
    if (b.subarray(0, 4).toString("ascii") === "%PDF") return { ext: ".pdf", mediaType: "document", format: "PDF" };
    if (b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && (ext === ".docx" || mime.includes("wordprocessingml"))) {
      return { ext: ".docx", mediaType: "document", format: "DOCX" };
    }
    if (b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) && ext === ".doc") {
      return { ext: ".doc", mediaType: "document", format: "DOC" };
    }
    if (b.subarray(4, 8).toString("ascii") === "ftyp" || ext === ".mp4" || mime === "video/mp4") {
      if (mime.startsWith("video/") || ext === ".mp4" || ext === ".mov" || b.subarray(4, 8).toString("ascii") === "ftyp") {
        return { ext: ext === ".mov" ? ".mov" : ".mp4", mediaType: "video", format: "VIDEO" };
      }
    }
    if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) || ext === ".webm" || mime === "video/webm") {
      return { ext: ".webm", mediaType: "video", format: "VIDEO" };
    }
    if (ext === ".ogg" || ext === ".ogv" || mime === "video/ogg") {
      return { ext: ".ogv", mediaType: "video", format: "VIDEO" };
    }
    if (ext === ".svg" || mime === "image/svg+xml") {
      return { ext: ".svg", mediaType: "image", format: "SVG" };
    }
    return null;
  } finally {
    await handle.close();
  }
}

export async function ensureCmsUploadDirectory() {
  await fs.mkdir(cmsTmpRoot, { recursive: true });
  await fs.mkdir(cmsUploadRoot, { recursive: true });
}

export async function uploadCmsMedia(req, res, next) {
  let targetPath = null;
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select or drop a file to upload." });
    }
    const meta = await detectCmsFileMeta(req.file.path, req.file.originalname, req.file.mimetype);
    if (!meta) {
      await removeUploadSafe(req.file.path);
      return res.status(400).json({
        success: false,
        message: "Unsupported file format. Allowed: PNG, JPG, WebP, SVG images; MP4, WebM, MOV videos; PDF or DOCX documents.",
      });
    }
    await fs.mkdir(cmsUploadRoot, { recursive: true });
    const filename = `cms-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${meta.ext}`;
    targetPath = path.join(cmsUploadRoot, filename);
    await fs.rename(req.file.path, targetPath);

    res.status(201).json({
      success: true,
      url: `/uploads/cms/${filename}`,
      fileName: cleanString(req.file.originalname, 180) || filename,
      sizeLabel: formatHumanBytes(req.file.size),
      format: meta.format,
      mediaType: meta.mediaType,
    });
  } catch (error) {
    if (req.file) await removeUploadSafe(req.file.path).catch(() => {});
    if (targetPath) await removeUploadSafe(targetPath).catch(() => {});
    next(error);
  }
}

// Collections consumed by the existing browser CMS. Operational inboxes and
// audit records deliberately live in relational tables, not this JSON store.
export const CMS_COLLECTION_KEYS = Object.freeze([
  "etef_heroes",
  "etef_hero_promotions",
  "etef_board",
  "etef_vacancies",
  "etef_news",
  "etef_partners",
  "etef_services",
  "etef_faqs",
  "etef_documents",
  "etef_gallery",
  "etef_about_sections",
  "etef_members",
  "etef_content",
]);

const CMS_COLLECTION_SET = new Set(CMS_COLLECTION_KEYS);
const PUBLIC_COLLECTION_KEYS = new Set([
  "etef_heroes",
  "etef_hero_promotions",
  "etef_board",
  "etef_vacancies",
  "etef_news",
  "etef_partners",
  "etef_services",
  "etef_faqs",
  "etef_documents",
  "etef_gallery",
  "etef_about_sections",
  "etef_content",
]);
const MAX_COLLECTION_BYTES = 6 * 1024 * 1024;

function filterPublicCollection(key, value) {
  if (!Array.isArray(value)) return value;
  const isPublished = (item) => String(item?.status || "Published").toLowerCase() === "published";
  switch (key) {
    case "etef_hero_promotions":
      return value.filter((item) => item?.active !== false);
    case "etef_news":
    case "etef_services":
    case "etef_faqs":
    case "etef_documents":
    case "etef_gallery":
      return value.filter(isPublished);
    case "etef_partners":
      return value.filter((item) => item?.status !== "Draft");
    case "etef_vacancies":
      return value.filter((item) => {
        const status = String(item?.status || "Active").toLowerCase();
        if (status !== "active" && status !== "open") return false;
        const deadline = item?.deadline || item?.closingDate;
        if (!deadline || deadline === "Open") return true;
        const parsed = new Date(deadline);
        return Number.isNaN(parsed.getTime()) || parsed.getTime() >= Date.now();
      });
    default:
      return value;
  }
}

export async function getPublicContentStore(_req, res, next) {
  try {
    const result = await query(
      "SELECT collection_key, content FROM admin_content_store WHERE collection_key = ANY($1::varchar[])",
      [Array.from(PUBLIC_COLLECTION_KEYS)]
    );
    const collections = Object.fromEntries(
      result.rows.map(({ collection_key, content }) => [collection_key, filterPublicCollection(collection_key, content)])
    );
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.json({ success: true, collections });
  } catch (error) { next(error); }
}

export async function getAdminContentStore(_req, res, next) {
  try {
    const result = await query("SELECT collection_key, content, updated_at FROM admin_content_store ORDER BY collection_key");
    res.json({
      success: true,
      collections: Object.fromEntries(result.rows.map((row) => [row.collection_key, row.content])),
      updatedAt: Object.fromEntries(result.rows.map((row) => [row.collection_key, row.updated_at])),
    });
  } catch (error) { next(error); }
}

export async function putAdminContentCollection(req, res, next) {
  try {
    const key = String(req.params.key || "");
    if (!CMS_COLLECTION_SET.has(key)) {
      return res.status(404).json({ success: false, message: "Unknown CMS collection." });
    }
    if (!Object.prototype.hasOwnProperty.call(req.body || {}, "content")) {
      return res.status(400).json({ success: false, message: "A content value is required." });
    }
    const content = req.body.content;
    const serialized = JSON.stringify(content);
    if (serialized === undefined || Buffer.byteLength(serialized, "utf8") > MAX_COLLECTION_BYTES) {
      return res.status(413).json({ success: false, message: "This CMS collection is too large. Upload large media files and save their URL instead." });
    }
    if (Array.isArray(content) && content.length > 10000) {
      return res.status(400).json({ success: false, message: "This collection contains too many records." });
    }

    const result = await query(
      `INSERT INTO admin_content_store(collection_key, content, updated_by, updated_at)
       VALUES($1, $2::jsonb, $3, NOW())
       ON CONFLICT(collection_key) DO UPDATE
       SET content = EXCLUDED.content, updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING collection_key, updated_at`,
      [key, serialized, req.admin.id]
    );
    res.json({ success: true, key: result.rows[0].collection_key, updatedAt: result.rows[0].updated_at });
  } catch (error) { next(error); }
}

export async function submitContactInquiry(req, res, next) {
  try {
    const fullName = cleanString(req.body?.fullName || req.body?.name, 180);
    const email = cleanString(req.body?.email, 320).toLowerCase();
    const phone = cleanString(req.body?.phone, 50);
    const subject = cleanString(req.body?.subject || "Website Contact Form", 255);
    const message = cleanString(req.body?.message, 10000);
    if (fullName.length < 2 || !isValidEmail(email) || phone.length < 7 || message.length < 5) {
      return res.status(400).json({ success: false, message: "Please provide a valid name, email, phone number, and message." });
    }
    const result = await query(
      `INSERT INTO contact_inquiries(full_name, email, phone, subject, message)
       VALUES($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, phone, subject, message, status, submitted_at, admin_note`,
      [fullName, email, phone, subject || "Website Contact Form", message]
    );
    res.status(201).json({ success: true, message: "Your inquiry has been received.", item: result.rows[0] });
  } catch (error) { next(error); }
}

export async function listContactInquiries(_req, res, next) {
  try {
    const result = await query(
      `SELECT id, full_name, email, phone, subject, message, status, admin_note, submitted_at, updated_at
       FROM contact_inquiries ORDER BY submitted_at DESC LIMIT 1000`
    );
    res.json({ success: true, items: result.rows });
  } catch (error) { next(error); }
}

export async function updateContactInquiry(req, res, next) {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ success: false, message: "Invalid inquiry ID." });
    const status = String(req.body?.status || "").toUpperCase();
    if (!['NEW', 'READ', 'REPLIED'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be New, Read, or Replied." });
    }
    const adminNote = cleanString(req.body?.adminNote, 10000);
    const result = await query(
      `UPDATE contact_inquiries SET status = $1, admin_note = $2, updated_at = NOW()
       WHERE id = $3 RETURNING id, full_name, email, phone, subject, message, status, admin_note, submitted_at, updated_at`,
      [status, adminNote || null, req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: "Contact inquiry not found." });
    res.json({ success: true, item: result.rows[0] });
  } catch (error) { next(error); }
}

export async function deleteContactInquiry(req, res, next) {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ success: false, message: "Invalid inquiry ID." });
    const result = await query("DELETE FROM contact_inquiries WHERE id = $1 RETURNING id", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: "Contact inquiry not found." });
    res.json({ success: true });
  } catch (error) { next(error); }
}

export async function listAuditLogs(req, res, next) {
  try {
    const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit || "250"), 10) || 250, 1), 1000);
    const search = cleanString(req.query.search, 120);
    const result = await query(
      `SELECT l.id, l.action, l.entity_type, l.entity_id, l.metadata, l.ip_address,
              l.created_at, COALESCE(u.full_name, u.email, 'Former administrator') AS operator
       FROM audit_logs l LEFT JOIN admin_users u ON u.id = l.admin_user_id
       WHERE ($1 = '' OR l.action ILIKE '%' || $1 || '%' OR COALESCE(l.entity_type,'') ILIKE '%' || $1 || '%' OR COALESCE(u.full_name,'') ILIKE '%' || $1 || '%')
       ORDER BY l.created_at DESC LIMIT $2`,
      [search, limit]
    );
    res.json({ success: true, items: result.rows });
  } catch (error) { next(error); }
}

export async function listAdminNotifications(_req, res, next) {
  try {
    const result = await query(
      `SELECT id, application_id, category, status_code, title_en, title_am, message_en, message_am, is_read, created_at
       FROM portal_notifications
       WHERE audience = 'ADMIN'
       ORDER BY created_at DESC
       LIMIT 30`
    );
    res.json({ success: true, items: result.rows });
  } catch (error) { next(error); }
}

export async function markAdminNotificationsRead(req, res, next) {
  try {
    const id = req.body?.id && isUuid(req.body.id) ? String(req.body.id) : null;
    if (id) {
      await query(`UPDATE portal_notifications SET is_read = TRUE WHERE id = $1 AND audience = 'ADMIN'`, [id]);
    } else {
      await query(`UPDATE portal_notifications SET is_read = TRUE WHERE audience = 'ADMIN'`);
    }
    res.json({ success: true });
  } catch (error) { next(error); }
}

export async function getPublicPaymentMethods(_req, res, next) {
  try {
    const result = await query(
      `SELECT id, code, name_en, name_am, account_name, account_number, instructions_en, instructions_am, fee_amount_etb, sort_order
       FROM payment_methods
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, name_en ASC`
    );
    res.json({ success: true, items: result.rows });
  } catch (error) { next(error); }
}

export async function listAdminPaymentMethods(_req, res, next) {
  try {
    const result = await query(
      `SELECT id, code, name_en, name_am, account_name, account_number, instructions_en, instructions_am, fee_amount_etb, is_active, sort_order, updated_at
       FROM payment_methods
       ORDER BY sort_order ASC, name_en ASC`
    );
    res.json({ success: true, items: result.rows });
  } catch (error) { next(error); }
}

export async function saveAdminPaymentMethods(req, res, next) {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) {
      return res.status(400).json({ success: false, message: "At least one payment method channel is required." });
    }
    const saved = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const code = cleanString(item.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      const nameEn = cleanString(item.nameEn ?? item.name_en, 160);
      const accountName = cleanString(item.accountName ?? item.account_name, 200);
      const accountNumber = cleanString(item.accountNumber ?? item.account_number, 120);
      if (!code || !nameEn || !accountName || !accountNumber) {
        return res.status(400).json({ success: false, message: `Payment method #${i + 1} requires code, name, account name, and account number.` });
      }
      const feeNum = Math.max(0, Number(item.feeAmountEtb ?? item.fee_amount_etb ?? 2500) || 0);
      const resRow = await query(
        `INSERT INTO payment_methods (code, name_en, name_am, account_name, account_number, instructions_en, instructions_am, fee_amount_etb, is_active, sort_order, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
         ON CONFLICT (code) DO UPDATE SET
           name_en = EXCLUDED.name_en,
           name_am = EXCLUDED.name_am,
           account_name = EXCLUDED.account_name,
           account_number = EXCLUDED.account_number,
           instructions_en = EXCLUDED.instructions_en,
           instructions_am = EXCLUDED.instructions_am,
           fee_amount_etb = EXCLUDED.fee_amount_etb,
           is_active = EXCLUDED.is_active,
           sort_order = EXCLUDED.sort_order,
           updated_at = NOW()
         RETURNING *`,
        [
          code,
          nameEn,
          cleanString(item.nameAm ?? item.name_am, 160) || null,
          accountName,
          accountNumber,
          cleanString(item.instructionsEn ?? item.instructions_en, 1500) || null,
          cleanString(item.instructionsAm ?? item.instructions_am, 1500) || null,
          feeNum,
          item.isActive !== undefined ? Boolean(item.isActive) : Boolean(item.is_active ?? true),
          i + 1,
        ]
      );
      saved.push(resRow.rows[0]);
    }
    res.json({ success: true, items: saved });
  } catch (error) { next(error); }
}

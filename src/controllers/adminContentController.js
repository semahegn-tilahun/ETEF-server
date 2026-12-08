import { query } from "../config/db.js";
import { cleanString, isValidEmail, isUuid } from "../utils.js";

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

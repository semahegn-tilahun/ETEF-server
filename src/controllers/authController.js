import { pool, query } from "../config/db.js";
import { clearSessionCookie, createSession, passwordHash, passwordVerify, setSessionCookie, validateStrongPassword } from "../auth.js";
import { isValidEmail } from "../utils.js";

const attempts = new Map();
function allowed(email) {
  const now = Date.now();
  const key = email.toLowerCase();
  const entry = attempts.get(key) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + 15 * 60 * 1000; }
  entry.count += 1; attempts.set(key, entry);
  return entry.count <= 10;
}
function success(email) { attempts.delete(email.toLowerCase()); }

export async function login(req, res, next) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!isValidEmail(email) || password.length < 1) return res.status(400).json({ success: false, message: "Enter a valid email and password." });
    if (!allowed(email)) return res.status(429).json({ success: false, message: "Too many login attempts. Try again later." });
    const result = await query(
      `SELECT id, full_name, email, password_hash, role, phone, avatar_url, is_active FROM admin_users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (!result.rowCount || !result.rows[0].is_active || !(await passwordVerify(password, result.rows[0].password_hash))) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }
    const user = result.rows[0];
    const session = await createSession(user.id);
    setSessionCookie(res, session.rawToken, process.env.NODE_ENV === "production");
    success(email);
    res.json({
      success: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        phone: user.phone || "",
        avatarUrl: user.avatar_url || "",
      },
      csrfToken: session.csrfToken,
    });
  } catch (error) { next(error); }
}

export async function me(req, res, next) {
  try {
    if (!req.admin) return res.status(401).json({ success: false, message: "Authentication required." });
    res.json({
      success: true,
      user: {
        id: req.admin.id,
        fullName: req.admin.full_name,
        email: req.admin.email,
        role: req.admin.role,
        phone: req.admin.phone || "",
        avatarUrl: req.admin.avatar_url || "",
      },
      csrfToken: req.admin.csrf_token,
    });
  } catch (error) { next(error); }
}

export async function updateProfile(req, res, next) {
  try {
    if (!req.admin) return res.status(401).json({ success: false, message: "Authentication required." });
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim().slice(0, 50);
    const avatarUrl = req.body?.avatarUrl !== undefined ? String(req.body.avatarUrl || "").trim() : undefined;

    if (fullName.length < 2 || fullName.length > 150) {
      return res.status(400).json({ success: false, message: "Full name must be between 2 and 150 characters." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    if (avatarUrl !== undefined && avatarUrl.length > 1_500_000) {
      return res.status(400).json({ success: false, message: "Avatar image must be smaller than 1 MB." });
    }
    if (avatarUrl !== undefined && avatarUrl && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarUrl)) {
      return res.status(400).json({ success: false, message: "Avatar must be a PNG, JPEG, or WebP image." });
    }

    const dup = await query(`SELECT id FROM admin_users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1`, [email, req.admin.id]);
    if (dup.rowCount) {
      return res.status(409).json({ success: false, message: "Another administrator already uses that email." });
    }

    const updated = await query(
      `UPDATE admin_users
       SET full_name = $1,
           email = $2,
           phone = $3,
           avatar_url = COALESCE($4, avatar_url),
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, full_name, email, role, phone, avatar_url`,
      [fullName, email, phone || null, avatarUrl === undefined ? null : avatarUrl, req.admin.id]
    );

    const u = updated.rows[0];
    res.json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        phone: u.phone || "",
        avatarUrl: u.avatar_url || "",
      },
    });
  } catch (error) { next(error); }
}

export async function changePassword(req, res, next) {
  try {
    if (!req.admin) return res.status(401).json({ success: false, message: "Authentication required." });
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");
    const confirmPassword = String(req.body?.confirmPassword || "");

    if (!currentPassword) {
      return res.status(400).json({ success: false, message: "Current password is required." });
    }
    const complexityError = validateStrongPassword(newPassword);
    if (complexityError) {
      return res.status(400).json({ success: false, message: complexityError });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, message: "New password and confirmation do not match." });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: "New password must be different from the current password." });
    }

    const userRow = await query(`SELECT password_hash FROM admin_users WHERE id = $1 LIMIT 1`, [req.admin.id]);
    if (!userRow.rowCount || !(await passwordVerify(currentPassword, userRow.rows[0].password_hash))) {
      return res.status(401).json({ success: false, message: "Current password is incorrect." });
    }

    const newHash = await passwordHash(newPassword);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE admin_users SET password_hash = $1, updated_at = NOW() WHERE id = $2", [newHash, req.admin.id]);
      await client.query("DELETE FROM admin_sessions WHERE admin_user_id = $1", [req.admin.id]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Issue a fresh rotated session for the active admin while old tokens stay invalidated
    const nextSession = await createSession(req.admin.id);
    setSessionCookie(res, nextSession.rawToken, process.env.NODE_ENV === "production");
    res.json({
      success: true,
      message: "Password updated and previous sessions invalidated.",
      csrfToken: nextSession.csrfToken,
    });
  } catch (error) { next(error); }
}

export async function logout(req, res, next) {
  try {
    if (req.admin) await query("DELETE FROM admin_sessions WHERE id = $1", [req.admin.session_id]);
    clearSessionCookie(res, process.env.NODE_ENV === "production");
    res.json({ success: true });
  } catch (error) { next(error); }
}

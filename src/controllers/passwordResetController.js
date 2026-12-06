import crypto from "node:crypto";
import { pool, query } from "../config/db.js";
import { passwordHash, validateStrongPassword } from "../auth.js";
import { isValidEmail } from "../utils.js";
import env from "../config/env.js";
import { sendPasswordResetEmail } from "../services/email.js";

const TOKEN_MINUTES = 30;
const hashToken = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function issueResetForAdmin(admin) {
  await query("DELETE FROM admin_password_reset_tokens WHERE admin_user_id = $1 OR expires_at <= NOW()", [admin.id]);
  const rawToken = crypto.randomBytes(32).toString("hex");
  await query(`INSERT INTO admin_password_reset_tokens (admin_user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '${TOKEN_MINUTES} minutes')`, [admin.id, hashToken(rawToken)]);
  const resetUrl = `${env.clientResetUrl}?token=${encodeURIComponent(rawToken)}`;
  try {
    const delivery = await sendPasswordResetEmail({ to: admin.email, resetUrl });
    return { resetUrl, delivery };
  } catch (mailError) {
    await query("DELETE FROM admin_password_reset_tokens WHERE token_hash = $1", [hashToken(rawToken)]);
    throw mailError;
  }
}

export async function requestPasswordReset(req, res, next) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const generic = { success: true, message: "If that email is registered, a password-reset link will be sent shortly." };
  try {
    if (!isValidEmail(email)) return res.json(generic);
    const result = await query("SELECT id, email, is_active FROM admin_users WHERE LOWER(email) = $1 LIMIT 1", [email]);
    if (!result.rowCount || !result.rows[0].is_active) return res.json(generic);
    const { delivery, resetUrl } = await issueResetForAdmin(result.rows[0]);
    if (delivery?.devLogged && env.nodeEnv !== "production") {
      return res.json({
        success: true,
        message: "SMTP is not configured; reset link logged on the development server.",
        devResetUrl: resetUrl,
      });
    }
    res.json(generic);
  } catch (error) { next(error); }
}

export async function sendSelfResetLink(req, res, next) {
  try {
    if (!req.admin) return res.status(401).json({ success: false, message: "Authentication required." });
    const { delivery, resetUrl } = await issueResetForAdmin({ id: req.admin.id, email: req.admin.email });
    if (delivery?.devLogged && env.nodeEnv !== "production") {
      return res.json({
        success: true,
        message: "Reset link generated and logged on server (SMTP not configured in .env).",
        devResetUrl: resetUrl,
      });
    }
    res.json({ success: true, message: `Password reset link sent to ${req.admin.email}.` });
  } catch (error) { next(error); }
}

export async function resetPassword(req, res, next) {
  try {
    const token = String(req.body?.token || "");
    const password = String(req.body?.password || "");
    const complexityError = validateStrongPassword(password);
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: "Invalid password reset token." });
    }
    if (complexityError) {
      return res.status(400).json({ success: false, message: complexityError });
    }

    const newHash = await passwordHash(password);
    const tokenHash = hashToken(token);
    const client = await pool.connect();
    let invalidToken = false;
    try {
      await client.query("BEGIN");
      // Lock the reset-token row so simultaneous submissions cannot both use it.
      const result = await client.query(
        `SELECT t.id, t.admin_user_id
         FROM admin_password_reset_tokens t
         JOIN admin_users u ON u.id = t.admin_user_id
         WHERE t.token_hash = $1 AND t.used_at IS NULL
           AND t.expires_at > NOW() AND u.is_active = TRUE
         FOR UPDATE OF t`,
        [tokenHash]
      );
      if (!result.rowCount) {
        invalidToken = true;
        await client.query("ROLLBACK");
      } else {
        const adminUserId = result.rows[0].admin_user_id;
        const consumed = await client.query(
          `UPDATE admin_password_reset_tokens SET used_at = NOW()
           WHERE id = $1 AND used_at IS NULL RETURNING id`,
          [result.rows[0].id]
        );
        if (!consumed.rowCount) {
          invalidToken = true;
          await client.query("ROLLBACK");
        } else {
          await client.query(
            "UPDATE admin_users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
            [newHash, adminUserId]
          );
          await client.query("DELETE FROM admin_sessions WHERE admin_user_id = $1", [adminUserId]);
          await client.query("DELETE FROM admin_password_reset_tokens WHERE admin_user_id = $1 AND id <> $2", [adminUserId, result.rows[0].id]);
          await client.query("COMMIT");
        }
      }
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    if (invalidToken) {
      return res.status(400).json({ success: false, message: "This reset link is invalid or expired, or it has already been used." });
    }
    res.json({ success: true, message: "Password reset successfully. All existing sessions have been invalidated. You can now sign in." });
  } catch (error) { next(error); }
}

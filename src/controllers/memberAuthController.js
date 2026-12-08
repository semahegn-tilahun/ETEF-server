import crypto from "node:crypto";
import { pool, query } from "../config/db.js";
import { passwordHash, passwordVerify, validateStrongPassword } from "../auth.js";
import { isValidEmail, cleanString } from "../utils.js";
import env from "../config/env.js";
import { sendPasswordResetEmail } from "../services/email.js";

const SESSION_DAYS = 14;

function hashToken(val) {
  return crypto.createHash("sha256").update(val).digest("hex");
}

async function createMemberSession(userId) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  await query(
    `DELETE FROM member_sessions WHERE expires_at <= NOW() OR member_user_id = $1`,
    [userId]
  );
  await query(
    `INSERT INTO member_sessions (member_user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '${SESSION_DAYS} days')`,
    [userId, tokenHash]
  );
  return rawToken;
}

export async function parseMemberAuth(req) {
  const authHeader = req.headers.authorization || "";
  let rawToken = "";
  if (authHeader.startsWith("Bearer ")) {
    rawToken = authHeader.slice(7).trim();
  } else if (req.headers["x-member-token"]) {
    rawToken = String(req.headers["x-member-token"]).trim();
  }

  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const result = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.organization_name, u.status
     FROM member_sessions s
     JOIN member_users u ON u.id = s.member_user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.status = 'ACTIVE'
     LIMIT 1`,
    [tokenHash]
  );
  return result.rowCount ? result.rows[0] : null;
}

export async function requireMemberAuth(req, res, next) {
  try {
    const member = await parseMemberAuth(req);
    if (!member) {
      return res.status(401).json({ success: false, message: "Member authentication required. Please sign in." });
    }
    req.member = member;
    next();
  } catch (error) {
    next(error);
  }
}

export async function registerMember(req, res, next) {
  try {
    const organizationName = cleanString(req.body?.organizationName, 255);
    const fullName = cleanString(req.body?.fullName, 150) || organizationName || "Authorized Representative";
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = cleanString(req.body?.phone, 50);
    const password = String(req.body?.password || "");

    if (!fullName || !email || !password) {
      return res.status(400).json({ success: false, message: "Full name, email, and password are required." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address." });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters long." });
    }

    const existing = await query("SELECT id FROM member_users WHERE LOWER(email) = $1 LIMIT 1", [email]);
    if (existing.rowCount) {
      return res.status(409).json({ success: false, message: "An account with this email already exists. Please sign in." });
    }

    const passHash = await passwordHash(password);
    const result = await query(
      `INSERT INTO member_users (full_name, email, phone, organization_name, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, phone, organization_name, status, created_at`,
      [fullName, email, phone || null, organizationName || null, passHash]
    );

    const user = result.rows[0];
    const token = await createMemberSession(user.id);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        organizationName: user.organization_name,
        status: user.status,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function loginMember(req, res, next) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ success: false, message: "Enter a valid email and password." });
    }

    const result = await query(
      `SELECT id, full_name, email, phone, organization_name, password_hash, status
       FROM member_users
       WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    if (!result.rowCount || result.rows[0].status !== "ACTIVE" || !(await passwordVerify(password, result.rows[0].password_hash))) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }

    const user = result.rows[0];
    const token = await createMemberSession(user.id);

    // Also look up their latest application status
    const appResult = await query(
      `SELECT id, status, review_note, organization_name, submitted_at,
              CASE WHEN submitted_at IS NULL THEN NULL ELSE 'ETEF-'||EXTRACT(YEAR FROM submitted_at)::int||'-'||RIGHT(REPLACE(id::text,'-',''),6) END AS reference
       FROM membership_applications
       WHERE user_id = $1 OR LOWER(email) = $2
       ORDER BY submitted_at DESC LIMIT 1`,
      [user.id, user.email]
    );

    const application = appResult.rowCount ? appResult.rows[0] : null;

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        organizationName: user.organization_name,
        status: user.status,
      },
      application,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMemberMe(req, res, next) {
  try {
    const member = await parseMemberAuth(req);
    if (!member) {
      return res.status(401).json({ success: false, message: "Not authenticated as member." });
    }

    // Get current membership application
    const appResult = await query(
      `SELECT id, status, review_note, reviewed_at, organization_name, organization_type, email, phone,
              transport_sector, region, city, sub_city, woreda, office_address,
              member_count, vehicle_count, general_manager_name, general_manager_phone, general_manager_email,
              federation_representative_name, federation_representative_phone,
              signature_path, seal_path, trade_license_path, payment_proof_path,
              payment_channel, payment_reference, payment_amount, submitted_at, form_data,
              CASE WHEN submitted_at IS NULL THEN NULL ELSE 'ETEF-'||EXTRACT(YEAR FROM submitted_at)::int||'-'||RIGHT(REPLACE(id::text,'-',''),6) END AS reference
       FROM membership_applications
       WHERE user_id = $1 OR LOWER(email) = $2
       ORDER BY submitted_at DESC LIMIT 1`,
      [member.id, member.email]
    );

    const application = appResult.rowCount ? appResult.rows[0] : null;

    // Live Review Board Queue Statistics for Member Portal Overview
    let totalPendingApps = 0;
    let approvedToday = 0;
    let activeUsersOnline = 1;
    let applicationsAhead = 0;
    try {
      const [statsRes, sessionsRes] = await Promise.all([
        query(
          `SELECT
             COUNT(*) FILTER (WHERE UPPER(status) IN ('PENDING', 'REVIEW', 'REVISION'))::int AS pending_apps,
             COUNT(*) FILTER (WHERE UPPER(status) = 'APPROVED' AND COALESCE(reviewed_at, submitted_at) >= CURRENT_DATE)::int AS approved_today
           FROM membership_applications`
        ),
        query(`SELECT COUNT(DISTINCT member_user_id)::int AS active_users FROM member_sessions WHERE expires_at > NOW()`),
      ]);
      totalPendingApps = Number(statsRes.rows[0]?.pending_apps || 0);
      approvedToday = Number(statsRes.rows[0]?.approved_today || 0);
      activeUsersOnline = Math.max(1, Number(sessionsRes.rows[0]?.active_users || 1));

      if (application) {
        const st = String(application.status || "").toUpperCase();
        if (st === "APPROVED" || st === "REJECTED") {
          applicationsAhead = 0;
        } else {
          const aheadRes = await query(
            `SELECT COUNT(*)::int AS ahead
             FROM membership_applications
             WHERE UPPER(status) IN ('PENDING', 'REVIEW')
               AND submitted_at < $1
               AND id <> $2`,
            [application.submitted_at, application.id]
          );
          applicationsAhead = Number(aheadRes.rows[0]?.ahead || 0);
        }
      } else {
        applicationsAhead = totalPendingApps;
      }
    } catch {
      // Non-fatal fallback for queue stats
    }

    const appStatusUpper = String(application?.status || "NONE").toUpperCase();
    let estimatedWait = "1-2 Business Days";
    let estimatedWaitAm = "ከ1-2 የሥራ ቀናት";
    if (appStatusUpper === "APPROVED") {
      estimatedWait = "Approved & Certified";
      estimatedWaitAm = "ጸድቋል — ዝግጁ";
    } else if (appStatusUpper === "REJECTED") {
      estimatedWait = "Review Closed";
      estimatedWaitAm = "ውሳኔ ተሰጥቷል";
    } else if (appStatusUpper === "REVISION") {
      estimatedWait = "Action Required by Applicant";
      estimatedWaitAm = "ማሻሻያ ይፈልጋል";
    } else if (applicationsAhead === 0) {
      estimatedWait = "1 Business Day";
      estimatedWaitAm = "1 የሥራ ቀን";
    } else if (applicationsAhead <= 5) {
      estimatedWait = "1-2 Business Days";
      estimatedWaitAm = "ከ1-2 የሥራ ቀናት";
    } else if (applicationsAhead <= 15) {
      estimatedWait = "2-3 Business Days";
      estimatedWaitAm = "ከ2-3 የሥራ ቀናት";
    } else if (applicationsAhead <= 35) {
      estimatedWait = "3-5 Business Days";
      estimatedWaitAm = "ከ3-5 የሥራ ቀናት";
    } else {
      estimatedWait = "5-7 Business Days";
      estimatedWaitAm = "ከ5-7 የሥራ ቀናት";
    }

    let notifications = [];
    try {
      const notifRes = await query(
        `SELECT id, application_id, category, status_code, title_en, title_am, message_en, message_am, is_read, created_at
         FROM portal_notifications
         WHERE audience = 'MEMBER' AND member_user_id = $1
         ORDER BY created_at DESC
         LIMIT 25`,
        [member.id]
      );
      notifications = notifRes.rows;
    } catch {
      notifications = [];
    }

    res.json({
      success: true,
      user: member,
      application,
      notifications,
      queueStats: {
        applicationsAhead,
        estimatedWait,
        estimatedWaitAm,
        activeUsersOnline,
        totalPendingApps,
        approvedToday,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getExclusiveData(req, res, next) {
  try {
    const member = await parseMemberAuth(req);
    if (!member) {
      return res.status(401).json({ success: false, message: "Exclusive member access requires sign-in." });
    }

    // Return member-only Federation documents and Secretariat notices.
    res.json({
      success: true,
      exclusiveData: {
        memberCertificateId: `ETEF-CERT-${member.id.replaceAll("-", "").slice(0, 8).toUpperCase()}`,
        statusTier: "Transport Employer Federation Member",
        notices: [],
        resolutions: [],
        secretariatContact: {
          phone: "+251 980724573",
          email: "ethtransfed@gmail.com",
          address: "Headquarters Shager City Building, 3rd Floor, B-No: 301 Akaki Kality, Addis Ababa Ethiopia",
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMemberProfile(req, res, next) {
  try {
    const member = req.member;
    if (!member) {
      return res.status(401).json({ success: false, message: "Member authentication required." });
    }
    const fullName = cleanString(req.body?.fullName, 150);
    const organizationName = cleanString(req.body?.organizationName, 255);
    const phone = cleanString(req.body?.phone, 50);
    const email = String(req.body?.email || member.email || "").trim().toLowerCase();

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ success: false, message: "Full name must be at least 2 characters." });
    }
    if (!organizationName || organizationName.length < 2) {
      return res.status(400).json({ success: false, message: "Organization name must be at least 2 characters." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address." });
    }

    const dup = await query("SELECT id FROM member_users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1", [email, member.id]);
    if (dup.rowCount) {
      return res.status(409).json({ success: false, message: "Another member account already uses this email address." });
    }

    const updated = await query(
      `UPDATE member_users
       SET full_name = $1, organization_name = $2, phone = $3, email = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING id, full_name, email, phone, organization_name, status`,
      [fullName, organizationName, phone || null, email, member.id]
    );
    const u = updated.rows[0];
    res.json({
      success: true,
      message: "Member profile updated successfully.",
      user: {
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        phone: u.phone || "",
        organizationName: u.organization_name || "",
        status: u.status,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function changeMemberPassword(req, res, next) {
  try {
    const member = req.member;
    if (!member) {
      return res.status(401).json({ success: false, message: "Member authentication required." });
    }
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
      return res.status(400).json({ success: false, message: "New password must be different from your current password." });
    }

    const row = await query("SELECT password_hash FROM member_users WHERE id = $1 LIMIT 1", [member.id]);
    if (!row.rowCount || !(await passwordVerify(currentPassword, row.rows[0].password_hash))) {
      return res.status(401).json({ success: false, message: "Current password is incorrect." });
    }

    const passHash = await passwordHash(newPassword);
    await query("UPDATE member_users SET password_hash = $1, updated_at = NOW() WHERE id = $2", [passHash, member.id]);
    const rotatedToken = await createMemberSession(member.id);

    res.json({
      success: true,
      message: "Password updated successfully. Other sessions have been signed out.",
      token: rotatedToken,
    });
  } catch (error) {
    next(error);
  }
}

export async function markMemberNotificationsRead(req, res, next) {
  try {
    const member = req.member;
    if (!member) {
      return res.status(401).json({ success: false, message: "Member authentication required." });
    }
    const id = req.body?.id ? String(req.body.id) : null;
    if (id) {
      await query(
        `UPDATE portal_notifications SET is_read = TRUE
         WHERE id = $1 AND audience = 'MEMBER' AND member_user_id = $2`,
        [id, member.id]
      );
    } else {
      await query(
        `UPDATE portal_notifications SET is_read = TRUE
         WHERE audience = 'MEMBER' AND member_user_id = $1`,
        [member.id]
      );
    }
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

export async function requestMemberPasswordReset(req, res, next) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const generic = {
    success: true,
    message: "If that email is registered with an active ETEF member account, password reset instructions have been sent.",
  };
  try {
    if (!isValidEmail(email)) return res.json(generic);
    const result = await query(
      "SELECT id, email, status FROM member_users WHERE LOWER(email) = $1 LIMIT 1",
      [email]
    );
    if (!result.rowCount || String(result.rows[0].status || "ACTIVE").toUpperCase() !== "ACTIVE") {
      return res.json(generic);
    }
    const memberUser = result.rows[0];
    await query(
      "DELETE FROM member_password_reset_tokens WHERE member_user_id = $1 OR expires_at <= NOW()",
      [memberUser.id]
    );
    const rawToken = crypto.randomBytes(32).toString("hex");
    await query(
      `INSERT INTO member_password_reset_tokens (member_user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [memberUser.id, hashToken(rawToken)]
    );

    const reqOrigin = String(req.get("origin") || "").trim().replace(/\/$/, "");
    const baseClientOrigin = reqOrigin && env.isAllowedOrigin(reqOrigin) ? reqOrigin : env.clientOrigin;
    const resetUrl = `${baseClientOrigin}/signin?reset_token=${encodeURIComponent(rawToken)}`;

    try {
      const delivery = await sendPasswordResetEmail({
        to: memberUser.email,
        resetUrl,
        subject: "ETEF Member Portal password reset",
        intro: "A password reset was requested for your ETEF Member Portal account.",
      });
      if (delivery?.devLogged && env.nodeEnv !== "production") {
        return res.json({
          success: true,
          message: "SMTP is not configured; reset link generated for development testing.",
          devResetUrl: resetUrl,
        });
      }
      return res.json(generic);
    } catch (mailError) {
      await query("DELETE FROM member_password_reset_tokens WHERE token_hash = $1", [hashToken(rawToken)]);
      return res.status(503).json({
        success: false,
        message: mailError?.message || "Password reset email service is not configured yet. Please contact ETEF Secretariat.",
      });
    }
  } catch (error) {
    next(error);
  }
}

export async function resetMemberPassword(req, res, next) {
  try {
    const token = String(req.body?.token || "").trim();
    const password = String(req.body?.password || "");
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: "Invalid or expired password reset token." });
    }
    const complexityError = validateStrongPassword(password);
    if (complexityError) {
      return res.status(400).json({ success: false, message: complexityError });
    }

    const newHash = await passwordHash(password);
    const tokenHash = hashToken(token);
    const client = await pool.connect();
    let invalidToken = false;
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `SELECT t.id, t.member_user_id
         FROM member_password_reset_tokens t
         JOIN member_users u ON u.id = t.member_user_id
         WHERE t.token_hash = $1
           AND t.used_at IS NULL
           AND t.expires_at > NOW()
           AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
         FOR UPDATE OF t`,
        [tokenHash]
      );
      if (!result.rowCount) {
        invalidToken = true;
        await client.query("ROLLBACK");
      } else {
        const memberUserId = result.rows[0].member_user_id;
        await client.query(
          "UPDATE member_password_reset_tokens SET used_at = NOW() WHERE id = $1",
          [result.rows[0].id]
        );
        await client.query(
          "UPDATE member_users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
          [newHash, memberUserId]
        );
        await client.query("DELETE FROM member_sessions WHERE member_user_id = $1", [memberUserId]);
        await client.query("COMMIT");
      }
    } catch (txError) {
      await client.query("ROLLBACK").catch(() => {});
      throw txError;
    } finally {
      client.release();
    }

    if (invalidToken) {
      return res.status(400).json({
        success: false,
        message: "This password reset link is invalid or has expired. Please request a new one.",
      });
    }

    res.json({
      success: true,
      message: "Your member password has been updated. You can now sign in with your new password.",
    });
  } catch (error) {
    next(error);
  }
}


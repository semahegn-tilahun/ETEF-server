import crypto from "node:crypto";
import { query } from "../config/db.js";
import { passwordHash, passwordVerify } from "../auth.js";
import { isValidEmail, cleanString } from "../utils.js";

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
      `SELECT id, status, organization_name, submitted_at,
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
      `SELECT id, status, organization_name, transport_sector, region, city, member_count, vehicle_count, submitted_at, form_data,
              CASE WHEN submitted_at IS NULL THEN NULL ELSE 'ETEF-'||EXTRACT(YEAR FROM submitted_at)::int||'-'||RIGHT(REPLACE(id::text,'-',''),6) END AS reference
       FROM membership_applications
       WHERE user_id = $1 OR LOWER(email) = $2
       ORDER BY submitted_at DESC LIMIT 1`,
      [member.id, member.email]
    );

    const application = appResult.rowCount ? appResult.rows[0] : null;

    res.json({
      success: true,
      user: member,
      application,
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
          phone: "+251 11 471 7787",
          email: "ethtransfed@gmail.com",
        },
      },
    });
  } catch (error) {
    next(error);
  }
}


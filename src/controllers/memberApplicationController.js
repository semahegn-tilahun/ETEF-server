import fs from "node:fs/promises";
import path from "node:path";
import { pool } from "../config/db.js";
import { membershipPrivateDir } from "../middleware/membershipUpload.js";
import { cleanString, isValidEmail, positiveInt } from "../utils.js";

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

async function removeUploadedFiles(files = []) {
  await Promise.all(files.filter(Boolean).map((file) => fs.unlink(file.path).catch(() => {})));
}

async function verifyImage(file, kind) {
  if (!file?.path) return false;
  const handle = await fs.open(file.path, "r");
  try {
    const bytes = Buffer.alloc(12);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    const head = bytes.subarray(0, bytesRead);
    const isPng = head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isWebp = head.length >= 12 && head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP";
    const isPdf = head.length >= 4 && head.toString("ascii", 0, 4) === "%PDF";
    if (kind === "tradeLicense") return isPng || isJpeg || isWebp || isPdf;
    return isPng || isJpeg || isWebp;
  } finally {
    await handle.close();
  }
}

export async function submitMemberApplication(req, res, next) {
  const tradeLicenseFile = req.files?.tradeLicense?.[0] || null;
  const uploaded = [req.files?.signature?.[0], req.files?.seal?.[0], tradeLicenseFile].filter(Boolean);
  let client;
  try {
    if (!req.files?.signature?.[0] || !req.files?.seal?.[0]) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "A digital signature (drawn or uploaded image) and the organization's official seal are required.");
    }

    const signatureFile = req.files.signature[0];
    const sealFile = req.files.seal[0];
    const [validSignature, validSeal, validTradeLicense] = await Promise.all([
      verifyImage(signatureFile, "signature"),
      verifyImage(sealFile, "seal"),
      tradeLicenseFile ? verifyImage(tradeLicenseFile, "tradeLicense") : Promise.resolve(true),
    ]);
    if (!validSignature || !validSeal || !validTradeLicense) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "One or more uploaded documents (signature, seal, or trade license) are not valid supported files.");
    }

    let data;
    try {
      data = JSON.parse(String(req.body?.application || "{}"));
    } catch {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Application details could not be read. Please review the form and try again.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Invalid application details.");
    }

    const organizationName = cleanString(data.organizationName, 255);
    const email = cleanString(data.email, 255).toLowerCase();
    const phone = cleanString(data.phone, 50);
    const region = cleanString(data.region, 120);
    const city = cleanString(data.city, 120);
    const address = cleanString(data.address, 2000);
    const generalManagerName = cleanString(data.generalManagerName, 180);
    const generalManagerPhone = cleanString(data.generalManagerPhone, 50);
    const sectors = Array.isArray(data.sectors)
      ? data.sectors.map((item) => cleanString(item, 100)).filter(Boolean).slice(0, 20)
      : [];

    if (!organizationName || !email || !phone || !region || !city || !address || !generalManagerName || !generalManagerPhone || !sectors.length) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Complete all required organization, address, transport, and manager fields before submitting.");
    }
    if (!isValidEmail(email)) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Please enter a valid organization email address.");
    }
    if (data.declarationAccepted !== true) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "You must accept the declaration before submitting the application.");
    }

    const normalizedData = {
      ...data,
      organizationName,
      email,
      phone,
      sectors,
      boardMembers: Array.isArray(data.boardMembers) ? data.boardMembers.slice(0, 7).map((member) => ({
        name: cleanString(member?.name, 180),
        role: cleanString(member?.role, 120),
        phone: cleanString(member?.phone, 50),
      })).filter((member) => member.name) : [],
      generalManager: {
        name: generalManagerName,
        phone: generalManagerPhone,
        altPhone: cleanString(data.generalManagerAltPhone, 50),
        email: cleanString(data.generalManagerEmail, 255),
      },
      representative: {
        name: cleanString(data.representativeName, 180),
        phone: cleanString(data.representativePhone, 50),
        altPhone: cleanString(data.representativeAltPhone, 50),
        email: cleanString(data.representativeEmail, 255),
      },
      signatoryName: cleanString(data.signatoryName, 180),
      applicationDate: cleanString(data.applicationDate, 40),
      landmark: cleanString(data.landmark, 500),
      commercialRegNo: cleanString(data.commercialRegNo, 120),
      signatureMode: cleanString(data.signatureMode, 24) || "draw",
      tradeLicenseName: cleanString(data.tradeLicenseName || tradeLicenseFile?.originalname, 255),
    };

    client = await pool.connect();
    await client.query("BEGIN");
    // Lock the member account row so parallel submit requests cannot create duplicates.
    await client.query("SELECT id FROM member_users WHERE id=$1 FOR UPDATE", [req.member.id]);
    const previous = await client.query(
      `SELECT status FROM membership_applications WHERE user_id=$1 OR LOWER(email)=LOWER($2)
       ORDER BY submitted_at DESC LIMIT 1`,
      [req.member.id, email],
    );
    if (previous.rowCount && ["PENDING", "REVIEW", "APPROVED"].includes(String(previous.rows[0].status).toUpperCase())) {
      await client.query("ROLLBACK");
      await removeUploadedFiles(uploaded);
      return fail(res, 409, "An application is already being processed for this account. Please check your Member Portal for its status.");
    }

    const inserted = await client.query(
      `INSERT INTO membership_applications (
        organization_name, organization_type, transport_sector, region, city, sub_city,
        woreda, office_address, phone, email, member_count, vehicle_count,
        general_manager_name, general_manager_phone, general_manager_email,
        federation_representative_name, federation_representative_phone,
        status, user_id, form_data, signature_path, seal_path, trade_license_path
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
        'PENDING',$18,$19::jsonb,$20,$21,$22
      ) RETURNING id, submitted_at`,
      [
        organizationName,
        cleanString(data.organizationType, 100) || null,
        sectors.join(", ").slice(0, 100),
        region,
        city,
        cleanString(data.subCity, 120) || null,
        cleanString(data.woreda, 120) || null,
        address,
        phone,
        email,
        Math.min(positiveInt(data.members), 1000000),
        Math.min(positiveInt(data.vehicles), 1000000),
        generalManagerName,
        generalManagerPhone,
        cleanString(data.generalManagerEmail, 255) || null,
        cleanString(data.representativeName, 180) || null,
        cleanString(data.representativePhone, 50) || null,
        req.member.id,
        JSON.stringify(normalizedData),
        path.basename(signatureFile.filename),
        path.basename(sealFile.filename),
        tradeLicenseFile ? path.basename(tradeLicenseFile.filename) : null,
      ],
    );

    const row = inserted.rows[0];
    const reference = `ETEF-${new Date(row.submitted_at).getFullYear()}-${row.id.replaceAll("-", "").slice(-6).toUpperCase()}`;

    // Notify Admin console and Member portal inside the same transaction
    await client.query(
      `INSERT INTO portal_notifications (audience, member_user_id, application_id, category, status_code, title_en, title_am, message_en, message_am)
       VALUES
         ('ADMIN', NULL, $1, 'Memberships', 'PENDING', $2, $3, $4, $5),
         ('MEMBER', $6, $1, 'Memberships', 'PENDING', $7, $8, $9, $10)`,
      [
        row.id,
        `New Application: ${organizationName}`,
        `አዲስ ማመልከቻ፦ ${organizationName}`,
        `${organizationName} (${reference}) submitted a new membership application for board review.`,
        `${organizationName} (${reference}) አዲስ የአባልነት ማመልከቻ ለቦርድ ግምገማ አስገብቷል።`,
        req.member.id,
        `Application Submitted (${reference})`,
        `ማመልከቻ ቀርቧል (${reference})`,
        `Your application for ${organizationName} has been dispatched to the ETEF Secretariat.`,
        `የ${organizationName} የአባልነት ማመልከቻዎ ለኢትራአፌ ጽሕፈት ቤት በተሳካ ሁኔታ ተልኳል።`,
      ]
    ).catch(() => {});

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      id: row.id,
      reference,
      submittedAt: row.submitted_at,
      notification: { emailConfigured: false, emailSent: false, adminNotified: true },
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    await removeUploadedFiles(uploaded);
    return next(error);
  } finally {
    client?.release();
  }
}

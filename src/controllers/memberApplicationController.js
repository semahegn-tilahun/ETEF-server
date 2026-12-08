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
    if (kind === "tradeLicense" || kind === "paymentProof") return isPng || isJpeg || isWebp || isPdf;
    return isPng || isJpeg || isWebp;
  } finally {
    await handle.close();
  }
}

async function parseAndValidateApplication(req, uploaded, { requireAllFiles = true } = {}) {
  const signatureFile = req.files?.signature?.[0] || null;
  const sealFile = req.files?.seal?.[0] || null;
  const tradeLicenseFile = req.files?.tradeLicense?.[0] || null;
  const paymentProofFile = req.files?.paymentProof?.[0] || null;

  if (requireAllFiles) {
    if (!signatureFile || !sealFile) {
      return { error: [400, "A digital signature (drawn or uploaded image) and the organization's official seal are required."] };
    }
    if (!paymentProofFile) {
      return { error: [400, "Please attach your membership payment proof image or photo before submitting."] };
    }
    if (!tradeLicenseFile) {
      return { error: [400, "Please upload your valid Trade License before submitting."] };
    }
  }

  const [validSignature, validSeal, validTradeLicense, validPaymentProof] = await Promise.all([
    signatureFile ? verifyImage(signatureFile, "signature") : Promise.resolve(true),
    sealFile ? verifyImage(sealFile, "seal") : Promise.resolve(true),
    tradeLicenseFile ? verifyImage(tradeLicenseFile, "tradeLicense") : Promise.resolve(true),
    paymentProofFile ? verifyImage(paymentProofFile, "paymentProof") : Promise.resolve(true),
  ]);
  if (!validSignature || !validSeal || !validTradeLicense || !validPaymentProof) {
    return { error: [400, "One or more uploaded documents (signature, seal, trade license, or payment proof) are not valid supported files."] };
  }

  let data;
  try {
    data = JSON.parse(String(req.body?.application || "{}"));
  } catch {
    return { error: [400, "Application details could not be read. Please review the form and try again."] };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { error: [400, "Invalid application details."] };
  }

  const accountOrgName = cleanString(req.member?.organizationName, 255);
  const accountEmail = cleanString(req.member?.email, 255).toLowerCase();
  const organizationName = accountOrgName || cleanString(data.organizationName, 255);
  const email = accountEmail || cleanString(data.email, 255).toLowerCase();
  const phone = cleanString(data.phone, 50);
  const region = cleanString(data.region, 120);
  const city = cleanString(data.city, 120);
  const subCity = cleanString(data.subCity, 120);
  const woreda = cleanString(data.woreda, 120);
  const address = cleanString(data.address, 2000);
  const membersCount = positiveInt(data.members, 0);
  const vehiclesCount = positiveInt(data.vehicles, 0);
  const generalManagerName = cleanString(data.generalManagerName, 180);
  const generalManagerPhone = cleanString(data.generalManagerPhone, 50);
  const representativeName = cleanString(data.representativeName, 180);
  const representativePhone = cleanString(data.representativePhone, 50);
  const signatoryName = cleanString(data.signatoryName, 180);
  const applicationDate = cleanString(data.applicationDate, 40);
  const paymentChannel = cleanString(data.paymentChannel, 120);
  const paymentReference = cleanString(data.paymentReference, 160);
  const paymentAmount = cleanString(data.paymentAmount, 64) || "ETB 2,500.00";
  const sectorOther = cleanString(data.sectorOther, 200);
  const sectors = Array.isArray(data.sectors)
    ? data.sectors.map((item) => cleanString(item, 150)).filter(Boolean).slice(0, 20)
    : [];
  const boardMembers = Array.isArray(data.boardMembers)
    ? data.boardMembers
        .slice(0, 7)
        .map((member, idx) => ({
          index: cleanString(member?.index, 12) || `4.${idx + 1}`,
          name: cleanString(member?.name, 180),
          role: cleanString(member?.role, 120),
          phone: cleanString(member?.phone, 50),
        }))
        .filter((member) => member.name || member.role || member.phone)
    : [];

  if (
    !organizationName ||
    !email ||
    !phone ||
    !region ||
    !city ||
    !subCity ||
    !woreda ||
    !address ||
    membersCount < 1 ||
    vehiclesCount < 1 ||
    !generalManagerName ||
    !generalManagerPhone ||
    !representativeName ||
    !representativePhone ||
    !signatoryName ||
    !applicationDate ||
    !sectors.length ||
    boardMembers.length < 1 ||
    !boardMembers[0].name ||
    !boardMembers[0].role ||
    !boardMembers[0].phone
  ) {
    return { error: [400, "Complete all required organization, address, sector, scale, board of directors, manager, representative, and signatory fields before submitting."] };
  }
  if (!paymentChannel || !paymentReference) {
    return { error: [400, "Please select a payment channel and enter your payment transaction reference before submitting."] };
  }
  if (!isValidEmail(email)) {
    return { error: [400, "Please enter a valid organization email address."] };
  }
  if (data.declarationAccepted !== true) {
    return { error: [400, "You must accept the declaration before submitting the application."] };
  }

  const normalizedData = {
    ...data,
    organizationName,
    email,
    phone,
    subCity,
    woreda,
    sectors,
    sectorOther,
    members: Math.min(membersCount, 1000000),
    vehicles: Math.min(vehiclesCount, 1000000),
    boardMembers,
    generalManager: {
      name: generalManagerName,
      phone: generalManagerPhone,
      altPhone: cleanString(data.generalManagerAltPhone, 50),
      email: cleanString(data.generalManagerEmail, 255),
    },
    representative: {
      name: representativeName,
      phone: representativePhone,
      altPhone: cleanString(data.representativeAltPhone, 50),
      email: cleanString(data.representativeEmail, 255),
    },
    signatoryName,
    applicationDate,
    landmark: cleanString(data.landmark, 500),
    commercialRegNo: cleanString(data.commercialRegNo, 120),
    registeredOrganizationName: organizationName,
    registeredOrganizationEmail: email,
    signatureMode: cleanString(data.signatureMode, 24) || "draw",
    tradeLicenseName: cleanString(data.tradeLicenseName || tradeLicenseFile?.originalname, 255),
    paymentChannel,
    paymentReference,
    paymentAmount,
    paymentProofName: cleanString(data.paymentProofName || paymentProofFile?.originalname, 255),
  };

  return {
    parsed: {
      accountOrgName,
      organizationName,
      email,
      phone,
      region,
      city,
      subCity,
      woreda,
      address,
      membersCount,
      vehiclesCount,
      generalManagerName,
      generalManagerPhone,
      representativeName,
      representativePhone,
      paymentChannel,
      paymentReference,
      paymentAmount,
      sectors,
      data,
      normalizedData,
      signatureFile,
      sealFile,
      tradeLicenseFile,
      paymentProofFile,
    },
  };
}

export async function submitMemberApplication(req, res, next) {
  const uploaded = [
    req.files?.signature?.[0],
    req.files?.seal?.[0],
    req.files?.tradeLicense?.[0],
    req.files?.paymentProof?.[0],
  ].filter(Boolean);
  let client;
  try {
    const check = await parseAndValidateApplication(req, uploaded, { requireAllFiles: true });
    if (check.error) {
      await removeUploadedFiles(uploaded);
      return fail(res, check.error[0], check.error[1]);
    }
    const {
      accountOrgName, organizationName, email, phone, region, city, subCity, woreda, address,
      membersCount, vehiclesCount, generalManagerName, generalManagerPhone,
      representativeName, representativePhone, paymentChannel, paymentReference, paymentAmount,
      sectors, data, normalizedData, signatureFile, sealFile, tradeLicenseFile, paymentProofFile,
    } = check.parsed;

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

    // Ensure member_users organization_name is synced if previously blank
    if (!accountOrgName && organizationName) {
      await client.query("UPDATE member_users SET organization_name = $1, updated_at = NOW() WHERE id = $2", [organizationName, req.member.id]);
    }

    const inserted = await client.query(
      `INSERT INTO membership_applications (
        organization_name, organization_type, transport_sector, region, city, sub_city,
        woreda, office_address, phone, email, member_count, vehicle_count,
        general_manager_name, general_manager_phone, general_manager_email,
        federation_representative_name, federation_representative_phone,
        status, user_id, form_data, signature_path, seal_path, trade_license_path,
        payment_channel, payment_reference, payment_amount, payment_proof_path
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
        'PENDING',$18,$19::jsonb,$20,$21,$22,$23,$24,$25,$26
      ) RETURNING id, submitted_at`,
      [
        organizationName,
        cleanString(data.organizationType, 100) || null,
        sectors.join(", ").slice(0, 100),
        region,
        city,
        cleanString(data.subCity, 120) || subCity || null,
        cleanString(data.woreda, 120) || woreda || null,
        address,
        phone,
        email,
        Math.min(membersCount, 1000000),
        Math.min(vehiclesCount, 1000000),
        generalManagerName,
        generalManagerPhone,
        cleanString(data.generalManagerEmail, 255) || null,
        representativeName,
        representativePhone,
        req.member.id,
        JSON.stringify(normalizedData),
        path.basename(signatureFile.filename),
        path.basename(sealFile.filename),
        tradeLicenseFile ? path.basename(tradeLicenseFile.filename) : null,
        paymentChannel,
        paymentReference,
        paymentAmount,
        paymentProofFile ? path.basename(paymentProofFile.filename) : null,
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
        `New Application & Payment Proof: ${organizationName}`,
        `አዲስ ማመልከቻ እና የክፍያ ማስረጃ፦ ${organizationName}`,
        `${organizationName} (${reference}) submitted a membership dossier with payment via ${paymentChannel} (Ref: ${paymentReference}).`,
        `${organizationName} (${reference}) የአባልነት ማመልከቻ እና በ${paymentChannel} የክፍያ ማስረጃ (Ref: ${paymentReference}) አስገብቷል።`,
        req.member.id,
        `Application & Payment Submitted (${reference})`,
        `ማመልከቻና ክፍያ ቀርቧል (${reference})`,
        `Your application and payment proof (${paymentChannel} · ${paymentReference}) for ${organizationName} were dispatched to ETEF.`,
        `የ${organizationName} የአባልነት ማመልከቻዎ እና የክፍያ ማስረጃዎ (${paymentChannel} · ${paymentReference}) ለኢትራአፌ ጽሕፈት ቤት በተሳካ ሁኔታ ተልኳል።`,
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

export async function updateMemberApplication(req, res, next) {
  const uploaded = [
    req.files?.signature?.[0],
    req.files?.seal?.[0],
    req.files?.tradeLicense?.[0],
    req.files?.paymentProof?.[0],
  ].filter(Boolean);
  let client;
  try {
    const check = await parseAndValidateApplication(req, uploaded, { requireAllFiles: false });
    if (check.error) {
      await removeUploadedFiles(uploaded);
      return fail(res, check.error[0], check.error[1]);
    }
    const {
      organizationName, email, phone, region, city, subCity, woreda, address,
      membersCount, vehiclesCount, generalManagerName, generalManagerPhone,
      representativeName, representativePhone, paymentChannel, paymentReference, paymentAmount,
      sectors, data, normalizedData, signatureFile, sealFile, tradeLicenseFile, paymentProofFile,
    } = check.parsed;

    const appId = cleanString(req.params?.id, 120);
    if (!appId) {
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Application ID is required.");
    }

    client = await pool.connect();
    await client.query("BEGIN");
    const existingRes = await client.query(
      `SELECT id, status, signature_path, seal_path, trade_license_path, payment_proof_path, form_data, submitted_at
       FROM membership_applications
       WHERE id = $1 AND (user_id = $2 OR LOWER(email) = LOWER($3))
       FOR UPDATE`,
      [appId, req.member.id, email]
    );
    if (!existingRes.rowCount) {
      await client.query("ROLLBACK");
      await removeUploadedFiles(uploaded);
      return fail(res, 404, "Membership application not found for this account.");
    }

    const existing = existingRes.rows[0];
    const currentStatus = String(existing.status || "").toUpperCase();
    if (!["PENDING", "REVISION", "REJECTED"].includes(currentStatus)) {
      await client.query("ROLLBACK");
      await removeUploadedFiles(uploaded);
      return fail(res, 409, "Applications currently under board review or already approved cannot be edited.");
    }

    const nextSigPath = signatureFile ? path.basename(signatureFile.filename) : existing.signature_path;
    const nextSealPath = sealFile ? path.basename(sealFile.filename) : existing.seal_path;
    const nextLicensePath = tradeLicenseFile ? path.basename(tradeLicenseFile.filename) : existing.trade_license_path;
    const nextProofPath = paymentProofFile ? path.basename(paymentProofFile.filename) : existing.payment_proof_path;

    if (!nextSigPath || !nextSealPath || !nextLicensePath || !nextProofPath) {
      await client.query("ROLLBACK");
      await removeUploadedFiles(uploaded);
      return fail(res, 400, "Missing required attachment. Please upload any missing documents before saving.");
    }

    const prevFormData = existing.form_data || {};
    const mergedFormData = {
      ...normalizedData,
      tradeLicenseName: cleanString(data.tradeLicenseName || tradeLicenseFile?.originalname || prevFormData.tradeLicenseName, 255),
      paymentProofName: cleanString(data.paymentProofName || paymentProofFile?.originalname || prevFormData.paymentProofName, 255),
      lastEditedAt: new Date().toISOString(),
    };

    const updated = await client.query(
      `UPDATE membership_applications SET
        organization_name = $1,
        organization_type = $2,
        transport_sector = $3,
        region = $4,
        city = $5,
        sub_city = $6,
        woreda = $7,
        office_address = $8,
        phone = $9,
        email = $10,
        member_count = $11,
        vehicle_count = $12,
        general_manager_name = $13,
        general_manager_phone = $14,
        general_manager_email = $15,
        federation_representative_name = $16,
        federation_representative_phone = $17,
        status = 'PENDING',
        review_note = NULL,
        form_data = $18::jsonb,
        signature_path = $19,
        seal_path = $20,
        trade_license_path = $21,
        payment_channel = $22,
        payment_reference = $23,
        payment_amount = $24,
        payment_proof_path = $25
       WHERE id = $26
       RETURNING id, submitted_at`,
      [
        organizationName,
        cleanString(data.organizationType, 100) || null,
        sectors.join(", ").slice(0, 100),
        region,
        city,
        cleanString(data.subCity, 120) || subCity || null,
        cleanString(data.woreda, 120) || woreda || null,
        address,
        phone,
        email,
        Math.min(membersCount, 1000000),
        Math.min(vehiclesCount, 1000000),
        generalManagerName,
        generalManagerPhone,
        cleanString(data.generalManagerEmail, 255) || null,
        representativeName,
        representativePhone,
        JSON.stringify(mergedFormData),
        nextSigPath,
        nextSealPath,
        nextLicensePath,
        paymentChannel,
        paymentReference,
        paymentAmount,
        nextProofPath,
        existing.id,
      ]
    );

    const row = updated.rows[0];
    const reference = `ETEF-${new Date(row.submitted_at).getFullYear()}-${row.id.replaceAll("-", "").slice(-6).toUpperCase()}`;

    await client.query(
      `INSERT INTO portal_notifications (audience, member_user_id, application_id, category, status_code, title_en, title_am, message_en, message_am)
       VALUES
         ('ADMIN', NULL, $1, 'Memberships', 'PENDING', $2, $3, $4, $5),
         ('MEMBER', $6, $1, 'Memberships', 'PENDING', $7, $8, $9, $10)`,
      [
        row.id,
        currentStatus === "REVISION" ? `Revised Application Submitted: ${organizationName}` : `Application Updated: ${organizationName}`,
        currentStatus === "REVISION" ? `የተሻሻለ ማመልከቻ ቀርቧል፦ ${organizationName}` : `ማመልከቻ ተስተካክሏል፦ ${organizationName}`,
        `${organizationName} (${reference}) updated and resubmitted their membership application for review.`,
        `${organizationName} (${reference}) የአባልነት ማመልከቻውን አስተካክሎ ለግምገማ እንደገና አስገብቷል።`,
        req.member.id,
        `Application Updated (${reference})`,
        `ማመልከቻው ተስተካክሏል (${reference})`,
        `Your corrections for ${organizationName} (${reference}) have been saved and queued for ETEF review.`,
        `የ${organizationName} (${reference}) ማመልከቻ ማስተካከያዎ ተቀምጦ ለኢትራአፌ ግምገማ ተልኳል።`,
      ]
    ).catch(() => {});

    await client.query("COMMIT");

    const oldPathsToRemove = [
      signatureFile && existing.signature_path ? path.join(membershipPrivateDir, existing.signature_path) : null,
      sealFile && existing.seal_path ? path.join(membershipPrivateDir, existing.seal_path) : null,
      tradeLicenseFile && existing.trade_license_path ? path.join(membershipPrivateDir, existing.trade_license_path) : null,
      paymentProofFile && existing.payment_proof_path ? path.join(membershipPrivateDir, existing.payment_proof_path) : null,
    ].filter(Boolean);
    await Promise.all(oldPathsToRemove.map((p) => fs.unlink(p).catch(() => {})));

    return res.json({
      success: true,
      id: row.id,
      reference,
      submittedAt: row.submitted_at,
      updated: true,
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

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import env from "../config/env.js";

const privateRoot = path.resolve(env.privateUploadDir);

export async function ensurePrivateMembershipDirectory() {
  const membershipRoot = path.join(privateRoot, "membership");
  await fs.mkdir(membershipRoot, { recursive: true, mode: 0o700 });
  await fs.chmod(privateRoot, 0o700).catch(() => {});
  await fs.chmod(membershipRoot, 0o700).catch(() => {});
}

function imageExtension(file, kind) {
  const buffer = file?.buffer;
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp = buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (kind === "signature") return isPng ? "png" : null;
  if (isPng) return "png";
  if (isJpeg) return "jpg";
  if (isWebp) return "webp";
  return null;
}

export async function saveMembershipImage(file, kind) {
  const extension = imageExtension(file, kind);
  if (!extension) {
    const label = kind === "signature" ? "PNG digital signature" : "PNG, JPG, or WebP seal image";
    const error = new Error(`Invalid ${kind} image. Upload a valid ${label}.`);
    error.status = 400;
    error.expose = true;
    throw error;
  }

  const filename = `${crypto.randomUUID()}-${kind}.${extension}`;
  const relativePath = path.posix.join("membership", filename);
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) {
    throw new Error("Invalid membership file path.");
  }
  await fs.writeFile(destination, file.buffer, { flag: "wx", mode: 0o600 });
  return relativePath;
}

export async function removeMembershipImage(relativePath) {
  if (!relativePath) return;
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) return;
  await fs.unlink(destination).catch(() => {});
}

export async function readMembershipImage(relativePath) {
  if (!relativePath) return null;
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) return null;
  return fs.readFile(destination);
}

export function membershipImagePath(relativePath) {
  if (!relativePath) return null;
  const destination = path.resolve(privateRoot, relativePath);
  return destination.startsWith(`${privateRoot}${path.sep}`) ? destination : null;
}

// src/controllers/memberAuthController.js
const crypto = require('crypto');
const db = require('../config/db');
const { sendMembershipApprovalEmail } = require('../services/email');

// 1. አዲስ የአባልነት ማመልከቻ ከፊርማና ማህተም ጋር መቀበያ
exports.submitApplication = async (req, res, next) => {
  try {
    const {
      company_name_am,
      company_name_en,
      representative_name,
      representative_title,
      email,
      phone,
      region,
      city,
      sub_city,
      woreda,
      house_number,
      po_box,
      transport_sector,
      total_vehicles,
      total_employees,
      establishment_year,
      board_members,
      signature_data,
      stamp_data,
    } = req.body;

    if (!company_name_am || !representative_name || !email || !phone || !signature_data || !stamp_data) {
      return res.status(400).json({
        error: 'እባክዎ ሁሉንም አስፈላጊ መረጃዎች፣ ዲጂታል ፊርማ እና የድርጅት ማህተም ያስገቡ።',
      });
    }

    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    const application_number = `ETEF-${new Date().getFullYear()}-${randomSuffix}`;
    const download_token = crypto.randomBytes(32).toString('hex');

    const [result] = await db.execute(
      `INSERT INTO membership_applications (
        application_number, company_name_am, company_name_en,
        representative_name, representative_title, email, phone,
        region, city, sub_city, woreda, house_number, po_box,
        transport_sector, total_vehicles, total_employees, establishment_year,
        board_members_json, signature_data, stamp_image_path, download_token, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      [
        application_number,
        company_name_am,
        company_name_en || '',
        representative_name,
        representative_title || '',
        email,
        phone,
        region,
        city,
        sub_city || '',
        woreda || '',
        house_number || '',
        po_box || '',
        transport_sector,
        Number(total_vehicles) || 1,
        Number(total_employees) || 1,
        establishment_year || '',
        JSON.stringify(board_members || []),
        signature_data,
        stamp_data,
        download_token,
      ]
    );

    res.status(201).json({
      message: 'የአባልነት ማመልከቻዎ በተሳካ ሁኔታ ተልኳል። በአድሚን ሲረጋገጥ በኢሜይል ይገለጽልዎታል።',
      applicationId: result.insertId,
      applicationNumber: application_number,
      status: 'PENDING',
      downloadToken: download_token,
    });
  } catch (err) {
    next(err);
  }
};

// 2. ለአድሚን፦ ሁሉንም ማመልከቻዎች መፈለጊያና ማሳያ
exports.listApplicationsAdmin = async (req, res, next) => {
  try {
    const { search = '', status = '' } = req.query;
    let query = `SELECT * FROM membership_applications WHERE 1=1`;
    const params = [];

    if (status) {
      query += ` AND status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (company_name_am LIKE ? OR application_number LIKE ? OR email LIKE ? OR phone LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    query += ` ORDER BY created_at DESC`;
    const [rows] = await db.execute(query, params);
    res.json({ applications: rows });
  } catch (err) {
    next(err);
  }
};

// 3. ለአድሚን፦ ማመልከቻ ማጽደቂያ (Approve/Reject) እና የኢሜይል ማረጋገጫ መላኪያ
exports.updateApplicationStatusAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, admin_notes } = req.body;

    const allowedStatuses = ['PENDING', 'REVIEW', 'APPROVED', 'REJECTED'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'ትክክለኛ ያልሆነ የማመልከቻ ሁኔታ።' });
    }

    const [rows] = await db.execute(`SELECT * FROM membership_applications WHERE id = ?`, [id]);
    if (!rows.length) {
      return res.status(404).json({ error: 'ማመልከቻው አልተገኘም።' });
    }

    const application = rows[0];

    await db.execute(
      `UPDATE membership_applications 
       SET status = ?, admin_notes = ?, reviewed_at = NOW() 
       WHERE id = ?`,
      [status, admin_notes || null, id]
    );

    // አድሚኑ APPROVED ካደረገው ለተመዝጋቢው ኢሜይል ከA4 ሰነድ ሊንክ ጋር ይላካል
    if (status === 'APPROVED') {
      const publicBaseUrl = process.env.FRONTEND_URL || 'https://etef.org.et';
      const downloadUrl = `${publicBaseUrl}/membership/certificate/${application.download_token}`;

      await sendMembershipApprovalEmail({
        toEmail: application.email,
        companyName: application.company_name_am,
        representativeName: application.representative_name,
        applicationNumber: application.application_number,
        downloadUrl,
      });
    }

    res.json({
      message: status === 'APPROVED'
        ? 'ማመልከቻው ጸድቆ የማረጋገጫ ኢሜይል ለአባሉ ተልኳል።'
        : 'የማመልከቻው ሁኔታ ተቀይሯል።',
      status,
    });
  } catch (err) {
    next(err);
  }
};

// 4. የተረጋገጠ ሰነድ በToken ማውረጃ (ለተመዝጋቢው ኢሜይል ሊንክ)
exports.getApplicationByToken = async (req, res, next) => {
  try {
    const { token } = req.params;
    const [rows] = await db.execute(
      `SELECT * FROM membership_applications WHERE download_token = ?`,
      [token]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'ሰነዱ አልተገኘም።' });
    }

    res.json({ application: rows[0] });
  } catch (err) {
    next(err);
  }
};
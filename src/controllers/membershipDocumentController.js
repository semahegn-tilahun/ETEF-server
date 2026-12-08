import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { query } from "../config/db.js";
import { membershipPrivateDir } from "../middleware/membershipUpload.js";

const esc = (value) => String(value ?? "—").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function imageData(filename) {
  if (!filename) return "";
  const safeName = path.basename(String(filename));
  const fullPath = path.join(membershipPrivateDir, safeName);
  const bytes = await fs.readFile(fullPath).catch(() => null);
  if (!bytes) return "";
  const ext = path.extname(safeName).toLowerCase();
  if (ext === ".pdf") return "";
  const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

async function sendApplicationFile(res, filename) {
  if (!filename) return res.status(404).json({ success: false, message: "File not attached." });
  const safeName = path.basename(String(filename));
  const fullPath = path.join(membershipPrivateDir, safeName);
  const bytes = await fs.readFile(fullPath).catch(() => null);
  if (!bytes) return res.status(404).json({ success: false, message: "Stored file could not be found." });
  const ext = path.extname(safeName).toLowerCase();
  const mime =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/jpeg";
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.type(mime).send(bytes);
}

function row(label, value) {
  return `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>`;
}

function setPrivateDocumentHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  // The generated A4 page is self-contained (inline CSS/print handler and data-URI images only).
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; script-src-attr 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
}

async function renderDocument(app) {
  const data = typeof app.form_data === "string" ? JSON.parse(app.form_data || "{}") : (app.form_data || {});
  const board = Array.isArray(data.boardMembers) ? data.boardMembers : [];
  const [signature, seal, paymentProof] = await Promise.all([
    imageData(app.signature_path),
    imageData(app.seal_path),
    imageData(app.payment_proof_path),
  ]);
  const boardRows = board.map((member, index) => `<tr><td>${esc(member.index || index + 1)}</td><td>${esc(member.name)}</td><td>${esc(member.role)}</td><td>${esc(member.phone)}</td></tr>`).join("");
  const addressParts = [app.region, app.city, app.sub_city, app.woreda, app.office_address, data.landmark && data.landmark !== app.office_address ? data.landmark : ""].filter(Boolean);
  const address = addressParts.join(", ");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(app.organization_name)} - ETEF Membership Application</title>
  <style>
  @page{size:A4 portrait;margin:5mm}*{box-sizing:border-box}body{font-family:Arial,"Noto Sans Ethiopic",sans-serif;color:#172033;font-size:7pt;line-height:1.12;margin:0}.toolbar{position:sticky;top:0;background:#eff6ff;padding:10px;text-align:center;border-bottom:1px solid #bfdbfe}.toolbar button{background:#0b63c5;color:#fff;border:0;border-radius:24px;padding:10px 20px;font-weight:700;cursor:pointer}.sheet{max-width:210mm;margin:0 auto;padding:2mm 0}.masthead{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #0b63c5;padding-bottom:12px;margin-bottom:16px}.masthead h1{font-size:14pt;margin:0;color:#0b63c5}.masthead p{margin:4px 0 0;color:#526174;font-size:9pt}.ref{text-align:right;font-size:7.5pt}.ref strong{display:block;color:#0b63c5;font-size:10pt}.section{margin:5px 0 3px;color:#0b63c5;font-size:10pt;text-transform:uppercase;letter-spacing:.04em}table{width:100%;border-collapse:collapse;margin:0 0 6px}th,td{border:1px solid #d7dee8;padding:2px 4px;text-align:left;vertical-align:top}th{width:31%;background:#f3f6fa;font-weight:700}thead th{background:#eaf2fc;color:#174d83}thead th:first-child{width:8%}.declaration{border:1px solid #d7dee8;padding:4px;margin:5px 0}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.signatureBox{border:1px solid #d7dee8;padding:6px;min-height:54px}.signatureBox img{max-width:100%;max-height:48px;object-fit:contain;display:block;margin:6px auto}.signatureBox strong{display:block;border-top:1px solid #9aa6b2;padding-top:5px;font-size:9pt}.foot{border-top:1px solid #d7dee8;margin-top:7px;padding-top:4px;color:#64748b;font-size:8pt;display:flex;justify-content:space-between}.status{display:inline-block;background:#fff7ed;color:#9a3412;padding:3px 7px;border-radius:4px;font-weight:700;font-size:8pt}@media print{.toolbar{display:none}.sheet{padding:0;max-width:none}body{font-size:7pt}th,td{padding:3px 4px;break-inside:avoid}table,.signatures,.declaration{break-inside:avoid}}
  </style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF (A4)</button><span style="margin-left:12px;font-size:12px;color:#334155">Choose “Save as PDF” in your print dialog.</span></div><main class="sheet">
  <header class="masthead"><div><h1>ETHIOPIAN TRANSPORT EMPLOYERS FEDERATION</h1><p>Membership Registration Application</p><p>የኢትዮጵያ ትራንስፖርት አሠሪዎች ፌዴሬሽን</p></div><div class="ref"><strong>${esc(app.reference || "ETEF APPLICATION")}</strong><span class="status">${esc(app.status || "PENDING")}</span><br><span>${esc(new Date(app.submitted_at).toLocaleDateString())}</span></div></header>
  <h2 class="section">1. Sector information / የድርጅት መረጃ</h2><table>${row("Organisation name", app.organization_name)}${row("Commercial reg no", data.commercialRegNo || "—")}${row("Organisation type", app.organization_type)}${row("Transport sector", (data.sectors || []).join(", ") || data.sector || app.transport_sector)}${row("Address", address)}${row("Telephone", app.phone)}${row("Email", app.email)}${row("Number of members", app.member_count)}${row("Number of vehicles", app.vehicle_count)}${row("Number of drivers", data.drivers || 1)}</table>
  <h2 class="section">2. Board of directors / የዳይሬክተሮች ቦርድ</h2><table><thead><tr><th>No.</th><th>Full name</th><th>Role</th><th>Phone</th></tr></thead><tbody>${boardRows || '<tr><td colspan="4">No board members were entered.</td></tr>'}</tbody></table>
  <h2 class="section">3. Management and federation representative</h2><table>${row("General manager", data.generalManager?.name || app.general_manager_name)}${row("Manager phone", data.generalManager?.phone || app.general_manager_phone)}${row("Manager alternate phone", data.generalManager?.altPhone)}${row("Manager email", data.generalManager?.email || app.general_manager_email)}${row("Federation representative", data.representative?.name || app.federation_representative_name)}${row("Representative phone", data.representative?.phone || app.federation_representative_phone)}${row("Representative alternate phone", data.representative?.altPhone)}${row("Representative email", data.representative?.email)}${row("Authorized signatory", data.signatoryName || "—")}${row("Application date", data.applicationDate || app.submitted_at)}</table>
  <h2 class="section">4. Payment Verification / የክፍያ ማረጋገጫ</h2><table>${row("Payment channel", app.payment_channel || data.paymentChannel || "—")}${row("Fee amount", app.payment_amount || data.paymentAmount || "—")}${row("Transaction reference", app.payment_reference || data.paymentReference || "—")}</table>
  <div class="declaration"><strong>Declaration / ማረጋገጫ</strong><p>We confirm that the information provided in this application is accurate and that the organisation requests membership in the Ethiopian Transport Employers Federation, subject to the Federation’s review and approval.</p><p>ከላይ የቀረበው መረጃ ትክክለኛ መሆኑን እናረጋግጣለን፤ የአባልነት ማመልከቻውም በፌዴሬሽኑ ግምገማና ውሳኔ መሠረት እንዲታይ እንጠይቃለን።</p></div>
  <div class="signatures"><div class="signatureBox"><div>Applicant signature / የአመልካች ፊርማ</div>${signature ? `<img src="${signature}" alt="Applicant signature">` : ""}<strong>${esc(data.signatoryName || "Authorized signatory")}</strong></div><div class="signatureBox"><div>Organisation seal / የድርጅት ማህተም</div>${seal ? `<img src="${seal}" alt="Organisation seal">` : ""}<strong>Official organisation seal</strong></div></div>
  ${paymentProof ? `<div class="signatures" style="grid-template-columns:1fr"><div class="signatureBox"><div>Payment proof attachment / የክፍያ ደረሰኝ</div><img src="${paymentProof}" alt="Payment proof" style="max-height:110px"><strong>${esc(app.payment_channel || "Payment Receipt")} · ${esc(app.payment_reference || "")}</strong></div></div>` : ""}
  <footer class="foot"><span>ETEF • Membership application</span><span>${esc(app.reference || "")}</span></footer></main><script>window.addEventListener('load',()=>{if(new URLSearchParams(location.search).has('print'))setTimeout(()=>window.print(),500)});</script></body></html>`;
}

const FILE_FIELD_MAP = {
  signature: "signature_path",
  seal: "seal_path",
  tradeLicense: "trade_license_path",
  paymentProof: "payment_proof_path",
};

export async function adminApplicationFile(req, res, next) {
  try {
    const col = FILE_FIELD_MAP[req.params.kind];
    if (!col) return res.status(400).json({ success: false, message: "Invalid file kind." });
    const app = await loadApplication(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found." });
    return await sendApplicationFile(res, app[col]);
  } catch (error) { next(error); }
}

export async function memberApplicationFile(req, res, next) {
  try {
    const col = FILE_FIELD_MAP[req.params.kind];
    if (!col) return res.status(400).json({ success: false, message: "Invalid file kind." });
    const app = await loadApplication(req.params.id);
    if (!app || app.user_id !== req.member.id) return res.status(404).json({ success: false, message: "Application not found." });
    return await sendApplicationFile(res, app[col]);
  } catch (error) { next(error); }
}

async function loadApplication(id) {
  const r = await query(`SELECT m.*, 'ETEF-'||EXTRACT(YEAR FROM m.submitted_at)::int||'-'||RIGHT(REPLACE(m.id::text,'-',''),6) AS reference FROM membership_applications m WHERE m.id=$1`, [id]);
  return r.rowCount ? r.rows[0] : null;
}

export async function memberApplicationDocument(req, res, next) {
  try {
    const app = await loadApplication(req.params.id);
    if (!app || app.user_id !== req.member.id) return res.status(404).json({ success: false, message: "Application not found." });
    setPrivateDocumentHeaders(res);
    res.type("html").send(await renderDocument(app));
  } catch (error) { next(error); }
}

export async function adminApplicationDocument(req, res, next) {
  try {
    const app = await loadApplication(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found." });
    setPrivateDocumentHeaders(res);
    res.type("html").send(await renderDocument(app));
  } catch (error) { next(error); }
}


export async function issueApplicationDocumentToken(applicationId) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  await query("DELETE FROM membership_document_tokens WHERE application_id=$1", [applicationId]);
  await query(
    `INSERT INTO membership_document_tokens(application_id, token_hash, expires_at)
     VALUES($1,$2,NOW() + INTERVAL '30 days')`,
    [applicationId, tokenHash]
  );
  return rawToken;
}

export async function publicApplicationDocument(req, res, next) {
  try {
    const tokenHash = crypto.createHash("sha256").update(String(req.params.token || "")).digest("hex");
    const result = await query(
      `SELECT m.*, 'ETEF-'||EXTRACT(YEAR FROM m.submitted_at)::int||'-'||RIGHT(REPLACE(m.id::text,'-',''),6) AS reference
       FROM membership_document_tokens t
       JOIN membership_applications m ON m.id=t.application_id
       WHERE t.token_hash=$1 AND t.expires_at > NOW() AND m.status='APPROVED'
       LIMIT 1`,
      [tokenHash]
    );
    if (!result.rowCount) return res.status(404).type("text").send("This document link is invalid or has expired.");
    setPrivateDocumentHeaders(res);
    res.type("html").send(await renderDocument(result.rows[0]));
  } catch (error) { next(error); }
}

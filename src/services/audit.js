import { query } from "../config/db.js";

export function auditMutation(req, res, next) {
  if (!req.admin) return next();
  res.on("finish", () => {
    const method = req.method;
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return;
    if (res.statusCode < 200 || res.statusCode >= 400) return;
    const path = String(req.originalUrl || req.path).split("?")[0].slice(0, 500);
    const action = `${method} ${path}`.slice(0, 120);
    const candidateId = req.params?.id || req.params?.itemId || null;
    const entityId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(candidateId || "")) ? candidateId : null;
    query(
      `INSERT INTO audit_logs(admin_user_id, action, entity_type, entity_id, metadata, ip_address, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        req.admin.id,
        action,
        path.split("/")[4] || path.split("/")[3] || "api",
        entityId,
        JSON.stringify({ statusCode: res.statusCode, requestId: req.requestId }),
        String(req.ip || req.socket?.remoteAddress || "").slice(0, 100),
        String(req.get("User-Agent") || "").slice(0, 500),
      ]
    ).catch((error) => console.error("Audit log failed:", error.message));
  });
  next();
}

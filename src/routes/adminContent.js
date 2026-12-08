import { Router } from "express";
import { requireAuth, requireCsrf } from "../auth.js";
import { auditMutation } from "../services/audit.js";
import {
  getPublicContentStore,
  getAdminContentStore,
  putAdminContentCollection,
  submitContactInquiry,
  listContactInquiries,
  updateContactInquiry,
  deleteContactInquiry,
  listAuditLogs,
  listAdminNotifications,
  markAdminNotificationsRead,
} from "../controllers/adminContentController.js";

const router = Router();
const admin = [requireAuth, requireCsrf, auditMutation];

router.get("/public/content-store", getPublicContentStore);
router.post("/contact-inquiries", submitContactInquiry);

router.get("/admin/content-store", requireAuth, getAdminContentStore);
router.put("/admin/content-store/:key", ...admin, putAdminContentCollection);
router.get("/admin/contact-inquiries", requireAuth, listContactInquiries);
router.patch("/admin/contact-inquiries/:id", ...admin, updateContactInquiry);
router.delete("/admin/contact-inquiries/:id", ...admin, deleteContactInquiry);
router.get("/admin/audit-logs", requireAuth, listAuditLogs);
router.get("/admin/notifications", requireAuth, listAdminNotifications);
router.post("/admin/notifications/read", requireAuth, requireCsrf, markAdminNotificationsRead);

export default router;

import { Router } from "express";
import multer from "multer";
import env from "../config/env.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { auditMutation } from "../services/audit.js";
import {
  getPublicContentStore,
  getAdminContentStore,
  putAdminContentCollection,
  uploadCmsMedia,
  submitContactInquiry,
  listContactInquiries,
  updateContactInquiry,
  deleteContactInquiry,
  listAuditLogs,
  listAdminNotifications,
  markAdminNotificationsRead,
  getPublicPaymentMethods,
  listAdminPaymentMethods,
  saveAdminPaymentMethods,
} from "../controllers/adminContentController.js";

const router = Router();
const admin = [requireAuth, requireCsrf, auditMutation];
const cmsMediaUpload = multer({
  dest: env.uploadDir + "/.tmp",
  limits: { files: 1, fileSize: Math.max(env.maxUploadBytes, 50 * 1024 * 1024) },
});

const uploadSingleCmsFile = (req, res, next) =>
  cmsMediaUpload.single("file")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ success: false, message: "Uploaded file is too large (max 50 MB)." });
    }
    return res.status(400).json({ success: false, message: err.message || "File upload failed." });
  });

router.get("/public/content-store", getPublicContentStore);
router.get("/public/payment-methods", getPublicPaymentMethods);
router.post("/contact-inquiries", submitContactInquiry);

router.get("/admin/content-store", requireAuth, getAdminContentStore);
router.put("/admin/content-store/:key", ...admin, putAdminContentCollection);
router.post("/admin/media-upload", ...admin, uploadSingleCmsFile, uploadCmsMedia);
router.get("/admin/contact-inquiries", requireAuth, listContactInquiries);
router.patch("/admin/contact-inquiries/:id", ...admin, updateContactInquiry);
router.delete("/admin/contact-inquiries/:id", ...admin, deleteContactInquiry);
router.get("/admin/audit-logs", requireAuth, listAuditLogs);
router.get("/admin/notifications", requireAuth, listAdminNotifications);
router.post("/admin/notifications/read", requireAuth, requireCsrf, markAdminNotificationsRead);
router.get("/admin/payment-methods", requireAuth, listAdminPaymentMethods);
router.put("/admin/payment-methods", ...admin, saveAdminPaymentMethods);

export default router;

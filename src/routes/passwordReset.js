import { Router } from "express";
import { requireAuth, requireCsrf } from "../auth.js";
import { auditMutation } from "../services/audit.js";
import { requestPasswordReset, resetPassword, sendSelfResetLink } from "../controllers/passwordResetController.js";

const router = Router();
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);
router.post("/send-reset-link", requireAuth, requireCsrf, auditMutation, sendSelfResetLink);
export default router;

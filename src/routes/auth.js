import { Router } from "express";
import { login, logout, me, updateProfile, changePassword } from "../controllers/authController.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { auditMutation } from "../services/audit.js";
import { loginRateLimit } from "../middleware/security.js";

const router = Router();
router.post("/login", loginRateLimit, login);
router.get("/me", requireAuth, me);
router.post("/logout", requireAuth, requireCsrf, auditMutation, logout);
router.patch("/profile", requireAuth, requireCsrf, auditMutation, updateProfile);
router.post("/change-password", requireAuth, requireCsrf, auditMutation, changePassword);
export default router;

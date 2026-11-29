import { Router } from "express";
import { requireAuth } from "../auth.js";
import { requireMemberAuth } from "../controllers/memberAuthController.js";
import { memberApplicationDocument, adminApplicationDocument, publicApplicationDocument } from "../controllers/membershipDocumentController.js";

const router = Router();
router.get("/public/membership-documents/:token", publicApplicationDocument);
router.get("/members/applications/:id/document", requireMemberAuth, memberApplicationDocument);
router.get("/admin/applications/:id/document", requireAuth, adminApplicationDocument);
export default router;

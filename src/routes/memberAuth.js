import { Router } from "express";
import { uploadMembershipFiles } from "../middleware/membershipUpload.js";
import { submitMemberApplication } from "../controllers/memberApplicationController.js";
import {
  registerMember,
  loginMember,
  getMemberMe,
  getExclusiveData,
  updateMemberProfile,
  changeMemberPassword,
  markMemberNotificationsRead,
  requireMemberAuth,
} from "../controllers/memberAuthController.js";

const router = Router();

router.post("/register", registerMember);
router.post("/login", loginMember);
router.post(
  "/membership/applications",
  requireMemberAuth,
  uploadMembershipFiles.fields([
    { name: "signature", maxCount: 1 },
    { name: "seal", maxCount: 1 },
    { name: "tradeLicense", maxCount: 1 },
  ]),
  submitMemberApplication
);
router.get("/me", requireMemberAuth, getMemberMe);
router.post("/notifications/read", requireMemberAuth, markMemberNotificationsRead);
router.patch("/profile", requireMemberAuth, updateMemberProfile);
router.post("/change-password", requireMemberAuth, changeMemberPassword);
router.get("/exclusive", requireMemberAuth, getExclusiveData);

export default router;


import { Router } from "express";
import { uploadMembershipFiles } from "../middleware/membershipUpload.js";
import { submitMemberApplication, updateMemberApplication } from "../controllers/memberApplicationController.js";
import {
  registerMember,
  loginMember,
  getMemberMe,
  getExclusiveData,
  updateMemberProfile,
  changeMemberPassword,
  markMemberNotificationsRead,
  requestMemberPasswordReset,
  resetMemberPassword,
  requireMemberAuth,
} from "../controllers/memberAuthController.js";

const router = Router();

router.post("/register", registerMember);
router.post("/login", loginMember);
router.post("/forgot-password", requestMemberPasswordReset);
router.post("/reset-password", resetMemberPassword);
const applicationFileFields = uploadMembershipFiles.fields([
  { name: "signature", maxCount: 1 },
  { name: "seal", maxCount: 1 },
  { name: "tradeLicense", maxCount: 1 },
  { name: "paymentProof", maxCount: 1 },
]);

router.post("/membership/applications", requireMemberAuth, applicationFileFields, submitMemberApplication);
router.put("/membership/applications/:id", requireMemberAuth, applicationFileFields, updateMemberApplication);
router.get("/me", requireMemberAuth, getMemberMe);
router.post("/notifications/read", requireMemberAuth, markMemberNotificationsRead);
router.patch("/profile", requireMemberAuth, updateMemberProfile);
router.post("/change-password", requireMemberAuth, changeMemberPassword);
router.get("/exclusive", requireMemberAuth, getExclusiveData);

export default router;


import { Router } from "express";
import {
  registerMember,
  loginMember,
  getMemberMe,
  getExclusiveData,
  requireMemberAuth,
} from "../controllers/memberAuthController.js";

const router = Router();

router.post("/register", registerMember);
router.post("/login", loginMember);
router.get("/me", requireMemberAuth, getMemberMe);
router.get("/exclusive", requireMemberAuth, getExclusiveData);

export default router;


import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import env from "../config/env.js";

export const membershipPrivateDir = path.resolve(process.cwd(), env.privateUploadDir, "membership");
fs.mkdirSync(membershipPrivateDir, { recursive: true, mode: 0o700 });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, membershipPrivateDir),
  filename: (_req, file, callback) => {
    const extension = file.mimetype === "image/png" ? ".png" : file.mimetype === "image/webp" ? ".webp" : ".jpg";
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

export const uploadMembershipFiles = multer({
  storage,
  limits: { files: 2, fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) {
      const error = new Error("Only PNG, JPG and WebP image files are accepted.");
      error.status = 400;
      error.expose = true;
      return callback(error);
    }
    callback(null, true);
  },
});

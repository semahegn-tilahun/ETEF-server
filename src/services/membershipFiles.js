import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import env from "../config/env.js";

const privateRoot = path.resolve(env.privateUploadDir || "private_uploads");

export async function ensurePrivateMembershipDirectory() {
  const membershipRoot = path.join(privateRoot, "membership");
  await fs.mkdir(membershipRoot, { recursive: true, mode: 0o700 });
  await fs.chmod(privateRoot, 0o700).catch(() => {});
  await fs.chmod(membershipRoot, 0o700).catch(() => {});
}

function imageExtension(file, kind) {
  const buffer = file?.buffer;
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp = buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (kind === "signature") return isPng ? "png" : null;
  if (isPng) return "png";
  if (isJpeg) return "jpg";
  if (isWebp) return "webp";
  return null;
}

export async function saveMembershipImage(file, kind) {
  const extension = imageExtension(file, kind);
  if (!extension) {
    const label = kind === "signature" ? "PNG digital signature" : "PNG, JPG, or WebP seal image";
    const error = new Error(`Invalid ${kind} image. Upload a valid ${label}.`);
    error.status = 400;
    error.expose = true;
    throw error;
  }

  const filename = `${crypto.randomUUID()}-${kind}.${extension}`;
  const relativePath = path.posix.join("membership", filename);
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) {
    throw new Error("Invalid membership file path.");
  }
  await fs.writeFile(destination, file.buffer, { flag: "wx", mode: 0o600 });
  return relativePath;
}

export async function removeMembershipImage(relativePath) {
  if (!relativePath) return;
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) return;
  await fs.unlink(destination).catch(() => {});
}

export async function readMembershipImage(relativePath) {
  if (!relativePath) return null;
  const destination = path.resolve(privateRoot, relativePath);
  if (!destination.startsWith(`${privateRoot}${path.sep}`)) return null;
  return fs.readFile(destination);
}

export function membershipImagePath(relativePath) {
  if (!relativePath) return null;
  const destination = path.resolve(privateRoot, relativePath);
  return destination.startsWith(`${privateRoot}${path.sep}`) ? destination : null;
}

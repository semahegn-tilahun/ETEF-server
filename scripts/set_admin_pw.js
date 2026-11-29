import { query } from "../src/config/db.js";
import { passwordHash } from "../src/auth.js";

async function main() {
  const hash = await passwordHash("Admin@ETEF2026!");
  const r = await query(
    "UPDATE admin_users SET password_hash = $1, is_active = TRUE WHERE email = $2 RETURNING id, email, full_name",
    [hash, "admin@etef.et"]
  );
  console.log("Updated admin account:", r.rows[0]);
  process.exit(0);
}

main().catch(err => {
  console.error("Error setting admin password:", err);
  process.exit(1);
});

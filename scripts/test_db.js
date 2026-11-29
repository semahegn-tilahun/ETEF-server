import { query } from "../src/config/db.js";

async function main() {
  const users = await query("SELECT id, full_name, email, role, is_active FROM admin_users");
  console.log("Admin Users:", users.rows);
  const tables = await query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
  console.log("Tables:", tables.rows.map(r => r.table_name));
  process.exit(0);
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});

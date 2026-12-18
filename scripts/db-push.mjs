// Create/update database tables before the Next.js build.
// The Neon database was connected without ever pushing the Prisma
// schema, so tables like AdminApiKey did not exist and saving keys
// failed. `prisma db push` is idempotent: it creates missing tables
// and applies additive changes. It is run WITHOUT --accept-data-loss,
// so a destructive schema change fails the build instead of dropping
// data. Skipped when DATABASE_URL is not set (local builds, CI).
import { execSync } from "node:child_process";

if (!process.env.DATABASE_URL) {
  console.log("[db-push] DATABASE_URL not set — skipping schema push.");
  process.exit(0);
}

console.log("[db-push] Syncing Prisma schema to the database…");
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
console.log("[db-push] Schema is in sync.");

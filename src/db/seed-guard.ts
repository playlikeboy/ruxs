// Seeds write demo data. Bun auto-loads .env, whose DATABASE_URL is production,
// so every seed imports this first and refuses a non-local database unless
// ALLOW_REMOTE_SEED=1 is set on purpose (e.g. the one-off RUXs Store catalogue).
const url = process.env.DATABASE_URL ?? "";
let host = "";
try {
  host = new URL(url).hostname;
} catch {
  host = "";
}
const local = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
if (!local && process.env.ALLOW_REMOTE_SEED !== "1") {
  console.error(
    `Refusing to seed a non-local database (${host || "unknown host"}). ` +
      "Point DATABASE_URL at a local database, or set ALLOW_REMOTE_SEED=1 if you really mean it.",
  );
  process.exit(1);
}
export {};

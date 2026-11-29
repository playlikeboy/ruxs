/**
 * QA-only Hexclave helpers: find or create the single QA household user and
 * mint a session for it. Uses the real Hexclave project from .env (the owner
 * approved this one dedicated user). Never prints tokens or keys; tokens are
 * written only under .qa/ (gitignored).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { HexclaveServerApp } from "@hexclave/next";

export const QA_EMAIL = "qa-bot@ruxs.in";
export const QA_NAME = "QA Parent";
export const QA_DIR = path.resolve(import.meta.dir, "../../.qa");

function need(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) throw new Error(`${name} is not set (bun loads it from .env)`);
  return v;
}

export function projectId(): string {
  return process.env.NEXT_PUBLIC_HEXCLAVE_PROJECT_ID || need("HEXCLAVE_PROJECT_ID");
}

let app: HexclaveServerApp | null = null;
function server(): HexclaveServerApp {
  app ??= new HexclaveServerApp({
    projectId: projectId(),
    secretServerKey: need("HEXCLAVE_SECRET_SERVER_KEY"),
    ...(process.env.NEXT_PUBLIC_HEXCLAVE_API_URL ? { baseUrl: process.env.NEXT_PUBLIC_HEXCLAVE_API_URL } : {}),
    tokenStore: "memory",
  } as ConstructorParameters<typeof HexclaveServerApp>[0]);
  return app;
}

/** Returns the QA user, creating it once. Matches on the exact primary email. */
export async function ensureQaUser() {
  const hx = server();
  const found = await hx.listUsers({ query: QA_EMAIL, limit: 20 });
  let user = found.find((u) => u.primaryEmail?.toLowerCase() === QA_EMAIL) ?? null;
  if (!user) {
    user = await hx.createUser({ primaryEmail: QA_EMAIL, primaryEmailVerified: true, displayName: QA_NAME, primaryEmailAuthEnabled: false });
    console.log("created Hexclave QA user");
  }
  if (user.displayName !== QA_NAME) await user.update({ displayName: QA_NAME });
  mkdirSync(QA_DIR, { recursive: true });
  writeFileSync(path.join(QA_DIR, "user.json"), JSON.stringify({ id: user.id, email: QA_EMAIL, displayName: QA_NAME }, null, 2));
  return user;
}

/** Mints a fresh 1-day session for the QA user and saves the tokens to .qa/session.json. */
export async function mintQaSession() {
  const user = await ensureQaUser();
  const session = await user.createSession({ expiresInMillis: 1000 * 60 * 60 * 24 });
  const tokens = await session.getTokens();
  if (!tokens.accessToken || !tokens.refreshToken) throw new Error("Hexclave returned no session tokens");
  writeFileSync(path.join(QA_DIR, "session.json"), JSON.stringify({ userId: user.id, ...tokens, mintedAt: Date.now() }), { mode: 0o600 });
  return { userId: user.id, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
}

if (import.meta.main) {
  const user = await ensureQaUser();
  console.log(JSON.stringify({ id: user.id, email: QA_EMAIL }));
}

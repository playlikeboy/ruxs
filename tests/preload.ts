import { mock } from "bun:test";
import { Pool } from "pg";

mock.module("server-only", () => ({}));

// Bun auto-loads .env.local, whose DATABASE_URL is the live database.
// Tests may only ever touch a disposable database named by TEST_DATABASE_URL;
// without it, point at an unreachable address so integration suites skip.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://skip:skip@127.0.0.1:1/no_test_database";

// Integration suites skip quietly when the database is unreachable, which is
// right on a laptop but would turn CI green with nothing tested. CI sets
// REQUIRE_TEST_DATABASE=1 so an unreachable or unmigrated database fails the run.
if (process.env.REQUIRE_TEST_DATABASE === "1") {
  if (!process.env.TEST_DATABASE_URL) throw new Error("REQUIRE_TEST_DATABASE=1 but TEST_DATABASE_URL is not set");
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, connectionTimeoutMillis: 10_000 });
  try {
    await pool.query("select 1 from vendors limit 1");
  } catch (err) {
    throw new Error(`REQUIRE_TEST_DATABASE=1 but the test database is unreachable or unmigrated: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    await pool.end();
  }
}

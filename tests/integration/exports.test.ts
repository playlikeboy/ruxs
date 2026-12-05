import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { scriptDb, scriptPool } from "@/db/script-client";
import { supportTickets } from "@/db/schema";
import { csvExportResponse } from "@/lib/csv-export";
import { ADMIN_COLUMNS } from "@/features/exports/columns";
import { ticketFetch, type Db } from "@/features/exports/shared";

/**
 * Keyset paging of the CSV exports against a real Postgres (TEST_DATABASE_URL).
 * Skips when the database is unreachable. Rows are this run's own tickets,
 * removed at the end.
 */
describe("CSV export keyset paging", () => {
  let dbAvailable = false;
  const db = scriptDb as unknown as Db;
  const marker = `export-test-${Date.now()}`;
  const where = eq(supportTickets.vendorName, marker);
  const TOTAL = 9;

  beforeAll(async () => {
    scriptPool.on("error", () => {});
    try {
      await scriptPool.query("select 1 from support_tickets limit 1");
      dbAvailable = true;
    } catch {
      console.warn("Test database unreachable; skipping CSV export integration tests.");
      return;
    }
    // Rows 0-3 share one instant; the rest are one microsecond apart, closer
    // than a JS Date can tell. A cursor kept as a Date would skip or repeat them.
    for (let i = 0; i < TOTAL; i++) {
      await scriptDb.insert(supportTickets).values({
        number: `${marker}-${i}`,
        userId: marker,
        userName: `Household ${i}`,
        userPhone: "9000000000",
        vendorName: marker,
        category: "other",
        subject: `=subject ${i}`,
        description: "keyset test",
        createdAt: sql`timestamptz '2026-01-01 00:00:00.000100+00' + make_interval(secs => ${Math.max(0, i - 3)} * 0.000001)`,
      });
    }
  });

  afterAll(async () => {
    if (dbAvailable) await scriptDb.delete(supportTickets).where(where);
  });

  it("walks every row once, in (created_at, id) descending order, two at a time", async () => {
    if (!dbAvailable) return;
    const expected = (await scriptDb.select({ id: supportTickets.id }).from(supportTickets).where(where).orderBy(sql`created_at desc, id desc`)).map((r) => r.id);
    expect(expected).toHaveLength(TOTAL);

    const fetch = ticketFetch(db, where);
    const seen: string[] = [];
    let after: Awaited<ReturnType<typeof fetch>>[number] | null = null;
    for (let guard = 0; guard < 20; guard++) {
      const batch = await fetch(after, 2);
      seen.push(...batch.map((r) => r.id));
      if (batch.length < 2) break;
      after = batch[batch.length - 1]!;
    }
    expect(seen).toEqual(expected);
  });

  it("streams the same rows as CSV, with formulas neutralised", async () => {
    if (!dbAvailable) return;
    const res = csvExportResponse({ resource: "tickets", ...ADMIN_COLUMNS.tickets, fetch: ticketFetch(db, where) }, { batchSize: 4 });
    const lines = (await res.text()).trim().split("\r\n");
    expect(lines).toHaveLength(TOTAL + 1);
    expect(lines[0]).toContain("ticket_number,created_at_ist,status");
    expect(new Set(lines.slice(1).map((l) => l.split(",")[0])).size).toBe(TOTAL);
    for (const l of lines.slice(1)) expect(l).toContain(",'=subject ");
  });

  it("stops at the row cap with a notice", async () => {
    if (!dbAvailable) return;
    const res = csvExportResponse({ resource: "tickets", ...ADMIN_COLUMNS.tickets, fetch: ticketFetch(db, where) }, { batchSize: 4, maxRows: 5 });
    const lines = (await res.text()).trim().split("\r\n");
    expect(lines).toHaveLength(1 + 5 + 1);
    expect(lines[6]).toStartWith("# Export stopped at 5 rows");
  });
});

import { describe, expect, it } from "bun:test";
import {
  CSV_BOM,
  FAILED_NOTICE,
  csvCell,
  csvColumns,
  csvExportResponse,
  csvFilename,
  csvLine,
  istDate,
  istDateTime,
  istDayStart,
  oneShot,
  paiseToRupees,
  truncatedNotice,
  type CsvExport,
} from "./csv-export";

describe("csvCell", () => {
  it("quotes commas, quotes and line breaks (RFC 4180)", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
  });

  it("writes blanks, numbers and booleans", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(-12)).toBe("-12");
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell(true)).toBe("yes");
    expect(csvCell(false)).toBe("no");
  });

  it("neutralises text a spreadsheet would run as a formula", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("+919876543210")).toBe("'+919876543210");
    expect(csvCell("-cmd|' /C calc'!A0")).toBe("'-cmd|' /C calc'!A0");
    expect(csvCell("@import")).toBe("'@import");
    expect(csvCell("\tTab")).toBe("'\tTab");
    expect(csvCell("\rCR")).toBe('"\'\rCR"');
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"');
  });

  it("leaves plain negative amounts as numbers", () => {
    expect(csvCell("-349.50")).toBe("-349.50");
    expect(csvCell("-7")).toBe("-7");
    expect(csvCell("-7+2")).toBe("'-7+2");
  });

  it("ends each record with CRLF", () => {
    expect(csvLine(["a", 1, null, "x,y"])).toBe('a,1,,"x,y"\r\n');
  });
});

describe("paiseToRupees", () => {
  it("formats integer paise as rupees with two decimals", () => {
    expect(paiseToRupees(0)).toBe("0.00");
    expect(paiseToRupees(5)).toBe("0.05");
    expect(paiseToRupees(34950)).toBe("349.50");
    expect(paiseToRupees(100000)).toBe("1000.00");
    expect(paiseToRupees(-5)).toBe("-0.05");
    expect(paiseToRupees(-123456)).toBe("-1234.56");
  });

  it("is exact where floats are not", () => {
    // 1.15 * 100 === 114.99999999999999 in floats.
    expect(paiseToRupees(115)).toBe("1.15");
    expect(paiseToRupees(2_147_483_647)).toBe("21474836.47");
  });

  it("is blank for missing amounts", () => {
    expect(paiseToRupees(null)).toBe("");
    expect(paiseToRupees(undefined)).toBe("");
    expect(paiseToRupees(Number.NaN)).toBe("");
  });
});

describe("India time", () => {
  it("prints moments in IST", () => {
    expect(istDateTime(new Date("2026-12-05T08:33:22Z"))).toBe("2026-12-05 14:03:22");
    expect(istDateTime(new Date("2026-12-05T20:00:00Z"))).toBe("2026-12-06 01:30:00");
    expect(istDate(new Date("2026-12-05T20:00:00Z"))).toBe("2026-12-06");
    expect(istDateTime(null)).toBe("");
    expect(istDateTime(new Date("nope"))).toBe("");
  });

  it("reads an IST day as its first instant", () => {
    expect(istDayStart("2026-12-05")?.toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(istDayStart("2026-13-45")).toBeNull();
    expect(istDayStart("05/12/2026")).toBeNull();
    expect(istDayStart(undefined)).toBeNull();
  });

  it("names the file by resource and IST date", () => {
    expect(csvFilename("admin-orders", new Date("2026-12-05T20:00:00Z"))).toBe("admin-orders-2026-12-06.csv");
    expect(csvFilename('x"; rm ../', new Date("2026-01-01T00:00:00Z"))).toBe("x-rm-2026-01-01.csv");
  });
});

interface N {
  n: number;
}

function numbers(total: number, calls: { after: number | null; limit: number }[] = []): CsvExport<N> {
  return {
    resource: "numbers",
    ...csvColumns<N>({ n: (r) => r.n, double: (r) => r.n * 2 }),
    fetch: async (after, limit) => {
      calls.push({ after: after?.n ?? null, limit });
      const start = after ? after.n + 1 : 1;
      return Array.from({ length: Math.max(0, Math.min(limit, total - start + 1)) }, (_, i) => ({ n: start + i }));
    },
  };
}

describe("csvExportResponse", () => {
  it("sends download headers", () => {
    const res = csvExportResponse(numbers(0), { now: new Date("2026-12-05T08:00:00Z") });
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="numbers-2026-12-05.csv"');
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("starts with a UTF-8 BOM and the header row", async () => {
    const bytes = new Uint8Array(await csvExportResponse(numbers(1)).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)).toBe(`${CSV_BOM}n,double\r\n1,2\r\n`);
  });

  it("reads in keyset batches until a short batch", async () => {
    const calls: { after: number | null; limit: number }[] = [];
    let done = -1;
    const exp = { ...numbers(7, calls), onDone: (n: number) => void (done = n) };
    const text = await csvExportResponse(exp, { batchSize: 3 }).text();
    expect(text.trim().split("\r\n")).toHaveLength(8);
    expect(calls).toEqual([
      { after: null, limit: 3 },
      { after: 3, limit: 3 },
      { after: 6, limit: 3 },
    ]);
    expect(done).toBe(7);
  });

  it("stops at the cap and says so", async () => {
    const lines = (await csvExportResponse(numbers(100), { batchSize: 4, maxRows: 10 }).text()).trim().split("\r\n");
    expect(lines).toHaveLength(12);
    expect(lines[10]).toBe("10,20");
    expect(lines[11]).toBe(csvCell(truncatedNotice(10)));
  });

  it("adds no notice when the list ends exactly at the cap", async () => {
    const lines = (await csvExportResponse(numbers(10), { batchSize: 4, maxRows: 10 }).text()).trim().split("\r\n");
    expect(lines).toHaveLength(11);
    expect(lines[10]).toBe("10,20");
  });

  it("marks the file incomplete when a batch fails", async () => {
    const exp = numbers(10);
    const fetch = exp.fetch;
    exp.fetch = async (after, limit) => {
      if (after) throw new Error("boom");
      return fetch(after, limit);
    };
    const realError = console.error;
    console.error = () => {};
    try {
      const lines = (await csvExportResponse(exp, { batchSize: 2 }).text()).trim().split("\r\n");
      expect(lines).toEqual(["n,double", "1,2", "2,4", FAILED_NOTICE]);
    } finally {
      console.error = realError;
    }
  });

  it("oneShot returns the list once", async () => {
    const fetch = oneShot(async () => [{ n: 1 }, { n: 2 }]);
    expect(await fetch(null, 500)).toHaveLength(2);
    expect(await fetch({ n: 2 }, 500)).toEqual([]);
  });
});

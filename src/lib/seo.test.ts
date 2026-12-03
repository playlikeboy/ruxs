import { describe, expect, it } from "bun:test";
import { jsonLdHtml } from "./seo";

describe("jsonLdHtml", () => {
  it("cannot close the script tag it is written into", () => {
    const html = jsonLdHtml({ name: "</script><script>alert(1)</script><!--" });
    expect(html).not.toContain("<");
    expect(JSON.parse(html)).toEqual({ name: "</script><script>alert(1)</script><!--" });
  });
});

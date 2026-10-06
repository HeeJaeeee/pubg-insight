import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Representative Data Removal Contract", () => {
  const pagePath = path.resolve(__dirname, "../../src/app/[locale]/page.tsx");

  it("ensures production home page contains no representative fake data", () => {
    const content = fs.readFileSync(pagePath, "utf-8");

    expect(content).not.toContain("RepresentativePlayer");
    expect(content).not.toContain("REPRESENTATIVE_WEAPONS");
    expect(content).not.toContain("REPRESENTATIVE_ATTACHMENTS");
  });

  it("ensures production home page imports and mounts PlayerSearchForm", () => {
    const content = fs.readFileSync(pagePath, "utf-8");
    expect(content).toContain("PlayerSearchForm");
  });
});

/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { SecondaryShell } from "@/ui/navigation";

afterEach(() => cleanup());

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P23 shared secondary-shell boundary", () => {
  it("keeps secondary surfaces inside the accepted shared AppShell boundary", () => {
    const { container } = render(
      <SecondaryShell
        layout="auth"
        utility={<a href="/">홈</a>}
      >
        <section>secondary content</section>
      </SecondaryShell>,
    );

    expect(container.querySelector('[data-p18-role="shared-shell"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: "PUBG Insight" })).not.toBeNull();
    expect(screen.getByRole("main").getAttribute("data-p23-layout")).toBe("auth");
    expect(screen.getByText("secondary content")).not.toBeNull();
  });


  it("keeps the shared shell implementation product-first and free of a second brand chrome", () => {
    const shell = source("src/ui/navigation/SecondaryShell.tsx");

    expect(shell).toContain("<AppShell");
    expect(shell).toContain('id="main-content"');
    expect(shell).not.toContain("PUBG Insight</");
  });
});

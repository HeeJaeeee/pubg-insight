// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ShareActions } from "@/v2/shell/ShareActions";
import { cleanup, fireEvent, render, screen, waitFor } from "../helpers/render";

vi.mock("@/v2/shell/useLoginGate", () => ({ useLoginGate: () => ({ signedIn: true, requireLogin: (run: () => void) => run() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function stubDownload() {
  const created: string[] = [];
  URL.createObjectURL = vi.fn(() => "blob:card");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    created.push(this.download);
  });
  return created;
}

describe("ShareActions 이미지 저장", () => {
  it("saves the PNG under the server's file name", async () => {
    const saved = stubDownload();
    const fetch = vi.fn(async () => new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png", "content-disposition": 'attachment; filename="Tester-M416.png"' } }));
    vi.stubGlobal("fetch", fetch);
    render(<ShareActions imageHref="/api/og/parts?platform=steam&name=Tester" />);
    fireEvent.click(screen.getByRole("button", { name: "이미지 저장" }));
    await waitFor(() => expect(saved).toEqual(["Tester-M416.png"]));
    expect(fetch).toHaveBeenCalledWith("/api/og/parts?platform=steam&name=Tester&download=1", { cache: "no-store" });
  });

  it("never saves the proxy's busy JSON: retries once, then says it failed", async () => {
    const saved = stubDownload();
    const busy = () => Response.json({ detail: { code: "SERVICE_BUSY" } }, { status: 503 });
    const fetch = vi.fn(async () => busy());
    vi.stubGlobal("fetch", fetch);
    render(<ShareActions imageHref="/api/og/parts?platform=steam&name=Tester" />);
    fireEvent.click(screen.getByRole("button", { name: "이미지 저장" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "이미지를 만들지 못했습니다" })).toBeTruthy(), { timeout: 4000 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(saved).toEqual([]);
  });
});

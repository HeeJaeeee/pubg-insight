/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import { NoticeStrip, NoticesScene } from "../../src/v2/scenes/notices/NoticesScene";

const notice = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  notice_id: id,
  title,
  body: "첫 줄\n<b>둘째 줄</b>",
  pinned: false,
  published: true,
  published_at: "2026-09-28T00:00:00Z",
  created_at: "2026-09-28T00:00:00Z",
  updated_at: "2026-09-28T00:00:00Z",
  ...extra,
});

afterEach(cleanup);

describe("notices", () => {
  it("renders bodies as plain text (no HTML injection) and marks pinned notices", () => {
    const { container } = render(<NoticesScene notices={[notice("a", "점검 안내", { pinned: true }), notice("b", "업데이트")]} />);
    expect(screen.getByRole("heading", { name: "공지사항" })).toBeTruthy();
    expect(screen.getByText("고정")).toBeTruthy();
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<b>둘째 줄</b>");
    // the first notice is expanded by default
    expect(container.querySelectorAll("details[open]")).toHaveLength(1);
  });

  it("opens the notice requested by id and states empty/unavailable plainly", () => {
    const { container, rerender } = render(<NoticesScene notices={[notice("a", "A"), notice("b", "B")]} openId="b" />);
    expect(container.querySelector("details[open] summary")?.textContent).toContain("B");
    rerender(<NoticesScene notices={[]} />);
    expect(screen.getByText("등록된 공지사항이 없습니다.")).toBeTruthy();
    rerender(<NoticesScene notices={null} />);
    expect(screen.getByText(/불러오지 못했습니다/)).toBeTruthy();
  });

  it("home strip shows only when a notice exists", () => {
    const { container, rerender } = render(<NoticeStrip notice={null} href="/v2/notices" />);
    expect(container.textContent).toBe("");
    rerender(<NoticeStrip notice={notice("a", "점검 안내")} href="/v2/notices?id=a" />);
    expect(screen.getByRole("link", { name: "점검 안내" }).getAttribute("href")).toBe("/v2/notices?id=a");
  });
});

/**
 * @vitest-environment jsdom
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Action,
  Field,
  SegmentedControl,
  Status,
  Surface,
} from "../../src/ui";

afterEach(() => cleanup());

const WEB_ROOT = join(__dirname, "..", "..");

describe("project-owned UI primitives", () => {
  it("Action is keyboard-operable, focusable, named, and respects disabled state", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Action label="전적 조회" onClick={onClick} />);

    const action = screen.getByRole("button", { name: "전적 조회" });
    await user.tab();
    expect(document.activeElement).toBe(action);
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<Action label="전적 조회" onClick={onClick} isDisabled />);
    const disabledAction = screen.getByRole("button", { name: "전적 조회" }) as HTMLButtonElement;
    expect(disabledAction.disabled).toBe(true);
    await user.click(disabledAction);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("Field owns label, description, required, and disabled wiring for its control", () => {
    render(
      <Field
        label="닉네임"
        inputID="nickname"
        description="PUBG 닉네임을 입력하세요"
        descriptionID="nickname-help"
        isRequired
        isDisabled
      >
        <input id="nickname" />
      </Field>,
    );

    const input = screen.getByLabelText(/닉네임/) as HTMLInputElement;
    expect(input.getAttribute("aria-describedby")).toBe("nickname-help");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(input.disabled).toBe(true);
    expect(screen.getByText("PUBG 닉네임을 입력하세요").id).toBe("nickname-help");
  });

  it("Status communicates meaning with text and an explicit semantic tone", () => {
    render(<Status tone="danger">PUBG 데이터를 불러오지 못했습니다.</Status>);

    const status = screen.getByRole("status");
    expect(status.textContent).toContain("PUBG 데이터를 불러오지 못했습니다.");
    expect(status.getAttribute("data-tone")).toBe("danger");
  });

  it("Surface produces a unique accessible heading relationship even for repeated titles", () => {
    render(
      <>
        <Surface title="무기 분석">첫 번째</Surface>
        <Surface title="무기 분석">두 번째</Surface>
      </>,
    );

    const sections = Array.from(document.querySelectorAll("section"));
    expect(sections).toHaveLength(2);
    const labelledBy = sections.map((section) => section.getAttribute("aria-labelledby"));
    expect(labelledBy.every(Boolean)).toBe(true);
    expect(new Set(labelledBy).size).toBe(2);
    for (const id of labelledBy) {
      expect(document.getElementById(id!)).not.toBeNull();
    }
  });

  it("primitive visual identity uses governed tokens and a visible focus contract", () => {
    const cssPath = join(WEB_ROOT, "src", "ui", "primitives", "primitives.module.css");
    expect(existsSync(cssPath)).toBe(true);
    const css = readFileSync(cssPath, "utf8");
    expect(css).toMatch(/:focus-visible|:focus-within/);
    expect(css).toContain("var(--focus-ring)");
    expect(css).toContain("var(--color-accent)");
    expect(css).toContain("var(--color-danger)");
    expect(css).toContain("var(--color-surface)");
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
  });

  it("SegmentedControl exposes radiogroup semantics and supports keyboard selection", async () => {
    const user = userEvent.setup();

    function Demo() {
      const [value, setValue] = useState("weapon");
      return (
        <SegmentedControl
          label="분석 범위"
          value={value}
          onChange={setValue}
          items={[
            { value: "weapon", label: "무기" },
            { value: "attachment", label: "파츠" },
          ]}
        />
      );
    }

    render(<Demo />);

    expect(screen.getByRole("radiogroup", { name: "분석 범위" })).not.toBeNull();
    const weapon = screen.getByRole("radio", { name: "무기" });
    const attachment = screen.getByRole("radio", { name: "파츠" });
    expect(weapon.getAttribute("aria-checked")).toBe("true");

    weapon.focus();
    await user.keyboard("{ArrowRight}");
    expect(attachment.getAttribute("aria-checked")).toBe("true");
  });
});

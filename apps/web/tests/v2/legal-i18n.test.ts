import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

import { readLegalOperator } from "@/v2/legal/operator";
import { privacyPolicy } from "@/v2/legal/privacy";
import { termsOfService } from "@/v2/legal/terms";

// Browser navigation is not executed when resolving server-page metadata.
// Keep it out of the Node-only test's next-intl/Next module resolution.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

const operator = readLegalOperator({
  NEXT_PUBLIC_LEGAL_OPERATOR_NAME: "김재희",
  NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER: "김재희",
  NEXT_PUBLIC_LEGAL_CONTACT_EMAIL: "privacy@example.test",
  NEXT_PUBLIC_LEGAL_CONTACT_PHONE: "010-1234-5678",
});

describe("localized legal documents", () => {
  it.each([
    ["privacy", privacyPolicy, "Privacy Policy"],
    ["terms", termsOfService, "Terms of Service"],
  ])("selects complete English content for %s", (_, build, title) => {
    const en = build(operator, "en");
    const ko = build(operator);
    expect(en.title).toBe(title);
    expect(en.version).toBe(ko.version);
    expect(en.effectiveDate).toBe("October 1, 2026");
    expect(en.sections.map((section) => section.id)).toEqual(ko.sections.map((section) => section.id));
    en.sections.forEach((section, index) => {
      const source = ko.sections[index]!;
      expect(section.blocks.map((block) => block.kind)).toEqual(source.blocks.map((block) => block.kind));
      section.blocks.forEach((block, blockIndex) => {
        const original = source.blocks[blockIndex]!;
        if (block.kind === "list" && original.kind === "list") {
          expect(block.items).toHaveLength(original.items.length);
          expect(block.ordered).toBe(original.ordered);
        }
        if (block.kind === "table" && original.kind === "table") {
          expect(block.head).toHaveLength(original.head.length);
          expect(block.rows.map((row) => row.length)).toEqual(original.rows.map((row) => row.length));
        }
        if (block.kind === "links" && original.kind === "links") {
          expect(block.items.map((item) => item.href)).toEqual(original.items.map((item) => item.href));
        }
      });
    });
    const textWithoutIdentity = JSON.stringify(en).replaceAll(operator.name, "");
    expect(textWithoutIdentity).not.toMatch(/[가-힣]/);
    expect(en.lead).toContain(operator.name);
    expect(build(operator, "ko")).toEqual(ko);
  });

  it("retains operator contacts, collection scope, and all retention deadlines in English", () => {
    const text = JSON.stringify(privacyPolicy(operator, "en"));
    for (const value of [operator.officer, operator.email, operator.phone!, "7 days", "3 months", "1 hour", "5 days", "5 weeks", "7 daily", "4 weekly", "30 days", "10 days", "20", "14", "support@resend.com", "dpo@cloudflare.com", "ap-chuncheon-1", "sessionStorage", "Have I Been Pwned"]) {
      expect(text, value).toContain(value);
    }
    expect(text).toContain("without separate consent");
    expect(text).toContain("without logging in");
  });

  it("retains liability exceptions, notice periods, age limits, and governing law in English", () => {
    const text = JSON.stringify(termsOfService(operator, "en"));
    for (const value of ["intent or gross negligence", "Civil Procedure Act", "Republic of Korea", "7 days", "30 days", "14", "KRAFTON", "free of charge"]) {
      expect(text, value).toContain(value);
    }
  });
});

describe("legal route metadata", () => {
  it.each([
    ["privacy", "Privacy Policy | PUBG Insight", "개인정보 처리방침 | PUBG Insight"],
    ["terms", "Terms of Service | PUBG Insight", "이용약관 | PUBG Insight"],
  ])("selects the route language for %s metadata", async (route, enTitle, koTitle) => {
    const page = route === "privacy"
      ? await import("@/app/[locale]/(armory)/privacy/page")
      : await import("@/app/[locale]/(armory)/terms/page");
    expect(page).toHaveProperty("generateMetadata");
    const generate = (page as unknown as { generateMetadata: (props: { params: Promise<{ locale: string }> }) => Promise<{ title: string }> }).generateMetadata;
    expect((await generate({ params: Promise.resolve({ locale: "en" }) })).title).toBe(enTitle);
    expect((await generate({ params: Promise.resolve({ locale: "ko" }) })).title).toBe(koTitle);
  });

  it.each([
    ["privacy", "Privacy Policy", "Terms of Service"],
    ["terms", "Terms of Service", "Privacy Policy"],
  ])("passes the route language to %s content and its sibling link", async (route, title, sibling) => {
    const page = route === "privacy"
      ? await import("@/app/[locale]/(armory)/privacy/page")
      : await import("@/app/[locale]/(armory)/terms/page");
    type LegalElement = ReactElement<{ doc: { title: string }; sibling: { label: string } }>;
    type PageElement = ReactElement<{ children: ReactElement<{ children: LegalElement }>[] }>;
    const render = page.default as unknown as (props: { params: Promise<{ locale: string }> }) => Promise<PageElement>;
    const result = await render({ params: Promise.resolve({ locale: "en" }) });
    const main = result.props.children.find((child) => child.type === "main")!;
    expect(main.props.children.props.doc.title).toBe(title);
    expect(main.props.children.props.sibling.label).toBe(sibling);
  });
});

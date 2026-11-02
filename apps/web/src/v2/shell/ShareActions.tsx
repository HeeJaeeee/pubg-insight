"use client";
import { useEffect, useState } from "react";

import { useTranslations } from "@/i18n/useTranslations";
import { Button, buttonClassName } from "@/v2/foundation/primitives";

/** "링크 복사" (the current address) + "이미지 저장" (the page's link-preview card as a PNG). */
export function ShareActions({ imageHref }: { imageHref?: string }) {
  const t = useTranslations();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={copy}>
        {copied === "ok" ? t("링크 복사됨") : copied === "failed" ? t("복사하지 못했습니다") : t("링크 복사")}
      </Button>
      <span className="v2-sr-only" role="status">
        {copied === "ok" ? t("링크 복사됨") : copied === "failed" ? t("복사하지 못했습니다") : ""}
      </span>
      {imageHref ? (
        <a className={buttonClassName()} data-variant="ghost" href={`${imageHref}&download=1`} download>
          {t("이미지 저장")}
        </a>
      ) : null}
    </>
  );
}

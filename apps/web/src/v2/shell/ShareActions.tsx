"use client";
import { useEffect, useState } from "react";

import { useTranslations } from "@/i18n/useTranslations";
import { Button } from "@/v2/foundation/primitives";
import { useLoginGate } from "@/v2/shell/useLoginGate";

type Status = "copied" | "copyFailed" | "saving" | "saveFailed" | null;

const STATUS_COPY: Record<Exclude<Status, null>, string> = {
  copied: "링크 복사됨",
  copyFailed: "복사하지 못했습니다",
  saving: "이미지 만드는 중…",
  saveFailed: "이미지를 만들지 못했습니다",
};

/** The card PNG, or null when the server answered with anything else (e.g. the proxy's busy JSON while the web container restarts). */
async function fetchPng(href: string): Promise<{ blob: Blob; name: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500));
    try {
      const res = await fetch(href, { cache: "no-store" });
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/png")) continue;
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "pubg-insight.png";
      return { blob: await res.blob(), name };
    } catch {
      /* network error: retry once */
    }
  }
  return null;
}

/** "링크 복사" (the current address) + "이미지 저장" (the page's link-preview card, saved only when it really is a PNG). */
export function ShareActions({ imageHref }: { imageHref?: string }) {
  const t = useTranslations();
  const [status, setStatus] = useState<Status>(null);
  const { requireLogin } = useLoginGate();
  useEffect(() => {
    if (!status || status === "saving") return;
    const id = window.setTimeout(() => setStatus(null), 2500);
    return () => window.clearTimeout(id);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatus("copied");
    } catch {
      setStatus("copyFailed");
    }
  }

  async function save() {
    if (!imageHref) return;
    setStatus("saving");
    const png = await fetchPng(`${imageHref}&download=1`);
    if (!png) return setStatus("saveFailed");
    const url = URL.createObjectURL(png.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = png.name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setStatus(null);
  }

  return (
    <>
      <Button variant="ghost" onClick={copy}>
        {status === "copied" || status === "copyFailed" ? t(STATUS_COPY[status]) : t("링크 복사")}
      </Button>
      {imageHref ? (
        <Button variant="ghost" onClick={() => requireLogin(save)} disabled={status === "saving"} aria-busy={status === "saving" || undefined}>
          {status === "saving" || status === "saveFailed" ? t(STATUS_COPY[status]) : t("이미지 저장")}
        </Button>
      ) : null}
      <span className="v2-sr-only" role="status">
        {status ? t(STATUS_COPY[status]) : ""}
      </span>
    </>
  );
}

"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useEffect, useRef } from "react";

const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";
const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

interface TurnstileApi {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      "before-interactive-callback"?: () => void;
      "after-interactive-callback"?: () => void;
    },
  ): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function buildTurnstileFetchOptions(token?: string) {
  const normalized = token?.trim();
  if (!normalized) return undefined;
  return {
    headers: {
      "X-Turnstile-Token": normalized,
    },
  };
}

interface TurnstileWidgetProps {
  required: boolean;
  resetKey: number;
  onToken: (token: string | undefined) => void;
  action?: string;
  siteKey?: string;
  /** Fired when the challenge needs (true) or no longer needs (false) the person to interact with it. */
  onInteractive?: (needed: boolean) => void;
}

export function TurnstileWidget({
  required,
  resetKey,
  onToken,
  action,
  siteKey: suppliedSiteKey,
  onInteractive,
}: TurnstileWidgetProps) {
    const t = useTranslations();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!required) return;

    const siteKey = (suppliedSiteKey ?? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)?.trim();
    if (!siteKey) {
      onToken(undefined);
      return;
    }

    let cancelled = false;
    let widgetId: string | undefined;
    let script: HTMLScriptElement | null = null;

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        callback: (token) => onToken(token),
        "expired-callback": () => onToken(undefined),
        "error-callback": () => onToken(undefined),
        "before-interactive-callback": () => onInteractive?.(true),
        "after-interactive-callback": () => onInteractive?.(false),
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget);
    }

    return () => {
      cancelled = true;
      script?.removeEventListener("load", renderWidget);
      if (widgetId && window.turnstile) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [required, resetKey, onToken, action, suppliedSiteKey, onInteractive]);

  if (!required) return null;

  return (
    <div
      ref={containerRef}
      data-testid="turnstile-challenge"
      aria-label={t('보안 인증')}
    />
  );
}

// @vitest-environment jsdom

import { cleanup, render, waitFor } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  TurnstileWidget,
  buildTurnstileFetchOptions,
} from "../../src/app/[locale]/(armory)/turnstile-widget";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete (window as typeof window & { turnstile?: unknown }).turnstile;
});

describe("Turnstile client boundary", () => {
  it("omits the auth header until a solved token exists", () => {
    expect(buildTurnstileFetchOptions(undefined)).toBeUndefined();
    expect(buildTurnstileFetchOptions("")).toBeUndefined();
    expect(buildTurnstileFetchOptions(" solved-token ")).toEqual({
      headers: {
        "X-Turnstile-Token": "solved-token",
      },
    });
  });

  it("renders nothing for the normal low-risk path", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "fixture-site-key");
    const { container } = render(
      <TurnstileWidget required={false} resetKey={0} onToken={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders Cloudflare Turnstile only after the server requires a challenge", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "fixture-site-key");
    const onToken = vi.fn();
    const renderWidget = vi.fn((_element: HTMLElement, options: Record<string, unknown>) => {
      (options.callback as (token: string) => void)("fixture-solved-token");
      return "widget-id";
    });
    const removeWidget = vi.fn();

    (window as typeof window & {
      turnstile?: {
        render: typeof renderWidget;
        remove: typeof removeWidget;
      };
    }).turnstile = {
      render: renderWidget,
      remove: removeWidget,
    };

    const { getByTestId, unmount } = render(
      <TurnstileWidget required resetKey={0} onToken={onToken} />,
    );

    expect(getByTestId("turnstile-challenge")).toBeTruthy();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(1));
    expect(renderWidget).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        sitekey: "fixture-site-key",
      }),
    );
    expect(onToken).toHaveBeenCalledWith("fixture-solved-token");

    unmount();
    expect(removeWidget).toHaveBeenCalledWith("widget-id");
  });
});

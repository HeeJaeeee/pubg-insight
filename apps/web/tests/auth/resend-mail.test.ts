import { describe, expect, it, vi } from "vitest";

import type { MailMessage } from "../../src/auth/mailpit";

const message: MailMessage = {
  to: "player@example.test",
  subject: "[PUBG Insight] 이메일 인증 안내",
  text: "verification-link",
  html: "<p>verification-link</p>",
};

describe("Production auth mail provider", () => {
  it("selects Mailpit for local and parity, and Resend for production", async () => {
    const { createAuthMailProvider } = await import("../../src/auth/mail");
    const mailpit = { send: vi.fn() };
    const resend = { send: vi.fn() };
    const createMailpit = vi.fn().mockResolvedValue(mailpit);
    const createResend = vi.fn().mockReturnValue(resend);

    await expect(
      createAuthMailProvider(
        { APP_ENV: "local" },
        { createMailpit, createResend },
      ),
    ).resolves.toBe(mailpit);
    await expect(
      createAuthMailProvider(
        { APP_ENV: "parity" },
        { createMailpit, createResend },
      ),
    ).resolves.toBe(mailpit);
    await expect(
      createAuthMailProvider(
        {
          APP_ENV: "production",
          RESEND_API_KEY: "resend-secret-key",
          RESEND_FROM: "PUBG Insight <no-reply@pubginsight.com>",
        },
        { createMailpit, createResend },
      ),
    ).resolves.toBe(resend);

    expect(createMailpit).toHaveBeenCalledTimes(2);
    expect(createResend).toHaveBeenCalledWith({
      apiKey: "resend-secret-key",
      from: "PUBG Insight <no-reply@pubginsight.com>",
    });
  });

  it("fails closed when production Resend configuration is incomplete", async () => {
    const { createAuthMailProvider } = await import("../../src/auth/mail");
    const deps = {
      createMailpit: vi.fn(),
      createResend: vi.fn(),
    };

    await expect(
      createAuthMailProvider(
        {
          APP_ENV: "production",
          RESEND_FROM: "PUBG Insight <no-reply@pubginsight.com>",
        },
        deps,
      ),
    ).rejects.toThrow(/RESEND_API_KEY/);

    await expect(
      createAuthMailProvider(
        {
          APP_ENV: "production",
          RESEND_API_KEY: "resend-secret-key",
        },
        deps,
      ),
    ).rejects.toThrow(/RESEND_FROM/);

    expect(deps.createMailpit).not.toHaveBeenCalled();
    expect(deps.createResend).not.toHaveBeenCalled();
  });

  it("uses Resend native fetch and redacts failure logs and provider bodies", async () => {
    const { createResendProvider } = await import("../../src/auth/resend");
    const responseText = vi.fn().mockResolvedValue("provider-private-response-body");
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: responseText,
      json: vi.fn(),
    });
    const logger = vi.fn();
    const provider = createResendProvider({
      apiKey: "resend-secret-key",
      from: "PUBG Insight <no-reply@pubginsight.com>",
      fetchFn,
      logger,
    });

    await expect(provider.send(message)).resolves.toEqual({
      ok: false,
      code: "delivery_failed",
    });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual(
      expect.objectContaining({
        Authorization: "Bearer resend-secret-key",
        "Content-Type": "application/json",
      }),
    );
    expect(JSON.parse(String(init.body))).toEqual({
      from: "PUBG Insight <no-reply@pubginsight.com>",
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    expect(logger).toHaveBeenCalledWith({
      event: "mail_delivery_failed",
      code: "delivery_failed",
      provider: "resend",
    });
    const logged = JSON.stringify(logger.mock.calls);
    expect(logged).not.toContain("resend-secret-key");
    expect(logged).not.toContain(message.to);
    expect(logged).not.toContain(message.text);
    expect(logged).not.toContain("provider-private-response-body");
    expect(logged).not.toContain("Bearer");
    expect(responseText).not.toHaveBeenCalled();
    await expect(fetchFn.mock.results[0].value).resolves.toEqual(
      expect.objectContaining({ ok: false }),
    );
  });

  it("returns the Resend message id only after a successful response", async () => {
    const { createResendProvider } = await import("../../src/auth/resend");
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ id: "resend-message-id" }),
    });
    const provider = createResendProvider({
      apiKey: "resend-secret-key",
      from: "PUBG Insight <no-reply@pubginsight.com>",
      fetchFn,
    });

    await expect(provider.send(message)).resolves.toEqual({
      ok: true,
      messageId: "resend-message-id",
    });
  });
});

import { describe, expect, it, vi } from "vitest";

import { createMailpitProvider, type MailMessage } from "../../src/auth/mailpit";

const message: MailMessage = {
  to: "player@example.test",
  subject: "[PUBG Insight] 이메일 인증 안내",
  text: "verification-link",
};

describe("MailProvider boundary", () => {
  it("returns explicit success only after SMTP send resolves", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "local-id" });
    const provider = createMailpitProvider({ sendMail });

    await expect(provider.send(message)).resolves.toEqual({ ok: true, messageId: "local-id" });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: message.to,
        subject: message.subject,
        text: message.text,
      }),
    );
  });

  it("returns explicit failure and never reports success after SMTP rejection", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("Mailpit unavailable"));
    const provider = createMailpitProvider({ sendMail });

    await expect(provider.send(message)).resolves.toEqual({
      ok: false,
      code: "delivery_failed",
    });
  });

  it("does not log message body or recipient on delivery failure", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("smtp failure"));
    const logger = vi.fn();
    const provider = createMailpitProvider({ sendMail, logger });

    await provider.send(message);
    expect(logger).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mail_delivery_failed", code: "delivery_failed" }),
    );
    expect(JSON.stringify(logger.mock.calls)).not.toContain(message.to);
    expect(JSON.stringify(logger.mock.calls)).not.toContain(message.text);
  });
});

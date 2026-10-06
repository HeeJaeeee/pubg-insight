import type { MailMessage, MailSendResult } from "@/auth/mailpit";

interface ResendFailureEvent {
  event: "mail_delivery_failed";
  code: "delivery_failed";
  provider: "resend";
}

interface ResendProviderOptions {
  apiKey: string;
  from: string;
  fetchFn?: typeof fetch;
  logger?: (event: ResendFailureEvent) => void;
}

export function createResendProvider({
  apiKey,
  from,
  fetchFn = fetch,
  logger,
}: ResendProviderOptions) {
  return {
    async send(message: MailMessage): Promise<MailSendResult> {
      try {
        const response = await fetchFn("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: message.to,
            subject: message.subject,
            text: message.text,
            ...(message.html ? { html: message.html } : {}),
          }),
        });

        if (!response.ok) {
          logger?.({
            event: "mail_delivery_failed",
            code: "delivery_failed",
            provider: "resend",
          });
          return { ok: false, code: "delivery_failed" };
        }

        const payload = (await response.json()) as { id?: unknown };
        return {
          ok: true,
          messageId: typeof payload.id === "string" ? payload.id : undefined,
        };
      } catch {
        logger?.({
          event: "mail_delivery_failed",
          code: "delivery_failed",
          provider: "resend",
        });
        return { ok: false, code: "delivery_failed" };
      }
    },
  };
}

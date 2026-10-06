export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface MailSendResult {
  ok: boolean;
  messageId?: string;
  code?: "delivery_failed";
}

interface MailTransport {
  sendMail(input: MailMessage): Promise<{ messageId?: string }>;
}

interface MailpitOptions {
  sendMail: (input: MailMessage) => Promise<{ messageId?: string }>;
  logger?: (event: { event: "mail_delivery_failed"; code: "delivery_failed" }) => void;
}

export function createMailpitProvider({ sendMail, logger }: MailpitOptions) {
  const transport: MailTransport = { sendMail };
  return {
    async send(message: MailMessage): Promise<MailSendResult> {
      try {
        const result = await transport.sendMail(message);
        return { ok: true, messageId: result.messageId };
      } catch {
        logger?.({ event: "mail_delivery_failed", code: "delivery_failed" });
        return { ok: false, code: "delivery_failed" };
      }
    },
  };
}

export async function createLocalMailpitProvider() {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "localhost",
    port: Number(process.env.SMTP_PORT ?? "51025"),
    secure: false,
  });
  return createMailpitProvider({
    sendMail: (message) =>
      transport.sendMail({
        from: process.env.SMTP_FROM ?? "no-reply@local.pubg-insight.test",
        ...message,
      }),
  });
}

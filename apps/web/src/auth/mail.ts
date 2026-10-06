import { createLocalMailpitProvider, type MailMessage, type MailSendResult } from "@/auth/mailpit";
import { createResendProvider } from "@/auth/resend";

type EnvInput = NodeJS.ProcessEnv | Record<string, string | undefined>;

interface AuthMailProvider {
  send(message: MailMessage): Promise<MailSendResult>;
}

interface AuthMailProviderFactories {
  createMailpit?: () => Promise<AuthMailProvider>;
  createResend?: (options: { apiKey: string; from: string }) => AuthMailProvider;
}

const requiredProductionMailValue = (env: EnvInput, name: "RESEND_API_KEY" | "RESEND_FROM") => {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing required production mail environment variable: ${name}`);
  return value;
};

export async function createAuthMailProvider(
  env: EnvInput = process.env,
  factories: AuthMailProviderFactories = {},
): Promise<AuthMailProvider> {
  const environment = env.APP_ENV ?? "local";

  if (environment === "production") {
    const apiKey = requiredProductionMailValue(env, "RESEND_API_KEY");
    const from = requiredProductionMailValue(env, "RESEND_FROM");
    return (factories.createResend ?? createResendProvider)({ apiKey, from });
  }

  if (environment === "local" || environment === "parity") {
    return (factories.createMailpit ?? createLocalMailpitProvider)();
  }

  throw new Error(`Invalid APP_ENV for auth mail provider: ${environment}`);
}

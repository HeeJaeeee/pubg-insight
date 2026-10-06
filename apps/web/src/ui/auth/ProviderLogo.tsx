/**
 * OAuth provider marks for the sign-in buttons (decorative; the button label names the provider).
 * - Google: the multicolor "G" from Google Identity Services sign-in branding.
 * - Discord: the Clyde symbol from the Discord brand kit (Blurple).
 * - Kakao: the Kakao Login design guide's black speech-bubble symbol on Kakao yellow.
 * Colours live in ui/tokens.css (--brand-*), the only UI source allowed to declare raw colours.
 * Shapes and colours are unmodified, as the providers' brand guidelines require.
 */
export type OAuthProvider = "google" | "discord" | "kakao";

export const OAUTH_LABEL: Readonly<Record<OAuthProvider, string>> = {
  google: "Google로 계속하기",
  discord: "Discord로 계속하기",
  kakao: "카카오톡으로 계속하기",
};

export function ProviderLogo({ provider, size = 18 }: { provider: OAuthProvider; size?: number }) {
  const common = { width: size, height: size, "aria-hidden": true, focusable: false, "data-provider-logo": provider } as const;
  if (provider === "google") {
    return (
      <svg {...common} viewBox="0 0 48 48">
        <path style={{ fill: "var(--brand-google-red)" }} d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path style={{ fill: "var(--brand-google-blue)" }} d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path style={{ fill: "var(--brand-google-yellow)" }} d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path style={{ fill: "var(--brand-google-green)" }} d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    );
  }
  if (provider === "discord") {
    return (
      <svg {...common} viewBox="0 -15 127.14 126.36">
        <path
          style={{ fill: "var(--brand-discord)" }}
          d="M107.7 8.07A105.15 105.15 0 0 0 81.47 0a72.06 72.06 0 0 0-3.36 6.83 97.68 97.68 0 0 0-29.11 0A72.37 72.37 0 0 0 45.64 0a105.89 105.89 0 0 0-26.25 8.09C2.79 32.65-1.71 56.6.54 80.21a105.73 105.73 0 0 0 32.17 16.15 77.7 77.7 0 0 0 6.89-11.11 68.42 68.42 0 0 1-10.85-5.18c.91-.66 1.8-1.34 2.66-2a75.57 75.57 0 0 0 64.32 0c.87.71 1.76 1.39 2.66 2a68.68 68.68 0 0 1-10.87 5.19 77 77 0 0 0 6.89 11.1 105.25 105.25 0 0 0 32.19-16.14c2.64-27.38-4.51-51.11-18.9-72.15ZM42.45 65.69C36.18 65.69 31 60 31 53s5-12.74 11.43-12.74S54 46 53.89 53s-5.05 12.69-11.44 12.69Zm42.24 0C78.41 65.69 73.25 60 73.25 53s5-12.74 11.44-12.74S96.23 46 96.12 53s-5.04 12.69-11.43 12.69Z"
        />
      </svg>
    );
  }
  // Black bubble on the Kakao yellow tile so the mark stays visible on dark buttons.
  return (
    <svg {...common} viewBox="0 0 256 256">
      <rect width="256" height="256" rx="56" style={{ fill: "var(--brand-kakao-container)" }} />
      <path
        transform="translate(28 22) scale(0.78)"
        style={{ fill: "var(--brand-kakao-symbol)" }}
        d="M128 36C70.562 36 24 72.713 24 118c0 29.279 19.466 54.97 48.748 69.477-1.593 5.494-10.237 35.344-10.581 37.689 0 0-.207 1.762.934 2.434s2.483.15 2.483.15c3.272-.457 37.943-24.811 43.944-29.04 5.995.849 12.168 1.29 18.472 1.29 57.438 0 104-36.712 104-82 0-45.287-46.562-82-104-82z"
      />
    </svg>
  );
}

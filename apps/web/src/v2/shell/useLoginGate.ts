"use client";
import { useAuthSession } from "@/api/authQuery";
import { LOGIN_PROMPT_EVENT } from "@/v2/shell/LoginPrompt";

/**
 * Member-only actions stay visible for guests: `requireLogin(run)` runs the action when signed in and otherwise
 * asks the guest to sign in (dialog), and the login page then returns to this very address (path + query) afterwards.
 */
export function useLoginGate() {
  const session = useAuthSession();
  const signedIn = Boolean(session.data?.session);
  const requireLogin = (run: () => void) => {
    if (session.isPending) return; // session still loading: a member must not be sent to login
    if (signedIn) return run();
    const here = `${window.location.pathname.replace(/^\/(en|ko)(?=\/|$)/, "")}${window.location.search}` || "/";
    window.dispatchEvent(new CustomEvent(LOGIN_PROMPT_EVENT, { detail: here }));
  };
  return { signedIn, requireLogin };
}

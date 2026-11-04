"use client";
import { useAuthSession } from "@/api/authQuery";
import { useRouter } from "@/i18n/navigation";
import { V2_ROUTES } from "@/v2/data/paths";

/**
 * Member-only actions stay visible for guests: `requireLogin(run)` runs the action when signed in and otherwise
 * opens the login page, which returns to this very address (path + query) afterwards.
 */
export function useLoginGate() {
  const session = useAuthSession();
  const router = useRouter();
  const signedIn = Boolean(session.data?.session);
  const requireLogin = (run: () => void) => {
    if (session.isPending) return; // session still loading: a member must not be sent to login
    if (signedIn) return run();
    const here = `${window.location.pathname.replace(/^\/(en|ko)(?=\/|$)/, "")}${window.location.search}` || "/";
    router.push(`${V2_ROUTES.login}?next=${encodeURIComponent(here)}`);
  };
  return { signedIn, requireLogin };
}

import { useQuery } from "@tanstack/react-query";
import { authClient } from "@/auth/client";

export function useAuthSession() {
  return useQuery({
    queryKey: ["auth", "session"],
    queryFn: async () => {
      try {
        const res = await authClient.getSession();
        return res.data ?? null;
      } catch {
        return null;
      }
    },
    staleTime: 30_000,
  });
}

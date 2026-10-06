import { createHash } from "node:crypto";

export interface HibpResult {
  compromised: boolean;
  remoteUnavailable?: boolean;
}

export interface HibpChecker {
  check(password: string): Promise<HibpResult>;
}

interface HibpOptions {
  request: (prefix: string) => Promise<string>;
}

export function createHibpChecker({ request }: HibpOptions): HibpChecker {
  return {
    async check(password) {
      const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
      const prefix = digest.slice(0, 5);
      const suffix = digest.slice(5);
      try {
        const response = await request(prefix);
        const compromised = response.split(/\r?\n/).some((line) => {
          const [remoteSuffix] = line.trim().split(":");
          return remoteSuffix?.toUpperCase() === suffix;
        });
        return { compromised };
      } catch {
        return { compromised: false, remoteUnavailable: true };
      }
    },
  };
}

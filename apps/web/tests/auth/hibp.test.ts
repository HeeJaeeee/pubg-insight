import { describe, expect, it } from "vitest";

import { createHibpChecker } from "../../src/auth/hibp";

describe("HIBP k-anonymity boundary", () => {
  it("sends only a five-character SHA-1 prefix and never the password/full hash", async () => {
    let requested = "";
    const checker = createHibpChecker({
      request: async (prefix) => {
        requested = prefix;
        return "";
      },
    });
    await expect(checker.check("password with spaces")).resolves.toEqual({ compromised: false });
    expect(requested).toMatch(/^[0-9A-F]{5}$/);
  });

  it("detects a compromised suffix returned by HIBP", async () => {
    const password = "password with spaces";
    const crypto = await import("node:crypto");
    const digest = crypto.createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
    const checker = createHibpChecker({ request: async () => `${digest.slice(5)}:42\n` });
    await expect(checker.check(password)).resolves.toEqual({ compromised: true });
  });

  it("fails open only for remote outage and returns structured outage evidence", async () => {
    const checker = createHibpChecker({
      request: async () => {
        throw new Error("timeout");
      },
    });
    await expect(checker.check("password with spaces")).resolves.toMatchObject({
      compromised: false,
      remoteUnavailable: true,
    });
  });
});

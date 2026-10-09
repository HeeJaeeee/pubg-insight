import { describe, expect, it } from "vitest";

import UnmatchedPage from "@/app/[locale]/(armory)/[...rest]/page";
import { formatDuration } from "@/v2/model/player";

describe("duration formatting", () => {
  it("rounds the total first so seconds never reach 60", () => {
    expect(formatDuration(839.6, "ko")).toBe("14분 00초");
    expect(formatDuration(839.6, "en")).toBe("14m 00s");
    expect(formatDuration(59.6, "ko")).toBe("1분 00초");
    expect(formatDuration(618.4, "ko")).toBe("10분 18초");
    expect(formatDuration(-3, "ko")).toBe("0분 00초");
  });
});

describe("unmatched locale URLs", () => {
  it("end in notFound() so the v2 404 renders with a 404 status", () => {
    expect(() => UnmatchedPage()).toThrowError(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

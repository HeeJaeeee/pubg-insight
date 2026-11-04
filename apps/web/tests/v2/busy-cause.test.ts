import { describe, expect, it } from "vitest";

import { busyCause } from "../../src/api/product";

describe("busyCause", () => {
  it("separates PUBG data trouble, no connection and plain overload", () => {
    expect(busyCause({ status: 502, detail: { code: "UPSTREAM_UNAVAILABLE" } })).toBe("upstream");
    expect(busyCause({ status: 503, detail: { code: "UPSTREAM_AUTHENTICATION_FAILED" } })).toBe("upstream");
    expect(busyCause({ status: 0 })).toBe("network");
    expect(busyCause({ status: 503 })).toBe("crowded");
  });
});

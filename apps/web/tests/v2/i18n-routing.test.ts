import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import proxy from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

describe("locale proxy behind standalone container hosts", () => {
  it("keeps default-locale rewrites internal and retains query parameters", () => {
    vi.stubEnv("HOSTNAME", "0.0.0.0");
    const response = proxy(new NextRequest("http://localhost:3100/v2/compare?p=steam%3APlayerOne"));
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://0.0.0.0:3100/ko/v2/compare?p=steam%3APlayerOne");
    expect(response.headers.get("location")).toBeNull();
  });
  it("canonicalizes an explicit default prefix once and retains English routes", () => {
    const korean = proxy(new NextRequest("http://localhost:3100/ko/v2/compare?p=steam%3APlayerOne"));
    expect(korean.status).toBe(307);
    expect(new URL(korean.headers.get("location")!).pathname).toBe("/v2/compare");
    const english = proxy(new NextRequest("http://localhost:3100/en/v2/compare"));
    expect(english.headers.get("location")).toBeNull();
    expect(english.headers.get("x-middleware-rewrite")).toBeNull();
  });
});

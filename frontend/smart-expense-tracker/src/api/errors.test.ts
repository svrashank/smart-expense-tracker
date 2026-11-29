import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { ApiError, errorMessage, retryAfterSeconds } from "./errors";

// An AxiosError shaped like what the backend sends back.
function httpError(status: number, data: unknown, headers: Record<string, string> = {}) {
  const config = { headers: new AxiosHeaders() };
  const response = { status, statusText: "", data, headers, config } as AxiosResponse;
  return new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_RESPONSE", config, null, response);
}

describe("errorMessage", () => {
  it("shows the backend's {code, detail} sentence as-is", () => {
    expect(errorMessage(httpError(409, { code: "USER_EXISTS", detail: "User already exists. Please login." }))).toBe(
      "User already exists. Please login."
    );
  });

  it("falls back to the status for FastAPI's 422 list-style detail", () => {
    expect(errorMessage(httpError(422, { detail: [{ loc: ["body", "amount"], msg: "Input should be greater than 0" }] }))).toBe(
      "Request failed (422)."
    );
  });

  it("explains a network failure instead of showing a status", () => {
    const offline = new AxiosError("Network Error", "ERR_NETWORK");
    expect(errorMessage(offline)).toBe("Can't reach the server. Check your connection and try again.");
  });

  it("passes our own ApiError messages through", () => {
    expect(errorMessage(new ApiError("Pick a category.", 422))).toBe("Pick a category.");
  });

  it("never leaks a raw exception message", () => {
    expect(errorMessage(new TypeError("Cannot read properties of undefined"))).toBe("Something went wrong. Please try again.");
  });
});

describe("retryAfterSeconds (B-15 login throttling)", () => {
  const tooMany = { code: "TOO_MANY_ATTEMPTS", detail: "Too many login attempts. Please try again later." };

  it("reads delta-seconds from a 429", () => {
    expect(retryAfterSeconds(httpError(429, tooMany, { "retry-after": "900" }))).toBe(900);
  });

  it("rounds fractional seconds up, so the button never unlocks early", () => {
    expect(retryAfterSeconds(httpError(429, tooMany, { "retry-after": "12.2" }))).toBe(13);
  });

  it("accepts the HTTP-date form of Retry-After", () => {
    const now = new Date();
    vi.setSystemTime(new Date("2026-11-15T12:00:00Z"));
    try {
      expect(retryAfterSeconds(httpError(429, tooMany, { "retry-after": "Sun, 15 Nov 2026 12:01:30 GMT" }))).toBe(90);
    } finally {
      vi.setSystemTime(now);
    }
  });

  it("is null for anything that isn't a usable 429", () => {
    expect(retryAfterSeconds(httpError(401, { detail: "Invalid email or password." }, { "retry-after": "60" }))).toBeNull();
    expect(retryAfterSeconds(httpError(429, tooMany))).toBeNull(); // header missing (e.g. not exposed via CORS)
    expect(retryAfterSeconds(httpError(429, tooMany, { "retry-after": "soon" }))).toBeNull();
    expect(retryAfterSeconds(new Error("boom"))).toBeNull();
  });

  it("never returns a negative wait", () => {
    expect(retryAfterSeconds(httpError(429, tooMany, { "retry-after": "-5" }))).toBe(0);
  });
});

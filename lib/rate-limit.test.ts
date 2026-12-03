import { describe, expect, it } from "vitest"
import { isRateLimited, rateLimitKey } from "./rate-limit"

describe("rateLimitKey", () => {
  it("keys on the first x-forwarded-for hop, not the session cookie", () => {
    const headers = new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })
    expect(rateLimitKey("search", headers, "session-a")).toBe("search:1.2.3.4")
    expect(rateLimitKey("search", headers, "session-b")).toBe("search:1.2.3.4")
  })

  it("prefers x-real-ip over a forged x-forwarded-for", () => {
    const headers = new Headers({ "x-real-ip": "5.6.7.8", "x-forwarded-for": "9.9.9.9" })
    expect(rateLimitKey("search", headers, null)).toBe("search:5.6.7.8")
  })

  it("keeps search and extract in separate buckets", () => {
    const headers = new Headers({ "x-forwarded-for": "1.2.3.4" })
    expect(rateLimitKey("search", headers, null)).not.toBe(
      rateLimitKey("extract", headers, null),
    )
  })

  it("falls back to the session id, then to anonymous", () => {
    const headers = new Headers()
    expect(rateLimitKey("search", headers, "abc")).toBe("search:abc")
    expect(rateLimitKey("search", headers, null)).toBe("search:anonymous")
  })
})

describe("isRateLimited", () => {
  it("allows `limit` hits per window and lets the client back in after it", () => {
    const key = "test:window"
    for (let i = 0; i < 3; i++) expect(isRateLimited(key, 3, 1000, 0)).toBe(false)
    expect(isRateLimited(key, 3, 1000, 500)).toBe(true)
    expect(isRateLimited(key, 3, 1000, 1000)).toBe(false)
  })
})

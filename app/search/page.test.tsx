import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { isRateLimited, rateLimitKey } from "@/lib/rate-limit"

const searchReceipts = vi.fn(async () => [])
const reqHeaders = new Headers({ "x-forwarded-for": "10.8.8.8" })
vi.mock("next/headers", () => ({ headers: async () => reqHeaders }))
vi.mock("@/lib/search", () => ({ searchReceipts }))
vi.mock("@/lib/session", () => ({
  getSessionId: async () => null,
  DEMO_SESSION_ID: "__demo__",
}))
vi.mock("@/lib/i18n", async () => {
  // lib/i18n imports "server-only"; reuse its real English dict without it.
  vi.doMock("server-only", () => ({}))
  const real = await vi.importActual<typeof import("@/lib/i18n")>("@/lib/i18n")
  return { getDict: async () => real.dicts.en }
})

const { default: SearchPage } = await import("./page")

describe("/search page", () => {
  it("shows the rate-limit message and skips Voyage once the search budget is spent", async () => {
    const key = rateLimitKey("search", reqHeaders, null)
    while (!isRateLimited(key, 20, 60_000)) {
      // fill the shared "search" bucket
    }
    const html = renderToStaticMarkup(
      await SearchPage({ searchParams: Promise.resolve({ q: "tottus" }) }),
    )
    expect(html).toContain("Too many searches")
    expect(searchReceipts).not.toHaveBeenCalled()
  })
})

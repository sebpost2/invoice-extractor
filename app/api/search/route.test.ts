import { describe, expect, it, vi } from "vitest"

const searchReceipts = vi.fn()
vi.mock("@/lib/search", () => ({ searchReceipts, DEFAULT_SEARCH_LIMIT: 10 }))
vi.mock("@/lib/session", () => ({ getSessionId: async () => "route-test" }))
vi.mock("@/lib/i18n", () => ({
  getDict: async () => ({ search: { errGeneric: "generic search error" } }),
}))

const { POST } = await import("./route")

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/search", {
      method: "POST",
      headers: { "x-forwarded-for": "10.9.9.9" },
      body: JSON.stringify(body),
    }),
  )
}

describe("POST /api/search", () => {
  it("returns a generic message, not the upstream error, when search fails", async () => {
    searchReceipts.mockImplementation(async () => {
      throw new Error("Voyage 401: secret key detail")
    })
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await post({ query: "tottus" })
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "generic search error" })
    expect(logged).toHaveBeenCalled()
  })
})

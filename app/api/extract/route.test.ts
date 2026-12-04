import Groq from "groq-sdk"
import { describe, expect, it, vi } from "vitest"

const create = vi.fn()
vi.mock("@/lib/groq", () => ({ groq: { chat: { completions: { create } } } }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/embeddings", () => ({ embedReceipt: vi.fn(), toPgvectorLiteral: vi.fn() }))
vi.mock("@/lib/session", () => ({
  getSessionId: async () => "extract-route-test",
  ensureSessionId: async () => ({ sessionId: "extract-route-test", isNew: false }),
  buildSessionCookieHeader: () => "",
}))
vi.mock("@/lib/i18n", () => ({
  getDict: async () => ({
    api: { errDemoLimit: "daily limit", errExtractionFailed: "generic failure" },
  }),
}))

const { POST } = await import("./route")

function upload() {
  const form = new FormData()
  form.append("receipt", new File([new Uint8Array([1, 2, 3])], "r.png", { type: "image/png" }))
  return POST(new Request("http://localhost/api/extract", { method: "POST", body: form }))
}

describe("POST /api/extract", () => {
  it("says the demo hit its usage limit when Groq answers 429, without retrying", async () => {
    create.mockRejectedValueOnce(
      new Groq.RateLimitError(429, undefined, "rate limited", new Headers()),
    )
    vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await upload()
    expect(res.status).toBe(429)
    expect(await res.text()).toBe("daily limit")
    expect(create.mock.calls[0][1]).toEqual({ maxRetries: 0 })
  })

  it("keeps the generic message for other Groq failures", async () => {
    create.mockRejectedValueOnce(new Error("model unavailable"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await upload()
    expect(res.status).toBe(502)
    expect(await res.text()).toBe("generic failure")
  })
})

import { cookies } from "next/headers"
import { randomUUID } from "crypto"
import { isValidSessionId } from "./session-id"

const COOKIE_NAME = "iex_session"
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

export const DEMO_SESSION_ID = "__demo__"

// Returns null for a missing cookie and for any value we did not mint
// ourselves (see isValidSessionId) — callers then fall back to demo-only.
export async function getSessionId(): Promise<string | null> {
  const store = await cookies()
  const value = store.get(COOKIE_NAME)?.value
  return isValidSessionId(value) ? value : null
}

// Builds the raw Set-Cookie header value. Used instead of cookies().set()
// for routes returning a streaming Response, where Next.js does not
// reliably flush the mutable cookie store onto the outgoing headers.
export function buildSessionCookieHeader(sessionId: string): string {
  return `${COOKIE_NAME}=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ONE_YEAR_SECONDS}`
}

export async function ensureSessionId(): Promise<{
  sessionId: string
  isNew: boolean
}> {
  const store = await cookies()
  const existing = store.get(COOKIE_NAME)?.value
  // A forged/invalid cookie is treated like no cookie: a fresh id replaces it.
  if (isValidSessionId(existing)) return { sessionId: existing, isNew: false }

  const newId = randomUUID()
  store.set(COOKIE_NAME, newId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  })
  return { sessionId: newId, isNew: true }
}

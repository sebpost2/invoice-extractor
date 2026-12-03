// Pure session-id helpers. Kept free of `next/headers` so they can be
// unit-tested without a request context (same split as lib/i18n-lang.ts).

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Session ids are always minted server-side with randomUUID(). The cookie is
// client-controlled, so anything that is not UUID-shaped is rejected — most
// importantly the reserved demo id ("__demo__"), which would otherwise let a
// visitor write receipts into the demo set that every other visitor sees.
export function isValidSessionId(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value)
}

/**
 * POST /api/search
 * Body: { query: string, limit?: number }
 * Returns: { hits: SearchHit[] }
 *
 * Scoped to the user's session cookie + the demo set. Returns 400 on
 * an empty query, 500 on Voyage/database errors with a generic localized
 * message (the real error is only logged server-side).
 */

import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { searchReceipts, DEFAULT_SEARCH_LIMIT } from "@/lib/search";
import { isSearchRateLimited } from "@/lib/rate-limit";
import { getDict } from "@/lib/i18n";

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  if (isSearchRateLimited(req.headers, sessionId)) {
    return NextResponse.json(
      { error: "too many requests, try again in a minute" },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const obj = body as Record<string, unknown>;
  const query = typeof obj.query === "string" ? obj.query.trim() : "";
  if (!query) {
    return NextResponse.json(
      { error: "query is required and must be a non-empty string" },
      { status: 400 },
    );
  }

  const limit =
    typeof obj.limit === "number" && Number.isInteger(obj.limit) && obj.limit > 0
      ? Math.min(obj.limit, 20)
      : DEFAULT_SEARCH_LIMIT;

  try {
    const hits = await searchReceipts(query, sessionId, limit);
    return NextResponse.json({ hits });
  } catch (err) {
    console.error("[/api/search] failed:", err);
    const t = await getDict();
    return NextResponse.json({ error: t.search.errGeneric }, { status: 500 });
  }
}

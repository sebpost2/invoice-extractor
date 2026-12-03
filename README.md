**[English](README.md) · [Español](README.es.md)**

---

# Invoice Extractor

[![ci](https://github.com/sebpost2/invoice-extractor/actions/workflows/ci.yml/badge.svg)](https://github.com/sebpost2/invoice-extractor/actions/workflows/ci.yml)

Web app that extracts structured data from Peruvian receipts and invoices using a vision LLM. Upload an image and the model reads the vendor, tax ID (RUC), document type and number, date, subtotal, VAT (IGV), total and line items. The fields show up on screen while the model is still writing. The result is checked, saved to Postgres, and shown in a list, a dashboard, a semantic search page and a CSV export. The prompt also handles Chilean documents (RUT, IVA, CLP).

Author: [sebpost2](https://github.com/sebpost2)

**[Live demo](https://invoice-extractor-gules.vercel.app)** · No sign-up · Anonymous cookie-based session

---

## Highlights

- **Streaming extraction**: the server forwards the model's output as it arrives. The browser parses the incomplete JSON with `partial-json` and fills in each field.
- **Validation before saving**: the model's JSON is coerced into a fixed shape before the insert. A value that doesn't fit (an amount like `"S/ 12.50"`, a date like `2024-02-30`) is saved as `null`.
- **Receipt page**: the original image, the extracted fields, the line items, the extraction time in ms and the raw model response.
- **Dashboard**: this month vs. last month, all-time total, average per receipt, top vendor, spend by vendor (donut, top 5 + "Others") and spend by month (bars), with Recharts. Totals use the most common currency. Receipts in other currencies are listed apart, not added in.
- **Semantic search**: free-form queries (`"energy drinks"`, `"end-of-month groceries"`) are embedded with Voyage AI and matched against receipt embeddings in pgvector.
- **CSV export**: one row per receipt, without line items. It has a UTF-8 BOM so Excel shows accents correctly, and text cells are escaped against formula injection.
- **No login**: a `httpOnly` cookie with a UUID, set on the first upload. Lists, dashboard, search and export show that visitor's receipts plus a shared demo set.
- **English / Spanish**: a toggle saved in a cookie. The default comes from the browser's `Accept-Language`.
- **Rate limiting**: 5 extractions and 20 searches per minute per client, in memory. The `/search` page and `POST /api/search` share the search budget.

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL + `pgvector` |
| ORM | Prisma 7 with `@prisma/adapter-pg`; raw SQL for the vector column |
| LLM | `qwen/qwen3.8-27b` (vision) via Groq SDK |
| Embeddings | Voyage AI `voyage-3.5-lite` (1024 dimensions) |
| Streaming | `ReadableStream` + `partial-json` |
| Charts | Recharts |
| Tests / CI | Vitest, ESLint, `tsc`, GitHub Actions |
| Deploy | Vercel |

## How it works

```
Browser                         POST /api/extract                     Groq
(StreamingUploader)             (route handler)                       (vision model)
   │                                   │                                 │
   │── multipart: image ──────────────>│                                 │
   │                                   │── chat completion, stream ─────>│
   │                                   │<───────────── JSON text deltas ─│
   │<── text/plain chunks ─────────────│
   │    partial-json → render fields   │
   │                                   │  model done:
   │                                   │  parse → normalize → INSERT ──> Postgres
   │                                   │  embed (Voyage) → UPDATE ─────> Postgres
   │<── stream closes ─────────────────│
   │    redirect to /receipt/[id]
```

1. The client uploads the image with `fetch` and `FormData`.
2. The route handler checks the rate limit and the file (JPEG, PNG or WebP, max 4 MB). Then it opens a Groq stream with `response_format: json_object`, `temperature: 0.1` and reasoning off. If Groq rejects the call, the handler returns `502`.
3. The response is a chunked `text/plain` stream, not Server-Sent Events. The new receipt id goes in the `x-receipt-id` header. Each Groq chunk is forwarded as is.
4. The client adds the chunks to a buffer, parses it with `partial-json` and updates the fields.
5. When the model is done, the server parses the full text, normalizes it, saves the row and tries to embed it. Only then does it close the stream, so the client never redirects to a receipt that doesn't exist yet. If parsing or saving fails, the stream ends with an error and the uploader shows it.

Everything lives in one table, `Receipt`, including the image (`Bytes`). Pages are server components that query Prisma directly.

## Semantic search

`/search` and `POST /api/search` take a free-form query and return the closest receipts by cosine similarity.

1. **When a receipt is saved**, `buildReceiptText` builds a line like `Proveedor / Vendor: … || Tipo / Type: … || Documento / Document: … || Ítems / Items: A, B`. The labels are in both languages so queries in either language match. The text is embedded with `input_type=document` and the vector is written with raw SQL.
2. **When searching**, the query is embedded with `input_type=query` and receipts are ordered by cosine distance (`embedding <=> $query`). The default limit is 5; the API accepts `limit` up to 20. Hits more than 0.05 below the best match are dropped, so you can get fewer results than the limit.
3. **Scope**: the visitor's receipts plus the demo set.

Notes:

- **`Unsupported("vector(1024)")` + raw SQL**: Prisma's query builder has no pgvector operators, so the column is read and written with raw SQL. `scripts/setup-pgvector.ts` creates the extension and an HNSW index (`vector_cosine_ops`).
- **A failed embedding doesn't lose the receipt**: if Voyage fails, the receipt is still saved and the error is logged. `npm run embed:backfill` embeds receipts without a vector. `npm run embed:backfill -- --force` re-embeds all of them, for example after changing `buildReceiptText`.

## Design decisions

- **Model output is untrusted input.** JSON mode and a low temperature make the output more regular. They don't guarantee the field types or the same result twice. `normalizeExtraction` coerces every field before the insert, and the raw response is kept in `rawExtraction` so mistakes are easy to check. CSV cells starting with `=`, `+`, `-` or `@` get a `'` prefix so spreadsheets don't run them as formulas.
- **`Decimal(12,2)` for amounts**: never `Float` for money.
- **Image stored as `Bytes` in Postgres** instead of a file store: simpler setup, no extra service.
- **No auth, no login**: a one-year `httpOnly` cookie with a server-generated UUID. Cookie values that aren't a UUID are ignored, so nobody can write into the `__demo__` set. The cookie is not access control: `/receipt/[id]` opens for anyone with the link, on purpose.
- **Top 5 + "Others"** in the donut chart, so it stays readable.
- **Demo data** from `npm run seed`: 3 sample receipts under the `__demo__` session, visible to every visitor.

## Running locally

### Requirements

- Node.js `^20.19 || ^22.12 || >=24` (from `package.json`; `.nvmrc` says 22)
- A Postgres database where `pgvector` can be enabled (for example [Neon](https://neon.tech))
- A [Groq](https://console.groq.com) API key
- A [Voyage AI](https://voyageai.com) API key

### Setup

```bash
git clone https://github.com/sebpost2/invoice-extractor.git
cd invoice-extractor
npm install            # also runs prisma generate
```

Copy `.env.example` to `.env` and fill it in (see [Environment variables](#environment-variables)).

Set up the database:

```bash
npm run setup:pgvector   # 1st run: enables pgvector, then fails (see below)
npx prisma db push       # creates the Receipt table
npm run setup:pgvector   # 2nd run: creates the HNSW index
npm run seed             # optional: 3 demo receipts (calls Groq)
npm run embed:backfill   # embeds receipts that have no embedding yet
```

On an empty database the first `setup:pgvector` run fails after enabling the extension, because the `Receipt` table doesn't exist yet. That's expected. `prisma db push` needs the extension, and the index needs the table. The script uses `IF NOT EXISTS`, so running it again is safe. The index isn't in `schema.prisma`, so run the script again after any later `prisma db push`.

Start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | Postgres connection string. Used by the app, the Prisma CLI and the scripts. |
| `GROQ_API_KEY` | Groq API key for the vision model. |
| `VOYAGE_API_KEY` | Voyage AI key for embeddings. Without it uploads still work, but they aren't embedded and search fails. |

## Tests and CI

```bash
npm run test        # Vitest
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
```

There are 14 unit tests in four files. `lib/extraction.test.ts` covers `extractJson` and `safeParseDate`. `lib/rate-limit.test.ts` covers the rate limiter and how it builds its keys. `app/api/search/route.test.ts` checks that a failed search returns a generic error, and `app/search/page.test.tsx` that the page stops calling Voyage once the limit is hit. They don't need a database or real API keys.

GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, tests and `next build` on Node 22 for pushes and pull requests to `master`.

## API

- `POST /api/extract`, multipart with a `receipt` field. Returns a `text/plain` stream and the receipt id in `x-receipt-id`. Errors are plain text in the visitor's language: `400` (no file, wrong type, over 4 MB), `429` (rate limit), `502` (Groq call failed).
- `POST /api/search` with `{ "query": string, "limit"?: number }`. Returns `{ "hits": [...] }`. Errors are JSON `{ "error": string }`: `400` (bad JSON or empty query), `429` (rate limit), `500` (Voyage or database error; a generic message, the real error goes to the server log).
- `GET /api/export` returns `boletas-YYYY-MM-DD.csv`.

## Project structure

```
├── app/
│   ├── actions/i18n.ts           # Server action: saves the language cookie
│   ├── api/
│   │   ├── extract/route.ts      # Stream from Groq, normalize, save, embed
│   │   ├── export/route.ts       # CSV export
│   │   └── search/route.ts       # POST { query, limit? } → { hits }
│   ├── dashboard/page.tsx        # KPIs + charts
│   ├── receipt/[id]/page.tsx     # Receipt detail
│   ├── search/page.tsx           # Search UI (server component + GET form)
│   ├── layout.tsx                # Root layout + language toggle
│   ├── error.tsx                 # Error page
│   ├── opengraph-image.tsx       # Open Graph image
│   └── page.tsx                  # Home: uploader + list
├── components/
│   ├── StreamingUploader.tsx     # Client: reads stream, parses partial JSON
│   ├── Charts.tsx                # Recharts (donut + bars)
│   ├── CopyableField.tsx         # Field with a copy button
│   ├── LanguageToggle.tsx        # EN / ES switch
│   └── RawExtractionViewer.tsx   # Raw model response
├── lib/
│   ├── extraction.ts             # Model id, system prompt, JSON parsing + normalization
│   ├── extraction.test.ts        # Tests
│   ├── groq.ts                   # Groq client singleton
│   ├── embeddings.ts             # Voyage AI call + receipt text builder
│   ├── search.ts                 # Cosine-distance query (raw SQL)
│   ├── prisma.ts                 # Prisma client with the pg adapter
│   ├── session.ts                # Anonymous session cookie
│   ├── session-id.ts             # Session id validation
│   ├── rate-limit.ts             # In-memory rate limiter
│   ├── rate-limit.test.ts        # Tests
│   ├── csv.ts                    # CSV escaping + BOM
│   ├── dashboard-stats.ts        # Dashboard numbers
│   ├── i18n.ts                   # EN / ES strings + language detection
│   └── i18n-lang.ts              # Language type + cookie name
├── prisma/
│   └── schema.prisma             # Receipt model + Unsupported("vector(1024)") embedding
├── public/samples/               # Sample receipts for the uploader
├── scripts/
│   ├── setup-pgvector.ts         # CREATE EXTENSION + embedding column + HNSW index
│   ├── seed-demo.ts              # Seed script (npm run seed)
│   ├── backfill-embeddings.ts    # Embeds receipts that don't have one yet
│   └── seed/                     # Demo images
└── .github/workflows/ci.yml      # Lint, typecheck, test, build
```

## Known limitations

- The model can get blurry, handwritten or badly lit documents wrong. Accuracy hasn't been measured; there's no evaluation set yet.
- No manual editing or re-extraction. If a field is wrong, you have to upload again.
- Images only (JPEG, PNG, WebP, max 4 MB). PDFs would need a render step first.
- The rate limiter is in memory. It resets on restart and isn't shared between server instances.
- Anyone with a receipt's link can open it.
- Few tests: two helper modules, plus one test each for the search route and page.

## License

MIT. See [LICENSE](LICENSE).

---

Built by [sebpost2](https://github.com/sebpost2) to showcase applied AI, full-stack and dashboarding skills on real-world data.

**[English](README.md) · [Español](README.es.md)**

---

# Invoice Extractor

[![ci](https://github.com/sebpost2/invoice-extractor/actions/workflows/ci.yml/badge.svg)](https://github.com/sebpost2/invoice-extractor/actions/workflows/ci.yml)

Aplicación web que extrae datos estructurados de boletas y facturas peruanas usando un LLM con visión. Subes una imagen y el modelo lee proveedor, RUC, tipo y número de documento, fecha, subtotal, IGV, total e ítems. Los campos aparecen en pantalla mientras el modelo todavía escribe. El resultado se valida, se guarda en Postgres y se muestra en una lista, un dashboard, una página de búsqueda semántica y un export CSV. El prompt también contempla documentos chilenos (RUT, IVA, CLP).

Autor: [sebpost2](https://github.com/sebpost2)

**[Demo en vivo](https://invoice-extractor-gules.vercel.app)** · Sin registro · Sesión anónima por cookie

---

## Highlights

- **Extracción en streaming**: el servidor reenvía la salida del modelo conforme llega. El navegador parsea el JSON incompleto con `partial-json` y llena cada campo.
- **Validación antes de guardar**: el JSON del modelo se convierte a una forma fija antes del insert. Un valor que no encaja (un monto como `"S/ 12.50"`, una fecha como `2024-02-30`) se guarda como `null`.
- **Página de boleta**: la imagen original, los campos extraídos, los ítems, el tiempo de extracción en ms y la respuesta cruda del modelo.
- **Dashboard**: este mes vs. el mes anterior, total histórico, promedio por boleta, top proveedor, gasto por proveedor (donut, top 5 + "Otros") y gasto por mes (barras), con Recharts. Los totales usan la moneda más frecuente. Las boletas en otras monedas se listan aparte, no se suman.
- **Búsqueda semántica**: consultas libres (`"bebidas energéticas"`, `"compras de fin de mes"`) se convierten en embeddings con Voyage AI y se comparan con los embeddings de las boletas en pgvector.
- **Export CSV**: una fila por boleta, sin ítems. Lleva BOM UTF-8 para que Excel muestre bien las tildes, y las celdas de texto se escapan contra inyección de fórmulas.
- **Sin login**: una cookie `httpOnly` con un UUID, creada en la primera subida. Las listas, el dashboard, la búsqueda y el export muestran las boletas de ese visitante más un set demo compartido.
- **Inglés / español**: un toggle guardado en una cookie. Por defecto se usa el `Accept-Language` del navegador.
- **Rate limiting**: 5 extracciones y 20 búsquedas por minuto por cliente, en memoria. La página `/search` y `POST /api/search` comparten el límite de búsqueda.

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Lenguaje | TypeScript |
| Estilos | Tailwind CSS v4 |
| Base de datos | PostgreSQL + `pgvector` |
| ORM | Prisma 7 con `@prisma/adapter-pg`; raw SQL para la columna vectorial |
| LLM | `qwen/qwen3.8-27b` (visión) vía Groq SDK |
| Embeddings | Voyage AI `voyage-3.5-lite` (1024 dimensiones) |
| Streaming | `ReadableStream` + `partial-json` |
| Gráficos | Recharts |
| Tests / CI | Vitest, ESLint, `tsc`, GitHub Actions |
| Deploy | Vercel |

## Cómo funciona

```
Navegador                       POST /api/extract                     Groq
(StreamingUploader)             (route handler)                       (modelo de visión)
   │                                   │                                 │
   │── multipart: imagen ─────────────>│                                 │
   │                                   │── chat completion, stream ─────>│
   │                                   │<──────────── deltas de JSON ────│
   │<── chunks text/plain ─────────────│
   │    partial-json → pinta campos    │
   │                                   │  modelo terminó:
   │                                   │  parse → normaliza → INSERT ──> Postgres
   │                                   │  embedding (Voyage) → UPDATE ─> Postgres
   │<── se cierra el stream ───────────│
   │    redirige a /receipt/[id]
```

1. El cliente sube la imagen con `fetch` y `FormData`.
2. El route handler revisa el rate limit y el archivo (JPEG, PNG o WebP, máx. 4 MB). Luego abre un stream con Groq con `response_format: json_object`, `temperature: 0.1` y reasoning desactivado. Si Groq rechaza la llamada, responde `502`.
3. La respuesta es un stream `text/plain` por chunks, no Server-Sent Events. El id de la nueva boleta va en el header `x-receipt-id`. Cada chunk de Groq se reenvía tal cual.
4. El cliente junta los chunks en un buffer, lo parsea con `partial-json` y actualiza los campos.
5. Cuando el modelo termina, el servidor parsea el texto completo, lo normaliza, guarda la fila e intenta generar el embedding. Recién entonces cierra el stream, así que el cliente nunca redirige a una boleta que todavía no existe. Si el parseo o el guardado fallan, el stream termina con error y el uploader lo muestra.

Todo vive en una tabla, `Receipt`, incluida la imagen (`Bytes`). Las páginas son server components que consultan Prisma directamente.

## Búsqueda semántica

`/search` y `POST /api/search` reciben una consulta libre y devuelven las boletas más cercanas por similitud coseno.

1. **Al guardar una boleta**, `buildReceiptText` arma una línea como `Proveedor / Vendor: … || Tipo / Type: … || Documento / Document: … || Ítems / Items: A, B`. Las etiquetas están en los dos idiomas para que las consultas en cualquiera de ellos coincidan. El texto se embebe con `input_type=document` y el vector se escribe con raw SQL.
2. **Al buscar**, la consulta se embebe con `input_type=query` y las boletas se ordenan por distancia coseno (`embedding <=> $query`). El límite por defecto es 5; la API acepta `limit` hasta 20. Los resultados que están más de 0.05 por debajo del mejor se descartan, así que puedes recibir menos resultados que el límite.
3. **Alcance**: las boletas del visitante más el set demo.

Notas:

- **`Unsupported("vector(1024)")` + raw SQL**: el query builder de Prisma no tiene operadores de pgvector, así que la columna se lee y escribe con raw SQL. `scripts/setup-pgvector.ts` crea la extensión y un índice HNSW (`vector_cosine_ops`).
- **Si el embedding falla, la boleta no se pierde**: si Voyage falla, la boleta igual se guarda y el error queda en el log. `npm run embed:backfill` embebe las boletas sin vector. `npm run embed:backfill -- --force` las re-embebe todas, por ejemplo después de cambiar `buildReceiptText`.

## Decisiones de diseño

- **La salida del modelo es input no confiable.** El modo JSON y una temperatura baja hacen la salida más regular. No garantizan los tipos de los campos ni el mismo resultado dos veces. `normalizeExtraction` convierte cada campo antes del insert, y la respuesta cruda se guarda en `rawExtraction` para revisar errores fácilmente. Las celdas del CSV que empiezan con `=`, `+`, `-` o `@` llevan un `'` delante para que la hoja de cálculo no las ejecute como fórmulas.
- **`Decimal(12,2)` para montos**: nunca `Float` para dinero.
- **Imagen guardada como `Bytes` en Postgres** en vez de un almacenamiento de archivos: setup más simple, sin otro servicio.
- **Sin auth, sin login**: una cookie `httpOnly` de un año con un UUID generado en el servidor. Los valores de cookie que no son UUID se ignoran, así nadie puede escribir en el set `__demo__`. La cookie no es control de acceso: `/receipt/[id]` se abre para cualquiera que tenga el link, a propósito.
- **Top 5 + "Otros"** en el donut, para que se pueda leer.
- **Datos demo** con `npm run seed`: 3 boletas de ejemplo bajo la sesión `__demo__`, visibles para todos.

## Correr localmente

### Requisitos

- Node.js `^20.19 || ^22.12 || >=24` (según `package.json`; `.nvmrc` dice 22)
- Una base de datos Postgres donde se pueda habilitar `pgvector` (por ejemplo [Neon](https://neon.tech))
- Una API key de [Groq](https://console.groq.com)
- Una API key de [Voyage AI](https://voyageai.com)

### Setup

```bash
git clone https://github.com/sebpost2/invoice-extractor.git
cd invoice-extractor
npm install            # también corre prisma generate
```

Copia `.env.example` a `.env` y complétalo (ver [Variables de entorno](#variables-de-entorno)).

Prepara la base de datos:

```bash
npm run setup:pgvector   # 1ra corrida: habilita pgvector y luego falla (ver abajo)
npx prisma db push       # crea la tabla Receipt
npm run setup:pgvector   # 2da corrida: crea el índice HNSW
npm run seed             # opcional: 3 boletas demo (llama a Groq)
npm run embed:backfill   # embebe las boletas que aún no tienen embedding
```

En una base vacía, la primera corrida de `setup:pgvector` falla después de habilitar la extensión, porque la tabla `Receipt` todavía no existe. Es normal. `prisma db push` necesita la extensión, y el índice necesita la tabla. El script usa `IF NOT EXISTS`, así que correrlo de nuevo no rompe nada. El índice no está en `schema.prisma`, así que vuelve a correr el script después de cada `prisma db push`.

Levanta el servidor de desarrollo:

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Variables de entorno

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Connection string de Postgres. La usan la app, el CLI de Prisma y los scripts. |
| `GROQ_API_KEY` | API key de Groq para el modelo de visión. |
| `VOYAGE_API_KEY` | API key de Voyage AI para los embeddings. Sin ella las subidas igual funcionan, pero no se embeben y la búsqueda falla. |

## Tests y CI

```bash
npm run test        # Vitest
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
```

Hay 13 tests unitarios en cuatro archivos. `lib/extraction.test.ts` cubre `extractJson` y `safeParseDate`. `lib/rate-limit.test.ts` cubre el rate limiter y cómo arma sus claves. `app/api/search/route.test.ts` revisa que una búsqueda fallida devuelva un error genérico, y `app/search/page.test.tsx` que la página deje de llamar a Voyage al llegar al límite. No necesitan base de datos ni API keys reales.

GitHub Actions (`.github/workflows/ci.yml`) corre lint, typecheck, tests y `next build` en Node 22 en cada push y pull request a `master`.

## API

- `POST /api/extract`, multipart con un campo `receipt`. Devuelve un stream `text/plain` y el id de la boleta en `x-receipt-id`. Los errores son texto plano en el idioma del visitante: `400` (sin archivo, tipo incorrecto, más de 4 MB), `429` (rate limit), `502` (falló la llamada a Groq).
- `POST /api/search` con `{ "query": string, "limit"?: number }`. Devuelve `{ "hits": [...] }`. Los errores son JSON `{ "error": string }`: `400` (JSON inválido o consulta vacía), `429` (rate limit), `500` (error de Voyage o de la base de datos; un mensaje genérico, el error real queda en el log del servidor).
- `GET /api/export` devuelve `boletas-YYYY-MM-DD.csv`.

## Estructura del proyecto

```
├── app/
│   ├── actions/i18n.ts           # Server action: guarda la cookie de idioma
│   ├── api/
│   │   ├── extract/route.ts      # Stream desde Groq, normaliza, guarda, embebe
│   │   ├── export/route.ts       # Export CSV
│   │   └── search/route.ts       # POST { query, limit? } → { hits }
│   ├── dashboard/page.tsx        # KPIs + gráficos
│   ├── receipt/[id]/page.tsx     # Detalle de boleta
│   ├── search/page.tsx           # UI de búsqueda (server component + form GET)
│   ├── layout.tsx                # Layout raíz + toggle de idioma
│   ├── error.tsx                 # Página de error
│   ├── opengraph-image.tsx       # Imagen Open Graph
│   └── page.tsx                  # Home: uploader + lista
├── components/
│   ├── StreamingUploader.tsx     # Cliente: lee el stream, parsea JSON parcial
│   ├── Charts.tsx                # Recharts (donut + barras)
│   ├── CopyableField.tsx         # Campo con botón de copiar
│   ├── LanguageToggle.tsx        # Switch EN / ES
│   └── RawExtractionViewer.tsx   # Respuesta cruda del modelo
├── lib/
│   ├── extraction.ts             # Id del modelo, system prompt, parseo + normalización del JSON
│   ├── extraction.test.ts        # Tests
│   ├── groq.ts                   # Cliente Groq singleton
│   ├── embeddings.ts             # Llamada a Voyage AI + texto de la boleta
│   ├── search.ts                 # Query por distancia coseno (raw SQL)
│   ├── prisma.ts                 # Cliente Prisma con el adapter de pg
│   ├── session.ts                # Cookie de sesión anónima
│   ├── session-id.ts             # Validación del id de sesión
│   ├── rate-limit.ts             # Rate limiter en memoria
│   ├── rate-limit.test.ts        # Tests
│   ├── csv.ts                    # Escape CSV + BOM
│   ├── dashboard-stats.ts        # Números del dashboard
│   ├── i18n.ts                   # Textos EN / ES + detección de idioma
│   └── i18n-lang.ts              # Tipo de idioma + nombre de la cookie
├── prisma/
│   └── schema.prisma             # Modelo Receipt + embedding Unsupported("vector(1024)")
├── public/samples/               # Boletas de ejemplo para el uploader
├── scripts/
│   ├── setup-pgvector.ts         # CREATE EXTENSION + columna embedding + índice HNSW
│   ├── seed-demo.ts              # Script de seed (npm run seed)
│   ├── backfill-embeddings.ts    # Embebe las boletas que aún no tienen uno
│   └── seed/                     # Imágenes demo
└── .github/workflows/ci.yml      # Lint, typecheck, test, build
```

## Limitaciones conocidas

- El modelo puede equivocarse con documentos borrosos, manuscritos o mal iluminados. La precisión no se ha medido; todavía no hay un set de evaluación.
- No hay edición manual ni re-extracción. Si un campo sale mal, hay que volver a subir la boleta.
- Solo imágenes (JPEG, PNG, WebP, máx. 4 MB). Los PDF necesitarían convertirse a imagen primero.
- El rate limiter vive en memoria. Se reinicia al reiniciar el servidor y no se comparte entre instancias.
- Cualquiera con el link de una boleta puede abrirla.
- Pocos tests: dos módulos de helpers, más un test para la ruta de búsqueda y otro para su página.

## Licencia

MIT. Ver [LICENSE](LICENSE).

---

Construido por [sebpost2](https://github.com/sebpost2) para demostrar capacidades de IA aplicada, full-stack y dashboards a partir de data real.

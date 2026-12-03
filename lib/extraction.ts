import { groq } from "./groq"

export type ExtractedItem = {
  description: string
  quantity: number | null
  unitPrice: number | null
  total: number | null
}

export type ExtractedReceipt = {
  vendorName: string | null
  vendorRuc: string | null
  documentType: string | null
  documentNumber: string | null
  issueDate: string | null
  currency: string
  subtotal: number | null
  igv: number | null
  total: number | null
  items: ExtractedItem[]
}

export const VISION_MODEL = "qwen/qwen3.8-27b"

// Largest absolute amount that fits the Decimal(12,2) money columns.
const MAX_AMOUNT = 9_999_999_999.99

export function safeParseDate(input: string | null | undefined): Date | null {
  if (!input) return null
  const text = input.trim()
  const date = new Date(text)
  if (isNaN(date.getTime())) return null
  // JS rolls impossible calendar days forward instead of rejecting them
  // ("2024-02-30" becomes March 1st). Storing a date the document never
  // showed is worse than storing none.
  const iso = /^\d{4}-\d{2}-(\d{2})$/.exec(text)
  if (iso && date.getUTCDate() !== Number(iso[1])) return null
  return date
}

export const SYSTEM_PROMPT = `Eres un experto en extraer datos de boletas y facturas peruanas. Analiza la imagen y devuelve EXCLUSIVAMENTE un objeto JSON con esta estructura:

{
  "vendorName": string | null,
  "vendorRuc": string | null,
  "documentType": string | null,
  "documentNumber": string | null,
  "issueDate": string | null,
  "currency": string,
  "subtotal": number | null,
  "igv": number | null,
  "total": number | null,
  "items": [{ "description": string, "quantity": number, "unitPrice": number, "total": number }]
}

Reglas:
- vendorName: razón social del emisor (ej. "FALABELLA PERU S.A.A.").
- vendorRuc: identificador tributario del emisor, tal como aparece en el documento. En Perú es el RUC (11 dígitos, ej. "20123456789"). En Chile es el RUT (formato XX.XXX.XXX-X con guion y dígito verificador, ej. "76.030.731-9") — no lo fuerces al formato peruano. Si no es legible, null.
- documentType: uno de "BOLETA", "FACTURA", "TICKET", "RECIBO", "NOTA_CREDITO", "OTRO".
- documentNumber: número tal como aparece (ej. "B001-12345" o "F001-00876").
- issueDate: fecha en formato ISO estricto "YYYY-MM-DD". El año va PRIMERO, mes SEGUNDO, día TERCERO. Las fechas aparecen como DD/MM/YYYY o DD/MM/YY. Convierte correctamente: "28/10/2019" → "2019-10-28", "15/05/26" → "2026-05-15", "09/02/14" → "2014-02-09". Verifica que el mes sea entre 01 y 12 antes de responder.
- currency: código ISO 4217. "PEN" para soles (símbolo "S/"), "CLP" para pesos chilenos (símbolo "$", montos sin decimales, típico de boletas con RUT e IVA 19%), "USD" para dólares. Usa el símbolo, el idioma y el formato del documento para decidir — no asumas "PEN" solo porque es el valor por defecto. Por defecto "PEN" únicamente si no hay ninguna señal clara del país o moneda.
- subtotal, igv, total: montos numéricos sin símbolo. Punto como decimal (ej. 123.45). En boletas chilenas el campo "igv" corresponde al IVA.
- items: arreglo de líneas del documento. Si no son legibles, []
- Si un campo no es legible o no aplica, usa null (excepto currency e items).

Responde ÚNICAMENTE con el JSON, sin texto antes ni después, sin code fences.`

// Reasoning models sometimes emit a <think>...</think> block, and/or
// markdown code fences, before the JSON payload. Instead of
// pattern-matching every possible preamble, take the outermost {...} span —
// robust to any wrapper text.
export function extractJson(text: string): string {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start === -1 || end === -1 || end < start) return text.trim()
  return text.slice(start, end + 1)
}

function toText(value: unknown): string | null {
  // Models occasionally emit identifiers (e.g. an 11-digit RUC) as numbers.
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}

// Accepts numbers and plain numeric strings ("123.45"). Anything else —
// "S/ 12.50", "1,234.50", objects — becomes null rather than a guess.
function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : null
}

function toAmount(value: unknown): number | null {
  const n = toNumber(value)
  return n !== null && Math.abs(n) <= MAX_AMOUNT ? n : null
}

function normalizeItems(value: unknown): ExtractedItem[] {
  if (!Array.isArray(value)) return []
  const items: ExtractedItem[] = []
  for (const entry of value) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      continue
    }
    const obj = entry as Record<string, unknown>
    items.push({
      description: toText(obj.description) ?? "",
      quantity: toNumber(obj.quantity),
      unitPrice: toNumber(obj.unitPrice),
      total: toNumber(obj.total),
    })
  }
  return items
}

// The prompt asks for a fixed shape, but nothing forces the model to honor
// the field types. Coerce the parsed JSON into ExtractedReceipt before it
// reaches Prisma (a string in a Decimal column, or a number in a String
// column, fails the insert after the user already watched the stream) or
// the receipt page (which calls number methods on item amounts).
export function normalizeExtraction(raw: unknown): ExtractedReceipt {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("La respuesta del modelo no es un objeto JSON")
  }
  const obj = raw as Record<string, unknown>
  return {
    vendorName: toText(obj.vendorName),
    vendorRuc: toText(obj.vendorRuc),
    documentType: toText(obj.documentType),
    documentNumber: toText(obj.documentNumber),
    issueDate: toText(obj.issueDate),
    currency: toText(obj.currency) ?? "PEN",
    subtotal: toAmount(obj.subtotal),
    igv: toAmount(obj.igv),
    total: toAmount(obj.total),
    items: normalizeItems(obj.items),
  }
}

export async function extractReceiptData(
  imageBase64: string,
  mimeType: string,
): Promise<ExtractedReceipt> {
  const response = await groq.chat.completions.create({
    model: VISION_MODEL,
    reasoning_effort: "none",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: "Extrae los datos de esta boleta o factura." },
          {
            type: "image_url",
            image_url: { url: `data:${mimeType};base64,${imageBase64}` },
          },
        ],
      },
    ],
    temperature: 0.1,
    max_completion_tokens: 4096,
  })

  const raw = response.choices[0]?.message?.content
  if (!raw) throw new Error("Groq devolvió respuesta vacía")

  return normalizeExtraction(JSON.parse(extractJson(raw)))
}

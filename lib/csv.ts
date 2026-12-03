// Byte-order mark. Excel assumes a legacy code page for CSV files without
// it and garbles accented vendor names ("PERÚ" → "PERÃš").
export const CSV_BOM = "\uFEFF"

// Escapes one free-text cell. The values come from LLM output over
// user-uploaded images, so they are untrusted.
export function csvEscape(value: string | null | undefined): string {
  if (!value) return ""
  // Neutralize formula injection: a leading =/+/-/@ (or tab / carriage
  // return, which spreadsheets skip before evaluating) makes Excel/Sheets
  // interpret the cell as a formula when opening an exported CSV.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

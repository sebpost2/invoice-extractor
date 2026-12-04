import "server-only";
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, type Lang } from "@/lib/i18n-lang";

export type { Lang };
export { LANG_COOKIE };

const enDict = {
    meta: {
      titleDefault: "Invoice Extractor — AI for Peruvian receipts",
      titleTemplate: "%s | Invoice Extractor",
      description:
        "Extract structured data from Peruvian receipts and invoices with a vision LLM. Real-time streaming with Qwen3.8 on Groq.",
      ogTitle: "Invoice Extractor",
      ogDescription:
        "Upload a receipt, watch the AI extract vendor, tax ID, VAT and items live.",
      homeTitle: "Upload receipt",
      homeDescription:
        "Upload a receipt or invoice and the AI extracts the data in real time.",
      dashboardTitle: "Dashboard",
      dashboardDescription:
        "Summary of extracted receipts: KPIs, charts and CSV export.",
      searchTitle: "Search",
      searchDescription:
        "Semantic search across your receipts powered by Voyage embeddings and pgvector.",
      receiptNotFound: "Receipt not found",
      receiptNoVendor: "Receipt without vendor",
    },
    nav: {
      dashboard: "Dashboard",
      search: "Search",
      back: "← Back",
      downloadCsv: "Download CSV",
    },
    home: {
      title: "Invoice Extractor",
      subtitle:
        "Upload a receipt or invoice and the AI extracts the data automatically.",
      recent: "Recent receipts",
      empty: "No extractions yet. Upload the first one above.",
      unknownVendor: "(unknown vendor)",
      uploaded: "Uploaded",
      demo: "Demo",
    },
    uploader: {
      uploading: "Uploading image...",
      extracting: "Extracting with AI live...",
      extract: "Extract data",
      chooseFile: "Choose file",
      noFileChosen: "No file chosen",
      fileHint: "JPG, PNG or WEBP. 4 MB max.",
      samplesPrompt: "Or try a sample receipt:",
      samples: {
        boutique: {
          label: "Boutique",
          description: "Accessories (8.90 PEN)",
        },
        beauty: {
          label: "Beauty store",
          description: "Skincare (24.90 PEN)",
        },
        itemized: {
          label: "Chile",
          description: "2 line items, CLP",
        },
        blackdot: {
          label: "Research Invoice",
          description: "Singapore, SGD",
        },
      },
      liveExtraction: "Live extraction",
      fieldVendor: "Vendor",
      fieldRuc: "Tax ID",
      fieldType: "Type",
      fieldDocument: "Document",
      fieldDate: "Date",
      fieldTotal: "Total",
      itemsDetected: "Detected items",
      errUnknown: "Unknown error",
      errSampleLoad: "Error loading sample",
      errStreamRead: "Couldn't read the stream",
      errMissingHeader: "Missing x-receipt-id in response",
      errCantLoadSample: "Couldn't load",
    },
    dashboard: {
      title: "Dashboard",
      subtitle: "Summary of your receipts plus the demo ones.",
      totalThisMonth: "Total extracted (this month)",
      receiptsThisMonth: (n: number) => `${n} receipt(s) this month`,
      vsLastMonth: "vs last month",
      newSuffix: "New",
      totalAllTime: "All-time total",
      avgPerReceipt: "Average per receipt",
      totalReceiptsCount: (n: number) => `${n} receipts in total`,
      topVendor: "Top vendor",
      chartByVendor: "Spend by vendor",
      chartByMonth: "Spend by month",
      othersLabel: "Others",
      otherCurrenciesLabel: "Also tracked, shown separately since currencies can't be summed:",
      chartEmptyDates: "No legible dates yet",
      chartEmptyVendors: "No vendors yet",
    },
    receipt: {
      originalImage: "Original image",
      extractedData: "Extracted data",
      fieldVendor: "Vendor",
      fieldRuc: "Tax ID",
      fieldDocument: "Document",
      fieldDate: "Date",
      boxSubtotal: "Subtotal",
      boxIgv: "VAT",
      boxTotal: "Total",
      poweredBy: "with Qwen3.8 (Groq)",
      itemsTitle: "Items",
      tableDescription: "Description",
      tableQuantity: "Qty.",
      tableUnitPrice: "U.P.",
      tableTotal: "Total",
      copy: "Copy",
      copied: "Copied",
      copyAria: "Copy to clipboard",
      rawSummary: "View raw LLM response",
      copyJson: "📋 Copy JSON",
      copiedJson: "✓ Copied",
    },
    search: {
      title: "Semantic search",
      subtitle: "Type any query — vendor, items, kind of purchase — and the AI finds the closest receipts.",
      placeholder: "e.g. energy drinks, Tottus, end-of-month groceries",
      submit: "Search",
      promptEmpty: "Start by typing a query above.",
      noResults: (q: string) => `No receipts matched "${q}". Try a broader query or upload more receipts.`,
      resultsHeader: (n: number, q: string) =>
        `${n} match${n === 1 ? "" : "es"} for "${q}"`,
      similarityLabel: "similarity",
      weakMatchHint:
        "No strong matches — showing the closest receipts. They may not be relevant to your query.",
      errGeneric: "Search is unavailable right now. Try again in a moment.",
      rateLimited: "Too many searches. Try again in a minute.",
      openReceipt: "Open →",
      demoTag: "demo",
    },
    toggle: { aria: "Switch language" },
    api: {
      errNoFile: "Select an image file.",
      errFileType: "Only images are accepted (JPG, PNG, WEBP).",
      errFileTooBig: "Image too large (max 4 MB).",
      errRateLimited: "Too many requests. Try again in a minute.",
      errExtractionFailed:
        "The extraction could not be started. Try again in a moment.",
      errDemoLimit:
        "The demo reached its AI usage limit. Try again in a few minutes or tomorrow.",
    },
};

export type Dict = typeof enDict;

const esDict: Dict = {
    meta: {
      titleDefault: "Invoice Extractor — IA para boletas peruanas",
      titleTemplate: "%s | Invoice Extractor",
      description:
        "Extrae datos estructurados de boletas y facturas peruanas con un LLM con visión. Streaming en tiempo real con Qwen3.8 sobre Groq.",
      ogTitle: "Invoice Extractor",
      ogDescription:
        "Sube una boleta, mira a la IA extraer proveedor, RUC, IGV e ítems en vivo.",
      homeTitle: "Subir boleta",
      homeDescription:
        "Sube una boleta o factura y la IA extrae los datos en tiempo real.",
      dashboardTitle: "Dashboard",
      dashboardDescription:
        "Resumen de boletas extraídas: KPIs, gráficos y export CSV.",
      searchTitle: "Buscar",
      searchDescription:
        "Búsqueda semántica sobre tus boletas con embeddings de Voyage y pgvector.",
      receiptNotFound: "Boleta no encontrada",
      receiptNoVendor: "Boleta sin proveedor",
    },
    nav: {
      dashboard: "Dashboard",
      search: "Buscar",
      back: "← Volver",
      downloadCsv: "Descargar CSV",
    },
    home: {
      title: "Invoice Extractor",
      subtitle:
        "Sube una boleta o factura y la IA extrae los datos automáticamente.",
      recent: "Boletas recientes",
      empty: "Aún no hay extracciones. Sube la primera arriba.",
      unknownVendor: "(proveedor desconocido)",
      uploaded: "Subido",
      demo: "Demo",
    },
    uploader: {
      uploading: "Subiendo imagen...",
      extracting: "Extrayendo con IA en vivo...",
      extract: "Extraer datos",
      chooseFile: "Elegir archivo",
      noFileChosen: "Sin archivo seleccionado",
      fileHint: "JPG, PNG o WEBP. Máximo 4 MB.",
      samplesPrompt: "O prueba con una boleta de muestra:",
      samples: {
        boutique: {
          label: "Boutique",
          description: "Accesorios (S/. 8.90)",
        },
        beauty: {
          label: "Tienda de belleza",
          description: "Skincare (S/. 24.90)",
        },
        itemized: {
          label: "Chile",
          description: "2 ítems, CLP",
        },
        blackdot: {
          label: "Factura de investigación",
          description: "Singapur, SGD",
        },
      },
      liveExtraction: "Extracción en vivo",
      fieldVendor: "Proveedor",
      fieldRuc: "RUC",
      fieldType: "Tipo",
      fieldDocument: "Documento",
      fieldDate: "Fecha",
      fieldTotal: "Total",
      itemsDetected: "Ítems detectados",
      errUnknown: "Error desconocido",
      errSampleLoad: "Error cargando muestra",
      errStreamRead: "No se pudo leer el stream",
      errMissingHeader: "Falta x-receipt-id en la respuesta",
      errCantLoadSample: "No se pudo cargar",
    },
    dashboard: {
      title: "Dashboard",
      subtitle: "Resumen de tus boletas y las de demostración.",
      totalThisMonth: "Total extraído (este mes)",
      receiptsThisMonth: (n: number) => `${n} boleta(s) este mes`,
      vsLastMonth: "vs mes anterior",
      newSuffix: "Nuevo",
      totalAllTime: "Total histórico",
      avgPerReceipt: "Promedio por boleta",
      totalReceiptsCount: (n: number) => `${n} boletas en total`,
      topVendor: "Top proveedor",
      chartByVendor: "Gasto por proveedor",
      chartByMonth: "Gasto por mes",
      othersLabel: "Otros",
      otherCurrenciesLabel: "También registrado, mostrado por separado porque las monedas no se pueden sumar:",
      chartEmptyDates: "Sin fechas legibles aún",
      chartEmptyVendors: "Sin proveedores aún",
    },
    receipt: {
      originalImage: "Imagen original",
      extractedData: "Datos extraídos",
      fieldVendor: "Proveedor",
      fieldRuc: "RUC",
      fieldDocument: "Documento",
      fieldDate: "Fecha",
      boxSubtotal: "Subtotal",
      boxIgv: "IGV",
      boxTotal: "Total",
      poweredBy: "con Qwen3.8 (Groq)",
      itemsTitle: "Ítems",
      tableDescription: "Descripción",
      tableQuantity: "Cant.",
      tableUnitPrice: "P.U.",
      tableTotal: "Total",
      copy: "Copiar",
      copied: "Copiado",
      copyAria: "Copiar al portapapeles",
      rawSummary: "Ver respuesta cruda del LLM",
      copyJson: "📋 Copiar JSON",
      copiedJson: "✓ Copiado",
    },
    search: {
      title: "Búsqueda semántica",
      subtitle: "Escribe lo que quieras — proveedor, ítems, tipo de compra — y la IA encuentra las boletas más cercanas.",
      placeholder: "ej. bebidas energéticas, Tottus, compras de fin de mes",
      submit: "Buscar",
      promptEmpty: "Empieza escribiendo una consulta arriba.",
      noResults: (q: string) => `No se encontraron boletas para "${q}". Prueba con una consulta más amplia o sube más boletas.`,
      resultsHeader: (n: number, q: string) =>
        `${n} resultado${n === 1 ? "" : "s"} para "${q}"`,
      similarityLabel: "similitud",
      weakMatchHint:
        "Sin matches fuertes — mostrando las boletas más cercanas. Pueden no ser relevantes a tu consulta.",
      errGeneric:
        "La búsqueda no está disponible ahora. Intenta de nuevo en un momento.",
      rateLimited: "Demasiadas búsquedas. Intenta de nuevo en un minuto.",
      openReceipt: "Abrir →",
      demoTag: "demo",
    },
    toggle: { aria: "Cambiar idioma" },
    api: {
      errNoFile: "Selecciona un archivo de imagen.",
      errFileType: "Solo se aceptan imágenes (JPG, PNG, WEBP).",
      errFileTooBig: "Imagen demasiado grande (máx 4 MB).",
      errRateLimited: "Demasiadas solicitudes. Intenta de nuevo en un minuto.",
      errExtractionFailed:
        "No se pudo iniciar la extracción. Intenta de nuevo en un momento.",
      errDemoLimit:
        "La demo alcanzó su límite de uso de IA. Vuelve a intentarlo en unos minutos o mañana.",
    },
};

export const dicts: Record<Lang, Dict> = { en: enDict, es: esDict };

export async function getLang(): Promise<Lang> {
  const c = await cookies();
  const v = c.get(LANG_COOKIE)?.value;
  if (v === "es" || v === "en") return v;

  // No preference stored yet — fall back to the browser's language instead
  // of hardcoding one, so first-time visitors get a UI they can read.
  const acceptLanguage = (await headers()).get("accept-language") ?? "";
  return acceptLanguage.toLowerCase().startsWith("es") ? "es" : "en";
}

export async function getDict(): Promise<Dict> {
  const lang = await getLang();
  return dicts[lang];
}

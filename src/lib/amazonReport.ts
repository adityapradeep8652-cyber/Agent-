/**
 * Amazon Associates earnings-report CSV parser.
 *
 * Amazon does not offer a public commission-reporting API to most Associates
 * (the Creators API requires an approved account with 10 qualifying sales in
 * the past 30 days), so this is the compliant manual route: you export your
 * permitted report from Associates Central and PinPilot imports it verbatim.
 * PinPilot never invents conversions or commission — imported figures are
 * labelled as report imports everywhere they appear.
 */

export interface AmazonReportRow {
  date: string | null;
  trackingId: string | null;
  asin: string | null;
  product: string | null;
  clicks: number | null;
  orders: number | null;
  earnings: number | null;
}

export interface ImportedAmazonReport {
  id: string;
  fileName: string;
  importedAt: string;
  rows: AmazonReportRow[];
  totals: { rows: number; clicks: number; orders: number; earnings: number; skipped: number };
  currencySymbol: string | null;
}

/** Minimal RFC4180-ish CSV parser (handles quoted cells and commas inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell); cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹$£€,\s]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === "--") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const ALIASES: Record<string, string[]> = {
  date: ["date", "day"],
  trackingId: ["trackingid", "tag", "storeid", "associateid", "tracking"],
  asin: ["asin"],
  product: ["product", "productname", "item", "title", "producttitle"],
  clicks: ["clicks"],
  orders: ["orders", "ordereditems", "itemsordered", "unitsordered", "qualifyingpurchases", "purchases"],
  earnings: ["earnings", "commission", "revenue", "adfees", "advertisingfees", "amazoncommission", "totalearnings"],
};

export function parseAmazonReport(text: string): Omit<ImportedAmazonReport, "id" | "fileName" | "importedAt"> {
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], totals: { rows: 0, clicks: 0, orders: 0, earnings: 0, skipped: 0 }, currencySymbol: null };

  const header = table[0].map(normHeader);
  const col = (field: string): number => header.findIndex((h) => ALIASES[field].includes(h));
  const idx = {
    date: col("date"), trackingId: col("trackingId"), asin: col("asin"),
    product: col("product"), clicks: col("clicks"), orders: col("orders"), earnings: col("earnings"),
  };

  const rows: AmazonReportRow[] = [];
  let skipped = 0;
  let currencySymbol: string | null = null;
  for (const cells of table.slice(1)) {
    const get = (i: number) => (i >= 0 ? (cells[i] || "").trim() : "");
    const earningsRaw = get(idx.earnings);
    const sym = earningsRaw.match(/[₹$£€]/);
    if (sym && !currencySymbol) currencySymbol = sym[0];
    const row: AmazonReportRow = {
      date: get(idx.date) || null,
      trackingId: get(idx.trackingId) || null,
      asin: get(idx.asin) || null,
      product: get(idx.product) || null,
      clicks: parseNumber(get(idx.clicks)),
      orders: parseNumber(get(idx.orders)),
      earnings: parseNumber(earningsRaw),
    };
    if (!row.date && !row.asin && !row.product && row.clicks === null && row.orders === null && row.earnings === null) {
      skipped++;
      continue;
    }
    rows.push(row);
  }
  const sum = (pick: (r: AmazonReportRow) => number | null) =>
    rows.reduce((acc, r) => acc + (pick(r) ?? 0), 0);
  return {
    rows,
    totals: {
      rows: rows.length,
      clicks: sum((r) => r.clicks),
      orders: sum((r) => r.orders),
      earnings: Math.round(sum((r) => r.earnings) * 100) / 100,
      skipped,
    },
    currencySymbol,
  };
}

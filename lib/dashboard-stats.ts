// Pure aggregation helpers for the dashboard. They live outside
// app/dashboard/page.tsx so they can be unit-tested.
//
// Receipt dates are calendar dates stored as UTC midnight (see
// safeParseDate), so every month calculation here uses the UTC getters.
// The local-time getters shift a receipt dated the 1st into the previous
// month on any server running west of UTC.

export type DashboardReceipt = {
  vendorName: string | null;
  total: number | null;
  currency: string;
  issueDate: Date | null;
};

/** First instant of the UTC month `offset` months away from `now`. */
export function utcMonthStart(now: Date, offset: number = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
}

/**
 * The currency most receipts use ("PEN" when there are none). Amounts in
 * different currencies can't be summed, so the dashboard scopes its totals
 * and charts to this one.
 */
export function pickPrimaryCurrency(receipts: DashboardReceipt[]): string {
  const counts = new Map<string, number>();
  for (const r of receipts) {
    counts.set(r.currency, (counts.get(r.currency) ?? 0) + 1);
  }
  let primaryCurrency = "PEN";
  let maxCount = 0;
  for (const [currency, count] of counts) {
    if (count > maxCount) {
      maxCount = count;
      primaryCurrency = currency;
    }
  }
  return primaryCurrency;
}

export function computeStats(receipts: DashboardReceipt[]) {
  const totalSpent = receipts.reduce((sum, r) => sum + (r.total ?? 0), 0);
  const count = receipts.length;
  const avg = count > 0 ? totalSpent / count : 0;

  const vendorTotals = new Map<string, number>();
  for (const r of receipts) {
    if (!r.vendorName || r.total == null) continue;
    vendorTotals.set(
      r.vendorName,
      (vendorTotals.get(r.vendorName) ?? 0) + r.total,
    );
  }
  let topVendor: string | null = null;
  let topVendorAmount = 0;
  for (const [name, amount] of vendorTotals) {
    if (amount > topVendorAmount) {
      topVendorAmount = amount;
      topVendor = name;
    }
  }

  return { totalSpent, count, avg, topVendor, topVendorAmount };
}

/** Spend per month ("YYYY-MM"), oldest first, last 12 months with data. */
export function computeMonthly(receipts: DashboardReceipt[]) {
  const months = new Map<string, number>();
  for (const r of receipts) {
    if (!r.issueDate || r.total == null) continue;
    const key = `${r.issueDate.getUTCFullYear()}-${String(
      r.issueDate.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    months.set(key, (months.get(key) ?? 0) + r.total);
  }

  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, total]) => ({
      month,
      total: Math.round(total * 100) / 100,
    }));
}

/** Spend per vendor, largest first: the top 5 plus one "others" bucket. */
export function computeVendors(
  receipts: DashboardReceipt[],
  othersLabel: string,
) {
  const map = new Map<string, number>();
  for (const r of receipts) {
    if (!r.vendorName || r.total == null) continue;
    map.set(r.vendorName, (map.get(r.vendorName) ?? 0) + r.total);
  }

  const sorted = [...map.entries()]
    .map(([name, total]) => ({
      name,
      total: Math.round(total * 100) / 100,
    }))
    .sort((a, b) => b.total - a.total);

  const top = sorted.slice(0, 5);
  const restTotal = sorted.slice(5).reduce((s, v) => s + v.total, 0);
  if (restTotal > 0) {
    top.push({ name: othersLabel, total: Math.round(restTotal * 100) / 100 });
  }
  return top;
}

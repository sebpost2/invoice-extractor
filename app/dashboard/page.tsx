import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSessionId, DEMO_SESSION_ID } from "@/lib/session";
import { MonthlyBarChart, VendorPieChart } from "@/components/Charts";
import { getDict } from "@/lib/i18n";
import {
  computeMonthly,
  computeStats,
  computeVendors,
  pickPrimaryCurrency,
  utcMonthStart,
  type DashboardReceipt,
} from "@/lib/dashboard-stats";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return {
    title: t.meta.dashboardTitle,
    description: t.meta.dashboardDescription,
  };
}

export default async function DashboardPage() {
  const sessionId = await getSessionId();
  const t = await getDict();
  const visibleSessions = sessionId
    ? [sessionId, DEMO_SESSION_ID]
    : [DEMO_SESSION_ID];

  const rows = await prisma.receipt.findMany({
    where: {
      sessionId: { in: visibleSessions },
      imageMimeType: { not: "image/synthetic" },
    },
    select: {
      vendorName: true,
      total: true,
      currency: true,
      issueDate: true,
    },
  });

  const allReceipts: DashboardReceipt[] = rows.map((r) => ({
    vendorName: r.vendorName,
    total: r.total != null ? Number(r.total) : null,
    currency: r.currency,
    issueDate: r.issueDate,
  }));

  // Stats assume a single currency. Receipts can come in different
  // currencies (e.g. the SGD sample vs. PEN samples), so scope every
  // chart/total to the session's most common currency rather than
  // summing incompatible amounts together.
  const primaryCurrency = pickPrimaryCurrency(allReceipts);
  const receipts = allReceipts.filter((r) => r.currency === primaryCurrency);
  const otherCurrencyTotals = [...new Set(allReceipts.map((r) => r.currency))]
    .filter((currency) => currency !== primaryCurrency)
    .map((currency) => {
      const rs = allReceipts.filter((r) => r.currency === currency);
      return {
        currency,
        total: rs.reduce((sum, r) => sum + (r.total ?? 0), 0),
        count: rs.length,
      };
    });

  // Issue dates are calendar dates stored as UTC midnight, so the month
  // boundaries are computed in UTC too (see lib/dashboard-stats.ts).
  const now = new Date();
  const thisMonthStart = utcMonthStart(now);
  const lastMonthStart = utcMonthStart(now, -1);

  const thisMonthReceipts = receipts.filter(
    (r) => r.issueDate && r.issueDate >= thisMonthStart,
  );
  const lastMonthReceipts = receipts.filter(
    (r) =>
      r.issueDate &&
      r.issueDate >= lastMonthStart &&
      r.issueDate < thisMonthStart,
  );

  const allTime = computeStats(receipts);
  const thisMonth = computeStats(thisMonthReceipts);
  const lastMonth = computeStats(lastMonthReceipts);

  const monthlyData = computeMonthly(receipts);
  const vendorData = computeVendors(receipts, t.dashboard.othersLabel);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <nav className="flex justify-between items-center">
          <Link href="/" className="text-blue-400 hover:underline text-sm">
            {t.nav.back}
          </Link>
          <a
            href="/api/export"
            className="bg-zinc-800 hover:bg-zinc-700 rounded px-4 py-2 text-sm transition cursor-pointer"
          >
            {t.nav.downloadCsv}
          </a>
        </nav>

        <header>
          <h1 className="text-3xl font-bold">{t.dashboard.title}</h1>
          <p className="text-zinc-400 text-sm">{t.dashboard.subtitle}</p>
        </header>

        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-6 text-white shadow-lg">
          <p className="text-sm font-medium text-blue-100 uppercase tracking-wide">
            {t.dashboard.totalThisMonth}
          </p>
          <p className="text-4xl md:text-5xl font-bold mt-2">
            {formatMoney(thisMonth.totalSpent, primaryCurrency)}
          </p>
          <div className="flex items-center gap-3 mt-3">
            <p className="text-sm text-blue-100">
              {t.dashboard.receiptsThisMonth(thisMonth.count)}
            </p>
            <ChangeBadge
              current={thisMonth.totalSpent}
              previous={lastMonth.totalSpent}
              suffix={t.dashboard.vsLastMonth}
              newLabel={t.dashboard.newSuffix}
              variant="onAccent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KPI
            label={t.dashboard.totalAllTime}
            primary={formatMoney(allTime.totalSpent, primaryCurrency)}
          />
          <KPI
            label={t.dashboard.avgPerReceipt}
            primary={formatMoney(allTime.avg, primaryCurrency)}
            secondary={t.dashboard.totalReceiptsCount(allTime.count)}
          />
          <KPI
            label={t.dashboard.topVendor}
            primary={allTime.topVendor ?? "—"}
            secondary={
              allTime.topVendor
                ? formatMoney(allTime.topVendorAmount, primaryCurrency)
                : undefined
            }
          />
        </div>

        {otherCurrencyTotals.length > 0 && (
          <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{t.dashboard.otherCurrenciesLabel}</span>
            {otherCurrencyTotals.map(({ currency, total, count }) => (
              <span
                key={currency}
                className="bg-zinc-900 border border-zinc-800 rounded px-2 py-0.5 text-zinc-300"
              >
                {formatMoney(total, currency)} ({count})
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-zinc-900 rounded p-4">
            <h2 className="text-xs uppercase tracking-wide text-zinc-500 mb-3">
              {t.dashboard.chartByVendor}
            </h2>
            <VendorPieChart
              data={vendorData}
              emptyLabel={t.dashboard.chartEmptyVendors}
            />
          </div>
          <div className="bg-zinc-900 rounded p-4">
            <h2 className="text-xs uppercase tracking-wide text-zinc-500 mb-3">
              {t.dashboard.chartByMonth}
            </h2>
            <MonthlyBarChart
              data={monthlyData}
              emptyLabel={t.dashboard.chartEmptyDates}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

function ChangeBadge({
  current,
  previous,
  suffix,
  newLabel,
  variant = "default",
}: {
  current: number;
  previous: number;
  suffix: string;
  newLabel: string;
  variant?: "default" | "onAccent";
}) {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) {
    return (
      <span
        className={`text-xs font-medium px-2 py-0.5 rounded ${
          variant === "onAccent"
            ? "bg-white/20 text-white"
            : "bg-zinc-800 text-zinc-400"
        }`}
      >
        {newLabel} {suffix}
      </span>
    );
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  const isUp = pct > 0;
  const colorClass =
    variant === "onAccent"
      ? isUp
        ? "bg-white/20 text-white"
        : "bg-white/20 text-white"
      : isUp
        ? "bg-green-900/40 text-green-300"
        : "bg-red-900/40 text-red-300";
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded ${colorClass}`}>
      {isUp ? "▲" : "▼"} {Math.abs(pct)}% {suffix}
    </span>
  );
}

function KPI({
  label,
  primary,
  secondary,
}: {
  label: string;
  primary: string;
  secondary?: string;
}) {
  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-4">
      <div className="text-xs text-zinc-500 uppercase tracking-wide">
        {label}
      </div>
      <div className="text-xl font-semibold mt-1 truncate" title={primary}>
        {primary}
      </div>
      {secondary && (
        <div className="text-xs text-zinc-500 mt-1 truncate">{secondary}</div>
      )}
    </div>
  );
}

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

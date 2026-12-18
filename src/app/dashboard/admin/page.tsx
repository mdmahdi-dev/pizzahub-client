"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

const REVENUE_MONTH_COUNT = 6;

// Stripe reports amounts in the currency's smallest unit. Most currencies
// use 2 decimals, some use 0, and a few use 3.
const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

const THREE_DECIMAL_CURRENCIES = new Set([
  "BHD",
  "JOD",
  "KWD",
  "OMR",
  "TND",
]);

const ORDER_STATUS_COLORS: Record<string, string> = {
  pending: "#fbbf24",
  accepted: "#38bdf8",
  preparing: "#38bdf8",
  delivered: "#4ade80",
  completed: "#4ade80",
  rejected: "#f87171",
  cancelled: "#a8a29e",
  canceled: "#a8a29e",
  unknown: "#78716c",
};

const MENU_STATUS_COLORS: Record<string, string> = {
  approved: "#4ade80",
  pending: "#fbbf24",
  rejected: "#f87171",
  unknown: "#78716c",
};

type AnalyticsStatusCounts = Record<string, number>;

type MonthlyRevenueEntry = {
  month: string;
  currency: string;
  amount: number;
  transactionCount: number;
};

type AnalyticsData = {
  totalUsers: number;
  customerCount: number;
  vendorCount: number;
  totalMenuItems: number;
  menuItemsByStatus: AnalyticsStatusCounts;
  totalOrders: number;
  ordersByStatus: AnalyticsStatusCounts;
  paidSubscriptionTransactionCount: number;
  monthlyRevenue: MonthlyRevenueEntry[];
};

type RevenuePoint = {
  month: string;
  amount: number;
  transactionCount: number;
};

type StatusEntry = {
  key: string;
  label: string;
  value: number;
  color: string;
};

type KpiCard = {
  label: string;
  value: number;
  hint: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCount(value: unknown): number {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return 0;
  }

  return Math.trunc(numericValue);
}

function parseStatusCounts(value: unknown): AnalyticsStatusCounts {
  if (!isRecord(value)) return {};

  const counts: AnalyticsStatusCounts = {};

  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = rawKey.trim().toLowerCase();
    const count = toCount(rawValue);

    if (key && count > 0) {
      counts[key] = count;
    }
  }

  return counts;
}

function parseMonthlyRevenue(value: unknown): MonthlyRevenueEntry[] {
  if (!Array.isArray(value)) return [];

  const entries: MonthlyRevenueEntry[] = [];

  for (const item of value) {
    if (!isRecord(item)) continue;

    const month = typeof item.month === "string" ? item.month : "";
    const currency =
      typeof item.currency === "string"
        ? item.currency.trim().toLowerCase()
        : "";
    const amount = Number(item.amount);

    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    if (!/^[a-z]{3}$/.test(currency)) continue;
    if (!Number.isFinite(amount) || amount <= 0) continue;

    entries.push({
      month,
      currency,
      amount,
      transactionCount: toCount(item.transactionCount),
    });
  }

  return entries;
}

function parseAnalytics(value: unknown): AnalyticsData {
  const data = isRecord(value) ? value : {};

  return {
    totalUsers: toCount(data.totalUsers),
    customerCount: toCount(data.customerCount),
    vendorCount: toCount(data.vendorCount),
    totalMenuItems: toCount(data.totalMenuItems),
    menuItemsByStatus: parseStatusCounts(data.menuItemsByStatus),
    totalOrders: toCount(data.totalOrders),
    ordersByStatus: parseStatusCounts(data.ordersByStatus),
    paidSubscriptionTransactionCount: toCount(
      data.paidSubscriptionTransactionCount
    ),
    monthlyRevenue: parseMonthlyRevenue(data.monthlyRevenue),
  };
}

async function getAuthToken() {
  const tokenResponse = await authClient.token();

  if (tokenResponse.error || !tokenResponse.data?.token) {
    throw new Error(
      tokenResponse.error?.message ||
        "Authentication token could not be retrieved."
    );
  }

  return tokenResponse.data.token;
}

// Build the current UTC month plus the previous five, oldest first.
function getRecentUtcMonths(count: number): string[] {
  const now = new Date();
  const months: string[] = [];

  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1)
    );

    months.push(
      `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(
        2,
        "0"
      )}`
    );
  }

  return months;
}

function formatMonthLabel(month: string, includeYear = false) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);

  if (!match) return month;

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)
  );

  return date.toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
    ...(includeYear ? { year: "numeric" } : {}),
  });
}

function formatStatusLabel(status: string) {
  return status
    .replace(/[_-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ");
}

function formatCount(value: number) {
  return value.toLocaleString("en-US");
}

function getCurrencyDivisor(currency: string) {
  const normalized = currency.trim().toUpperCase();

  if (THREE_DECIMAL_CURRENCIES.has(normalized)) {
    return 1000;
  }

  if (ZERO_DECIMAL_CURRENCIES.has(normalized)) {
    return 1;
  }

  return 100;
}

function formatCurrencyAmount(
  smallestUnitAmount: number,
  currency: string
) {
  const normalized = currency.trim().toUpperCase();
  const divisor = getCurrencyDivisor(normalized);
  const amount = smallestUnitAmount / divisor;

  if (!normalized) {
    return amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: normalized,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    })} ${normalized}`;
  }
}

function buildStatusEntries(
  counts: AnalyticsStatusCounts,
  colors: Record<string, string>
): StatusEntry[] {
  return Object.entries(counts)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({
      key,
      label: formatStatusLabel(key),
      value,
      color: colors[key] ?? "#fb923c",
    }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

function truncateLabel(label: string, maxLength = 14) {
  return label.length > maxLength
    ? `${label.slice(0, maxLength - 1)}…`
    : label;
}

function RevenueBarChart({
  series,
  currency,
}: {
  series: RevenuePoint[];
  currency: string;
}) {
  const width = 520;
  const height = 220;
  const paddingTop = 16;
  const paddingBottom = 30;
  const plotHeight = height - paddingTop - paddingBottom;
  const slot = width / series.length;
  const barWidth = Math.min(slot * 0.5, 44);
  const maxAmount = Math.max(...series.map((point) => point.amount), 1);
  const totalAmount = series.reduce(
    (sum, point) => sum + point.amount,
    0
  );
  const totalTransactions = series.reduce(
    (sum, point) => sum + point.transactionCount,
    0
  );

  return (
    <figure>
      <figcaption className="sr-only">
        Monthly subscription revenue in {currency.toUpperCase()} for
        the last six months.
      </figcaption>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Monthly subscription revenue in ${currency.toUpperCase()}: ${formatCurrencyAmount(
          totalAmount,
          currency
        )} across ${formatCount(
          totalTransactions
        )} transactions in the last six months.`}
        className="h-auto w-full"
      >
        <line
          x1="0"
          y1={paddingTop + plotHeight}
          x2={width}
          y2={paddingTop + plotHeight}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        {series.map((point, index) => {
          const barHeight =
            point.amount > 0
              ? Math.max((point.amount / maxAmount) * plotHeight, 4)
              : 0;
          const x = index * slot + (slot - barWidth) / 2;
          const y = paddingTop + plotHeight - barHeight;

          return (
            <g key={point.month}>
              <title>
                {`${formatMonthLabel(
                  point.month,
                  true
                )}: ${formatCurrencyAmount(point.amount, currency)} from ${formatCount(
                  point.transactionCount
                )} transactions`}
              </title>

              {point.amount > 0 ? (
                <motion.rect
                  key={`${currency}-${point.month}`}
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={6}
                  fill="#f97316"
                  style={{
                    transformBox: "fill-box",
                    transformOrigin: "bottom",
                  }}
                  initial={{ scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={{
                    duration: 0.55,
                    delay: 0.05 * index,
                    ease: EASE_OUT,
                  }}
                />
              ) : (
                <rect
                  x={x}
                  y={paddingTop + plotHeight - 2}
                  width={barWidth}
                  height={2}
                  rx={1}
                  fill="rgba(255,255,255,0.15)"
                />
              )}

              <text
                x={index * slot + slot / 2}
                y={height - 8}
                textAnchor="middle"
                fill="#a8a29e"
                fontSize="12"
              >
                {formatMonthLabel(point.month)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function HorizontalBarChart({
  entries,
  total,
  ariaLabel,
}: {
  entries: StatusEntry[];
  total: number;
  ariaLabel: string;
}) {
  const chartWidth = 440;
  const rowHeight = 34;
  const labelWidth = 112;
  const valueWidth = 52;
  const barWidth = chartWidth - labelWidth - valueWidth;
  const height = entries.length * rowHeight + 4;
  const maxValue = Math.max(...entries.map((entry) => entry.value), 1);

  return (
    <figure>
      <figcaption className="sr-only">{ariaLabel}</figcaption>

      <svg
        viewBox={`0 0 ${chartWidth} ${height}`}
        role="img"
        aria-label={ariaLabel}
        className="h-auto w-full"
      >
        {entries.map((entry, index) => {
          const y = index * rowHeight + 4;
          const filledWidth = Math.max(
            (entry.value / maxValue) * barWidth,
            entry.value > 0 ? 4 : 0
          );
          const percentage =
            total > 0 ? Math.round((entry.value / total) * 100) : 0;

          return (
            <g key={entry.key}>
              <title>
                {`${entry.label}: ${formatCount(
                  entry.value
                )} (${percentage}% of ${formatCount(total)})`}
              </title>

              <text
                x="0"
                y={y + 18}
                fill="#d6d3d1"
                fontSize="12"
              >
                {truncateLabel(entry.label)}
              </text>

              <rect
                x={labelWidth}
                y={y + 6}
                width={barWidth}
                height="16"
                rx="8"
                fill="rgba(255,255,255,0.06)"
              />

              <motion.rect
                key={`${entry.key}-${entry.value}`}
                x={labelWidth}
                y={y + 6}
                width={filledWidth}
                height="16"
                rx="8"
                fill={entry.color}
                style={{
                  transformBox: "fill-box",
                  transformOrigin: "left",
                }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.6,
                  delay: 0.08 * index,
                  ease: EASE_OUT,
                }}
              />

              <text
                x={chartWidth}
                y={y + 18}
                textAnchor="end"
                fill="#e7e5e4"
                fontSize="12"
                fontWeight="600"
              >
                {formatCount(entry.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function ChartEmptyState({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-white/10 bg-[#211a15] px-5 py-10 text-center">
      <p className="text-sm font-semibold text-stone-200">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-stone-500">
        {message}
      </p>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedCurrency, setSelectedCurrency] = useState("");

  const isAdmin = session?.user.role === "admin";

  // Protect this page: only authenticated admins can access it.
  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (session.user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [isPending, session, router]);

  // Load analytics once per mount/retry. The request is aborted when the
  // page unmounts so state is never updated after teardown.
  useEffect(() => {
    if (isPending || !isAdmin) return;

    const controller = new AbortController();

    const loadAnalytics = async () => {
      try {
        setLoading(true);
        setError("");
        setUnauthorized(false);

        const token = await getAuthToken();

        const response = await fetch(`${API_URL}/api/admin/analytics`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        let payload: unknown = null;

        try {
          payload = await response.json();
        } catch {
          payload = null;
        }

        const message =
          isRecord(payload) && typeof payload.message === "string"
            ? payload.message
            : "";

        if (response.status === 401 || response.status === 403) {
          setUnauthorized(true);

          throw new Error(
            message ||
              "Your account is not authorized to view admin analytics."
          );
        }

        if (
          !response.ok ||
          !isRecord(payload) ||
          payload.success !== true
        ) {
          throw new Error(message || "Could not load admin analytics.");
        }

        setAnalytics(parseAnalytics(payload.data));
      } catch (loadError: unknown) {
        if (
          loadError instanceof Error &&
          loadError.name === "AbortError"
        ) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Something went wrong while loading admin analytics."
        );

        setAnalytics(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => controller.abort();
  }, [isPending, isAdmin, reloadKey]);

  const months = useMemo(
    () => getRecentUtcMonths(REVENUE_MONTH_COUNT),
    []
  );

  // Currencies are aggregated independently; amounts in different
  // currencies are never combined into one total.
  const currencyTotals = useMemo(() => {
    const totals = new Map<string, number>();

    for (const entry of analytics?.monthlyRevenue ?? []) {
      totals.set(
        entry.currency,
        (totals.get(entry.currency) ?? 0) + entry.amount
      );
    }

    return totals;
  }, [analytics]);

  const currencies = useMemo(
    () =>
      Array.from(currencyTotals.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([currency]) => currency),
    [currencyTotals]
  );

  const activeCurrency =
    selectedCurrency && currencies.includes(selectedCurrency)
      ? selectedCurrency
      : currencies[0] ?? "";

  const revenueSeries = useMemo<RevenuePoint[]>(() => {
    if (!activeCurrency) return [];

    const entries = analytics?.monthlyRevenue ?? [];

    return months.map((month) => {
      const entry = entries.find(
        (item) =>
          item.month === month && item.currency === activeCurrency
      );

      return {
        month,
        amount: entry?.amount ?? 0,
        transactionCount: entry?.transactionCount ?? 0,
      };
    });
  }, [analytics, months, activeCurrency]);

  const revenueTotal = revenueSeries.reduce(
    (sum, point) => sum + point.amount,
    0
  );
  const revenueTransactionTotal = revenueSeries.reduce(
    (sum, point) => sum + point.transactionCount,
    0
  );

  const orderStatusEntries = useMemo(
    () =>
      buildStatusEntries(
        analytics?.ordersByStatus ?? {},
        ORDER_STATUS_COLORS
      ),
    [analytics]
  );

  const menuStatusEntries = useMemo(
    () =>
      buildStatusEntries(
        analytics?.menuItemsByStatus ?? {},
        MENU_STATUS_COLORS
      ),
    [analytics]
  );

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <p role="status" className="text-stone-400">
          Loading admin analytics...
        </p>
      </main>
    );
  }

  const totalUsers = analytics?.totalUsers ?? 0;
  const totalOrders = analytics?.totalOrders ?? 0;
  const totalMenuItems = analytics?.totalMenuItems ?? 0;

  const kpis: KpiCard[] = [
    {
      label: "Total users",
      value: totalUsers,
      hint: "All registered accounts",
    },
    {
      label: "Customers",
      value: analytics?.customerCount ?? 0,
      hint: "Customer accounts",
    },
    {
      label: "Vendors",
      value: analytics?.vendorCount ?? 0,
      hint: "Vendor accounts",
    },
    {
      label: "Total menu items",
      value: totalMenuItems,
      hint: `${formatCount(
        analytics?.menuItemsByStatus.approved ?? 0
      )} approved`,
    },
    {
      label: "Total orders",
      value: totalOrders,
      hint: `${formatCount(
        analytics?.ordersByStatus.pending ?? 0
      )} pending`,
    },
    {
      label: "Paid subscription transactions",
      value: analytics?.paidSubscriptionTransactionCount ?? 0,
      hint: "Successful vendor plan payments",
    },
  ];

  return (
    <main className="min-h-screen bg-[#15110e] text-white">
      {/* Header */}
      <motion.header
        className="border-b border-white/10 bg-[#1b1612]"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" className="text-2xl font-black">
            Pizza<span className="text-orange-500">Hub</span>
            <span className="ml-2 text-sm font-medium text-stone-500">
              Admin
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/dashboard/admin"
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
            >
              Overview
            </Link>

            <Link
              href="/dashboard/admin/menu"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Menu approvals
            </Link>

            <Link
              href="/dashboard/admin/users"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Users
            </Link>

            <Link
              href="/dashboard/admin/transactions"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Transactions
            </Link>

            <Link
              href="/menu"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Browse menu
            </Link>

            <button
              onClick={handleSignOut}
              className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold transition hover:border-orange-400 hover:text-orange-400"
            >
              Sign out
            </button>
          </div>
        </div>
      </motion.header>

      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
        {/* Page heading */}
        <motion.section
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
        >
          <motion.p
            variants={fadeUpVariants}
            className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400"
          >
            Admin workspace
          </motion.p>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-3 text-3xl font-black sm:text-4xl"
          >
            Analytics overview
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Platform-wide counts for accounts, menu items, orders, and
            paid vendor subscriptions, plus the last six months of
            subscription revenue.
          </motion.p>
        </motion.section>

        <AnimatePresence mode="wait" initial={false}>
        {/* Loading skeleton */}
        {loading ? (
          <motion.div
            key="loading"
            aria-busy="true"
            className="mt-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <p role="status" className="sr-only">
              Loading admin analytics...
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((card) => (
                <div
                  key={card}
                  className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6"
                >
                  <div className="h-3 w-28 animate-pulse rounded bg-white/[0.06]" />
                  <div className="mt-4 h-8 w-20 animate-pulse rounded bg-white/[0.08]" />
                  <div className="mt-3 h-3 w-32 animate-pulse rounded bg-white/[0.04]" />
                </div>
              ))}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6 lg:col-span-2">
                <div className="h-4 w-56 animate-pulse rounded bg-white/[0.06]" />
                <div className="mt-3 h-3 w-72 animate-pulse rounded bg-white/[0.04]" />
                <div className="mt-8 h-52 w-full animate-pulse rounded-xl bg-white/[0.04]" />
              </div>

              {[0, 1].map((chart) => (
                <div
                  key={chart}
                  className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6"
                >
                  <div className="h-4 w-40 animate-pulse rounded bg-white/[0.06]" />
                  <div className="mt-3 h-3 w-56 animate-pulse rounded bg-white/[0.04]" />
                  <div className="mt-8 h-40 w-full animate-pulse rounded-xl bg-white/[0.04]" />
                </div>
              ))}
            </div>
          </motion.div>
        ) : error ? (
          /* Error */
          <motion.div
            key="error"
            role="alert"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="mt-10 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
          >
            <div className="text-4xl">{unauthorized ? "🔒" : "⚠️"}</div>

            <h2 className="mt-4 text-xl font-bold">
              {unauthorized
                ? "Administrator access required"
                : "We couldn't load analytics"}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error}
            </p>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                onClick={() => setReloadKey((key) => key + 1)}
                className="rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Try again
              </button>

              {unauthorized && (
                <Link
                  href="/login"
                  className="rounded-full border border-white/15 px-6 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
                >
                  Sign in again
                </Link>
              )}
            </div>
          </motion.div>
        ) : (
        /* Analytics content */
        <motion.div
          key="content"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <>
            {/* KPI cards */}
            <motion.section
              aria-label="Platform key metrics"
              className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
              initial="hidden"
              animate="visible"
              variants={staggerContainerVariants}
            >
              {kpis.map((kpi) => (
                <motion.article
                  key={kpi.label}
                  variants={fadeUpVariants}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 transition-colors hover:border-orange-400/30 sm:p-6"
                >
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-orange-500"
                    />
                    {kpi.label}
                  </p>

                  <p className="mt-3 text-3xl font-black text-white">
                    {formatCount(kpi.value)}
                  </p>

                  <p className="mt-2 text-xs text-stone-400">
                    {kpi.hint}
                  </p>
                </motion.article>
              ))}
            </motion.section>

            {/* Charts */}
            <motion.section
              aria-label="Analytics charts"
              className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2"
              initial={{ opacity: 0, y: 25 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.15, ease: EASE_OUT }}
            >
              {/* Monthly revenue */}
              <article className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6 lg:col-span-2">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold">
                      Monthly subscription revenue
                    </h2>
                    <p className="mt-1 text-xs leading-6 text-stone-500">
                      Paid vendor subscription transactions from the
                      last six UTC months. Amounts are grouped by
                      currency and never combined across currencies.
                    </p>
                  </div>

                  {currencies.length > 0 && (
                    <div className="sm:shrink-0">
                      <label
                        htmlFor="revenue-currency"
                        className="block text-xs font-bold uppercase tracking-wider text-stone-500"
                      >
                        Currency
                      </label>

                      <select
                        id="revenue-currency"
                        value={activeCurrency}
                        onChange={(event) =>
                          setSelectedCurrency(event.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-white/15 bg-[#15110e] px-4 py-2.5 text-sm font-semibold text-white outline-none transition focus:border-orange-400 sm:w-56"
                      >
                        {currencies.map((currency) => (
                          <option
                            key={currency}
                            value={currency}
                            className="bg-[#1b1612]"
                          >
                            {`${currency.toUpperCase()} — ${formatCurrencyAmount(
                              currencyTotals.get(currency) ?? 0,
                              currency
                            )}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="mt-6">
                  {revenueSeries.length === 0 ? (
                    <ChartEmptyState
                      title="No subscription revenue yet"
                      message="Paid vendor subscription transactions will appear here after Stripe records them."
                    />
                  ) : (
                    <>
                      <RevenueBarChart
                        series={revenueSeries}
                        currency={activeCurrency}
                      />

                      <ul
                        aria-label="Monthly revenue details"
                        className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
                      >
                        {revenueSeries.map((point) => (
                          <li
                            key={point.month}
                            className="rounded-xl border border-white/10 bg-[#211a15] p-3"
                          >
                            <p className="text-xs font-semibold text-stone-400">
                              {formatMonthLabel(point.month, true)}
                            </p>
                            <p className="mt-1 text-sm font-bold text-white">
                              {formatCurrencyAmount(
                                point.amount,
                                activeCurrency
                              )}
                            </p>
                            <p className="mt-1 text-[11px] text-stone-500">
                              {formatCount(point.transactionCount)}{" "}
                              {point.transactionCount === 1
                                ? "transaction"
                                : "transactions"}
                            </p>
                          </li>
                        ))}
                      </ul>

                      <p className="mt-4 text-xs text-stone-500">
                        Six-month total:{" "}
                        <span className="font-semibold text-stone-300">
                          {formatCurrencyAmount(
                            revenueTotal,
                            activeCurrency
                          )}
                        </span>{" "}
                        from{" "}
                        {formatCount(revenueTransactionTotal)}{" "}
                        {revenueTransactionTotal === 1
                          ? "transaction"
                          : "transactions"}
                        .
                      </p>
                    </>
                  )}
                </div>
              </article>

              {/* Orders by status */}
              <article className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-bold">Orders by status</h2>
                  <span className="text-xs font-semibold text-stone-500">
                    {formatCount(totalOrders)} total
                  </span>
                </div>

                <p className="mt-1 text-xs leading-6 text-stone-500">
                  All orders grouped by their current status.
                </p>

                <div className="mt-6">
                  {totalOrders === 0 || orderStatusEntries.length === 0 ? (
                    <ChartEmptyState
                      title="No orders recorded"
                      message="Orders placed by customers will be grouped by status here."
                    />
                  ) : (
                    <>
                      <HorizontalBarChart
                        entries={orderStatusEntries}
                        total={totalOrders}
                        ariaLabel={`Orders by status: ${orderStatusEntries
                          .map(
                            (entry) =>
                              `${entry.label} ${formatCount(entry.value)}`
                          )
                          .join(", ")}.`}
                      />

                      <ul className="sr-only">
                        {orderStatusEntries.map((entry) => (
                          <li key={entry.key}>
                            {entry.label}: {formatCount(entry.value)} of{" "}
                            {formatCount(totalOrders)} orders
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </article>

              {/* Menu items by status */}
              <article className="rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-bold">
                    Menu items by approval status
                  </h2>
                  <span className="text-xs font-semibold text-stone-500">
                    {formatCount(totalMenuItems)} total
                  </span>
                </div>

                <p className="mt-1 text-xs leading-6 text-stone-500">
                  Vendor submissions grouped by admin review status.
                  Only approved and active items appear on the public
                  menu.
                </p>

                <div className="mt-6">
                  {totalMenuItems === 0 ||
                  menuStatusEntries.length === 0 ? (
                    <ChartEmptyState
                      title="No menu items recorded"
                      message="Vendor menu submissions will be grouped by approval status here."
                    />
                  ) : (
                    <>
                      <HorizontalBarChart
                        entries={menuStatusEntries}
                        total={totalMenuItems}
                        ariaLabel={`Menu items by approval status: ${menuStatusEntries
                          .map(
                            (entry) =>
                              `${entry.label} ${formatCount(entry.value)}`
                          )
                          .join(", ")}.`}
                      />

                      <ul className="sr-only">
                        {menuStatusEntries.map((entry) => (
                          <li key={entry.key}>
                            {entry.label}: {formatCount(entry.value)} of{" "}
                            {formatCount(totalMenuItems)} menu items
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </article>
            </motion.section>
          </>
        </motion.div>
        )}
        </AnimatePresence>
      </div>
    </main>
  );
}

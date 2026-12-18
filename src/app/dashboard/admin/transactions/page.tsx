"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

const PAGE_SIZE = 20;

type StatusFilter =
  | "all"
  | "paid"
  | "pending"
  | "failed"
  | "refunded"
  | "cancelled"
  | "unpaid";

type AdminTransaction = {
  id: string;
  type?: string | null;
  provider?: string | null;
  description?: string;
  status?: string | null;
  vendorId?: string | null;
  vendorName?: string;
  vendorEmail?: string;
  plan?: string | null;
  amount?: number | string | null;
  amountPaid?: number | string | null;
  currency?: string | null;
  billingReason?: string | null;
  invoiceId?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  paidAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type TransactionsResponse = {
  success: boolean;
  message?: string;
  results?: number;
  pagination?: Partial<Pagination>;
  data?: AdminTransaction[];
};

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Cancelled" },
  { value: "unpaid", label: "Unpaid" },
];

const STATUS_STYLES: Record<string, string> = {
  paid: "border-green-400/30 bg-green-400/10 text-green-300",
  pending: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  open: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  draft: "border-white/15 bg-white/5 text-stone-300",
  failed: "border-red-400/30 bg-red-400/10 text-red-300",
  unpaid: "border-red-400/30 bg-red-400/10 text-red-300",
  past_due: "border-red-400/30 bg-red-400/10 text-red-300",
  incomplete: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  uncollectible: "border-red-400/30 bg-red-400/10 text-red-300",
  refunded: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  cancelled: "border-white/15 bg-white/5 text-stone-300",
  canceled: "border-white/15 bg-white/5 text-stone-300",
  void: "border-white/15 bg-white/5 text-stone-300",
  unknown: "border-white/15 bg-white/5 text-stone-300",
};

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

function getStatusKey(status?: string | null) {
  const normalized = status?.trim().toLowerCase();

  return normalized && normalized in STATUS_STYLES
    ? normalized
    : "unknown";
}

function formatStatusLabel(status?: string | null) {
  const normalized = status?.trim();

  if (!normalized) {
    return "Status unavailable";
  }

  return normalized
    .replace(/[_-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ");
}

function formatPlan(plan?: string | null) {
  if (!plan?.trim()) {
    return "Not available";
  }

  return plan.trim().charAt(0).toUpperCase() + plan.trim().slice(1);
}

function formatAmount(
  amount?: number | string | null,
  currency?: string | null
) {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return "Not available";
  }

  const normalizedCurrency = currency?.trim().toUpperCase();

  if (!normalizedCurrency) {
    return `${(numericAmount / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  const value = ZERO_DECIMAL_CURRENCIES.has(normalizedCurrency)
    ? numericAmount
    : numericAmount / 100;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: normalizedCurrency,
    }).format(value);
  } catch {
    return `${value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${normalizedCurrency}`;
  }
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getTransactionAmount(transaction: AdminTransaction) {
  return transaction.amountPaid ?? transaction.amount;
}

export default function AdminTransactionsPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const [transactions, setTransactions] = useState<AdminTransaction[]>(
    []
  );
  const [pagination, setPagination] = useState<Pagination | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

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

  // Load transactions for the current page and status filter.
  useEffect(() => {
    if (isPending || !isAdmin) return;

    const controller = new AbortController();

    const loadTransactions = async () => {
      try {
        setLoading(true);
        setError("");
        setUnauthorized(false);

        const token = await getAuthToken();

        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (status !== "all") {
          params.set("status", status);
        }

        const response = await fetch(
          `${API_URL}/api/admin/transactions?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          }
        );

        let result: TransactionsResponse | null = null;

        try {
          result = (await response.json()) as TransactionsResponse;
        } catch {
          result = null;
        }

        if (response.status === 401 || response.status === 403) {
          setUnauthorized(true);

          throw new Error(
            result?.message ||
              "Your account is not authorized to view transactions."
          );
        }

        if (
          !response.ok ||
          !result?.success ||
          !Array.isArray(result.data)
        ) {
          throw new Error(
            result?.message || "Could not load transactions."
          );
        }

        const responsePage = result.pagination;
        const limit = responsePage?.limit ?? PAGE_SIZE;
        const total = responsePage?.total ?? result.data.length;
        const totalPages =
          responsePage?.totalPages ??
          (total === 0 ? 0 : Math.ceil(total / limit));

        setTransactions(result.data);
        setPagination({
          page: responsePage?.page ?? page,
          limit,
          total,
          totalPages,
        });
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
            : "Something went wrong while loading transactions."
        );

        setTransactions([]);
        setPagination(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadTransactions();

    return () => controller.abort();
  }, [isPending, isAdmin, page, status, reloadKey]);

  const handleStatusChange = (nextStatus: StatusFilter) => {
    if (nextStatus === status) return;

    setStatus(nextStatus);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1) return;

    const totalPages = pagination?.totalPages ?? 0;

    if (totalPages > 0 && nextPage > totalPages) return;

    setPage(nextPage);
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading admin transactions...
        </motion.p>
      </main>
    );
  }

  const hasFilter = status !== "all";
  const total = pagination?.total ?? 0;
  const currentPage = pagination?.page ?? page;
  const totalPages = pagination?.totalPages ?? 0;
  const limit = pagination?.limit ?? PAGE_SIZE;
  const rangeStart =
    total === 0 ? 0 : (currentPage - 1) * limit + 1;
  const rangeEnd = Math.min(currentPage * limit, total);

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
              className="text-sm text-stone-300 transition hover:text-orange-400"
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
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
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
            Transactions
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Review vendor subscription payments, their current status,
            and invoice references.
          </motion.p>
        </motion.section>

        {/* Status filters */}
        <motion.section
          aria-label="Filter transactions by status"
          className="mt-8 rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT }}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Filter by status
          </p>

          <div
            role="group"
            aria-label="Filter transactions by status"
            className="mt-3 flex flex-wrap gap-2"
          >
            {STATUS_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleStatusChange(option.value)}
                aria-pressed={status === option.value}
                className={
                  status === option.value
                    ? "rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition"
                    : "rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-300 transition hover:border-orange-400 hover:text-orange-400"
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </motion.section>

        {/* Transaction count */}
        {!loading && !error && transactions.length > 0 && (
          <p role="status" className="mt-8 text-sm text-stone-400">
            {total} {total === 1 ? "transaction" : "transactions"} found
          </p>
        )}

        {/* Loading */}
        {loading && (
          <motion.div
            className="mt-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
          >
            <p role="status" className="text-sm text-stone-400">
              Loading transactions...
            </p>

            <div className="mt-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#211a15] p-5"
                >
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
                  </div>

                  <div className="hidden h-6 w-24 animate-pulse rounded-full bg-white/[0.05] sm:block" />

                  <div className="hidden h-4 w-20 animate-pulse rounded bg-white/[0.05] lg:block" />
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Error */}
        {!loading && error && (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
          >
            <div className="text-4xl">
              {unauthorized ? "🔒" : "⚠️"}
            </div>

            <h2 className="mt-4 text-xl font-bold">
              {unauthorized
                ? "Administrator access required"
                : "We couldn't load transactions"}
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
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && transactions.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center">
            <span className="text-6xl">💳</span>

            <h2 className="mt-5 text-2xl font-bold">
              {hasFilter
                ? "No transactions match this status"
                : "No transactions found"}
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              {hasFilter
                ? "Try a different status filter to see more payment records."
                : "Vendor subscription payments will appear here after they are recorded."}
            </p>

            {hasFilter && (
              <button
                onClick={() => handleStatusChange("all")}
                className="mt-7 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Clear filter
              </button>
            )}
          </div>
        )}

        {/* Transactions table (desktop) */}
        {!loading && !error && transactions.length > 0 && (
          <>
            <div className="mt-5 hidden overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15] lg:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <caption className="sr-only">
                    PizzaHub admin transactions
                  </caption>

                  <thead className="border-b border-white/10 bg-white/[0.03] text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Vendor
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Description
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Plan
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Amount
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Payment date
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Invoice
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.06]">
                    {transactions.map((transaction) => {
                      const statusKey = getStatusKey(
                        transaction.status
                      );

                      return (
                        <tr
                          key={transaction.id}
                          className="transition hover:bg-white/[0.03]"
                        >
                          <td className="px-5 py-4">
                            <p className="font-semibold text-stone-100">
                              {transaction.vendorName || "Unnamed vendor"}
                            </p>
                            <p className="mt-0.5 break-all text-xs text-stone-500">
                              {transaction.vendorEmail || "No email"}
                            </p>
                          </td>

                          <td className="max-w-[220px] px-5 py-4 text-stone-300">
                            {transaction.description ||
                              "No description"}
                          </td>

                          <td className="px-5 py-4 text-stone-300">
                            {formatPlan(transaction.plan)}
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-black text-orange-400">
                              {formatAmount(
                                getTransactionAmount(transaction),
                                transaction.currency
                              )}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_STYLES[statusKey]}`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-current"
                              />
                              {formatStatusLabel(transaction.status)}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-stone-300">
                            {formatDateTime(
                              transaction.paidAt ||
                                transaction.createdAt
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <span className="block max-w-[160px] break-all font-mono text-xs text-stone-400">
                              {transaction.invoiceId || "Not available"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Transaction cards (mobile and tablet) */}
            <motion.div
              className="mt-5 grid gap-4 sm:grid-cols-2 lg:hidden"
              initial="hidden"
              animate="visible"
              variants={staggerContainerVariants}
            >
              {transactions.map((transaction) => {
                const statusKey = getStatusKey(transaction.status);

                return (
                  <motion.article
                    key={transaction.id}
                    variants={fadeUpVariants}
                    whileHover={{ y: -4 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#211a15] p-5 transition-colors hover:border-orange-400/30"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold">
                          {transaction.vendorName || "Unnamed vendor"}
                        </h2>

                        <p className="mt-0.5 break-all text-xs text-stone-500">
                          {transaction.vendorEmail || "No email"}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_STYLES[statusKey]}`}
                      >
                        {formatStatusLabel(transaction.status)}
                      </span>
                    </div>

                    <p className="mt-4 text-sm leading-6 text-stone-300">
                      {transaction.description || "No description"}
                    </p>

                    <dl className="mt-4 space-y-2.5 border-t border-white/10 pt-4 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Plan</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {formatPlan(transaction.plan)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Amount</dt>
                        <dd className="text-right font-black text-orange-400">
                          {formatAmount(
                            getTransactionAmount(transaction),
                            transaction.currency
                          )}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Payment date</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {formatDateTime(
                            transaction.paidAt || transaction.createdAt
                          )}
                        </dd>
                      </div>

                      <div className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-stone-500">
                          Invoice
                        </dt>
                        <dd className="min-w-0 break-all text-right font-mono text-xs text-stone-300">
                          {transaction.invoiceId || "Not available"}
                        </dd>
                      </div>
                    </dl>
                  </motion.article>
                );
              })}
            </motion.div>
          </>
        )}

        {/* Pagination */}
        {!loading &&
          !error &&
          transactions.length > 0 &&
          pagination &&
          pagination.total > 0 && (
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#1e1915] px-5 py-4 sm:flex-row">
              <p className="text-sm text-stone-400">
                Showing{" "}
                <span className="font-semibold text-stone-200">
                  {rangeStart}–{rangeEnd}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-stone-200">
                  {pagination.total}
                </span>{" "}
                {pagination.total === 1
                  ? "transaction"
                  : "transactions"}{" "}
                · Page{" "}
                <span className="font-semibold text-stone-200">
                  {currentPage}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-stone-200">
                  {Math.max(totalPages, currentPage)}
                </span>
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/15 disabled:hover:text-stone-200"
                >
                  Previous
                </button>

                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={
                    totalPages === 0 || currentPage >= totalPages
                  }
                  className="rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-orange-500"
                >
                  Next
                </button>
              </div>
            </div>
          )}
      </div>
    </main>
  );
}

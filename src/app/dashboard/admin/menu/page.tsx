"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { formatPrice } from "@/lib/format";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

type StatusFilter = "pending" | "approved" | "rejected" | "all";

type AdminMenuItem = {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  category?: string;
  location?: string;
  price: number | string;
  imageUrl?: string;
  image?: string;
  photoUrl?: string;
  status?: string;
  isActive?: boolean;
  vendorId?: string;
  vendorName?: string;
  reviewedBy?: string;
  reviewedAt?: string;
};

type MenuResponse = {
  success: boolean;
  message?: string;
  results?: number;
  data?: AdminMenuItem[];
};

type ActionResponse = {
  success: boolean;
  message?: string;
};

type ReviewAction = "approve" | "reject";

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

const STATUS_STYLES: Record<string, string> = {
  pending:
    "border-amber-400/30 bg-[#15110e]/90 text-amber-300",
  approved:
    "border-green-400/30 bg-[#15110e]/90 text-green-300",
  rejected:
    "border-red-400/30 bg-[#15110e]/90 text-red-300",
  unknown:
    "border-white/15 bg-[#15110e]/90 text-stone-300",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  unknown: "Status unavailable",
};

const EMPTY_STATES: Record<
  StatusFilter,
  { title: string; description: string }
> = {
  pending: {
    title: "No pending submissions",
    description:
      "New vendor pizza submissions will appear here for review.",
  },
  approved: {
    title: "No approved items",
    description:
      "Approved menu items will appear here once you review a submission.",
  },
  rejected: {
    title: "No rejected items",
    description:
      "Rejected menu items will appear here for your records.",
  },
  all: {
    title: "No menu items found",
    description:
      "There are no vendor menu submissions in the database yet.",
  },
};

export default function AdminMenuPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [actionType, setActionType] =
    useState<ReviewAction | null>(null);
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

  // Load menu items for the selected status filter.
  useEffect(() => {
    if (isPending || !isAdmin) return;

    const controller = new AbortController();

    const loadMenu = async () => {
      try {
        setLoading(true);
        setError("");

        const tokenResponse = await authClient.token();

        if (tokenResponse.error || !tokenResponse.data?.token) {
          throw new Error(
            tokenResponse.error?.message ||
              "Authentication token could not be retrieved."
          );
        }

        const response = await fetch(
          `${API_URL}/api/admin/menu?status=${filter}`,
          {
            headers: {
              Authorization: `Bearer ${tokenResponse.data.token}`,
            },
            signal: controller.signal,
          }
        );

        const result = (await response.json()) as MenuResponse;

        if (
          !response.ok ||
          !result.success ||
          !Array.isArray(result.data)
        ) {
          throw new Error(
            result.message || "Could not load menu submissions."
          );
        }

        setItems(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading menu submissions."
        );

        setItems([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadMenu();

    return () => controller.abort();
  }, [isPending, isAdmin, filter, reloadKey]);

  const handleFilterChange = (nextFilter: StatusFilter) => {
    if (nextFilter === filter) return;

    setFilter(nextFilter);
    setSuccess("");
    setActionError("");
  };

  const handleReview = async (
    item: AdminMenuItem,
    action: ReviewAction
  ) => {
    const itemId = item._id || item.id;

    if (!itemId) {
      setActionError("This menu item is missing its database ID.");
      return;
    }

    setActingOn(itemId);
    setActionType(action);
    setActionError("");
    setSuccess("");

    try {
      const tokenResponse = await authClient.token();

      if (tokenResponse.error || !tokenResponse.data?.token) {
        throw new Error(
          tokenResponse.error?.message ||
            "Authentication token could not be retrieved."
        );
      }

      const response = await fetch(
        `${API_URL}/api/admin/menu/${itemId}/${action}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${tokenResponse.data.token}`,
          },
        }
      );

      const result = (await response.json()) as ActionResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            `Could not ${action === "approve" ? "approve" : "reject"} this menu item.`
        );
      }

      setSuccess(
        result.message ||
          `Menu item ${action === "approve" ? "approved" : "rejected"} successfully.`
      );

      // Refresh the list so the new status and filter stay accurate.
      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setActingOn(null);
      setActionType(null);
    }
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
          Loading admin menu...
        </motion.p>
      </main>
    );
  }

  const emptyState = EMPTY_STATES[filter];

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
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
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
            Menu approvals
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Review vendor pizza submissions and control what appears on
            the public menu.
          </motion.p>

          <motion.p
            variants={fadeUpVariants}
            className="mt-2 text-xs text-stone-500"
          >
            Only pending submissions can be approved or rejected.
          </motion.p>
        </motion.section>

        {/* Status filters */}
        <motion.div
          role="group"
          aria-label="Filter menu submissions by status"
          className="mt-8 flex flex-wrap gap-2"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12, ease: EASE_OUT }}
        >
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handleFilterChange(option.value)}
              aria-pressed={filter === option.value}
              className={
                filter === option.value
                  ? "rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition"
                  : "rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-300 transition hover:border-orange-400 hover:text-orange-400"
              }
            >
              {option.label}
            </button>
          ))}
        </motion.div>

        {/* Action feedback */}
        {success && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="mt-6 rounded-xl border border-green-400/20 bg-green-400/10 p-4 text-sm text-green-300"
          >
            {success}
          </motion.div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
          >
            {actionError}
          </div>
        )}

        {/* Item count */}
        {!loading && !error && items.length > 0 && (
          <p role="status" className="mt-8 text-sm text-stone-400">
            {items.length}{" "}
            {items.length === 1 ? "submission" : "submissions"} found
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
              Loading menu submissions...
            </p>

            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15]"
                >
                  <div className="h-52 animate-pulse bg-white/[0.05]" />

                  <div className="space-y-3 p-6">
                    <div className="h-5 w-2/3 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-3 w-full animate-pulse rounded bg-white/[0.04]" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-white/[0.04]" />
                    <div className="mt-5 h-16 animate-pulse rounded bg-white/[0.04]" />
                  </div>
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
            <div className="text-4xl">⚠️</div>

            <h2 className="mt-4 text-xl font-bold">
              We couldn&apos;t load menu submissions
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error}
            </p>

            <button
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-6 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Try again
            </button>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && items.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center">
            <span className="text-6xl">🍕</span>

            <h2 className="mt-5 text-2xl font-bold">
              {emptyState.title}
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              {emptyState.description}
            </p>
          </div>
        )}

        {/* Submissions */}
        {!loading && !error && items.length > 0 && (
          <motion.div
            className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            variants={staggerContainerVariants}
          >
            {items.map((item, index) => {
              const itemId =
                item._id || item.id || `${item.name}-${index}`;

              const image =
                item.imageUrl || item.image || item.photoUrl;

              const status =
                item.status?.toLowerCase() || "unknown";

              const statusStyle =
                STATUS_STYLES[status] || STATUS_STYLES.unknown;

              const statusLabel =
                STATUS_LABELS[status] || STATUS_LABELS.unknown;

              const isPending = status === "pending";

              return (
                <motion.article
                  key={itemId}
                  variants={fadeUpVariants}
                  whileHover={{ y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15] transition-colors duration-300 hover:border-orange-400/30"
                >
                  <div className="relative flex h-52 items-center justify-center overflow-hidden bg-[#332419]">
                    {image ? (
                      <img
                        src={image}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-7xl">🍕</span>
                    )}

                    <span
                      className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle}`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-current"
                      />
                      {statusLabel}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-xl font-bold">
                        {item.name}
                      </h2>

                      {typeof item.isActive === "boolean" && (
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            item.isActive
                              ? "border-green-400/20 bg-green-400/10 text-green-300"
                              : "border-white/10 bg-white/5 text-stone-400"
                          }`}
                        >
                          {item.isActive ? "Active" : "Inactive"}
                        </span>
                      )}
                    </div>

                    {item.description && (
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-stone-400">
                        {item.description}
                      </p>
                    )}

                    <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Vendor</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {item.vendorName || "Unknown vendor"}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Category</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {item.category || "Not set"}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Location</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {item.location || "Not set"}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Price</dt>
                        <dd className="text-right font-black text-orange-400">
                          {formatPrice(item.price)}
                        </dd>
                      </div>
                    </dl>

                    {isPending ? (
                      <div className="mt-5 flex gap-3 border-t border-white/10 pt-4">
                        <button
                          onClick={() =>
                            handleReview(item, "approve")
                          }
                          disabled={actingOn !== null}
                          className="flex-1 rounded-full bg-green-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actingOn === itemId &&
                          actionType === "approve"
                            ? "Approving..."
                            : "Approve"}
                        </button>

                        <button
                          onClick={() =>
                            handleReview(item, "reject")
                          }
                          disabled={actingOn !== null}
                          className="flex-1 rounded-full border border-red-400/30 px-4 py-2.5 text-sm font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actingOn === itemId &&
                          actionType === "reject"
                            ? "Rejecting..."
                            : "Reject"}
                        </button>
                      </div>
                    ) : (
                      item.reviewedBy && (
                        <p className="mt-5 border-t border-white/10 pt-4 text-xs text-stone-500">
                          Reviewed by {item.reviewedBy}
                        </p>
                      )
                    )}
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
      </div>
    </main>
  );
}

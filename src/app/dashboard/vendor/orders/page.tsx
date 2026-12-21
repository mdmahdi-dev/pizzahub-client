"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { formatPrice } from "@/lib/format";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

type StatusFilter =
  | "all"
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled";

type VendorOrder = {
  _id?: string;
  id?: string;
  customerName?: string;
  customerEmail?: string;
  itemName: string;
  itemImage?: string;
  quantity?: number;
  unitPrice?: number | string;
  totalPrice?: number | string;
  deliveryAddress?: string;
  deliveryDate?: string;
  message?: string;
  status?: string;
  rejectionReason?: string;
  createdAt?: string;
  updatedAt?: string;
  acceptedAt?: string;
  rejectedAt?: string;
  cancelledAt?: string;
};

type OrdersResponse = {
  success: boolean;
  message?: string;
  results?: number;
  data?: VendorOrder[];
};

type ActionResponse = {
  success: boolean;
  message?: string;
};

type OrderAction = "accept" | "reject";

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

const STATUS_STYLES: Record<string, string> = {
  pending:
    "border-amber-400/30 bg-[#15110e]/90 text-amber-300",
  accepted:
    "border-green-400/30 bg-[#15110e]/90 text-green-300",
  rejected:
    "border-red-400/30 bg-[#15110e]/90 text-red-300",
  cancelled:
    "border-white/15 bg-[#15110e]/90 text-stone-300",
  unknown:
    "border-white/15 bg-[#15110e]/90 text-stone-300",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled: "Cancelled",
  unknown: "Status unavailable",
};

const EMPTY_STATES: Record<
  StatusFilter,
  { title: string; description: string }
> = {
  all: {
    title: "No orders yet",
    description:
      "When customers order your pizzas, their orders will appear here.",
  },
  pending: {
    title: "No pending orders",
    description:
      "New orders waiting for your confirmation will appear here.",
  },
  accepted: {
    title: "No accepted orders",
    description:
      "Orders you accept for delivery will appear here for your records.",
  },
  rejected: {
    title: "No rejected orders",
    description:
      "Orders you reject will appear here with the reason you provided.",
  },
  cancelled: {
    title: "No cancelled orders",
    description:
      "Orders cancelled by customers before you respond will appear here.",
  },
};

const MAX_REJECTION_REASON_LENGTH = 500;

function formatDateOnly(value?: string) {
  if (!value) {
    return "Not available";
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  if (match) {
    const date = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );

    return date.toLocaleDateString("en-BD", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  return "Not available";
}

function formatDateTime(value?: string) {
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

export default function VendorOrdersPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [filter, setFilter] = useState<StatusFilter>("all");
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [actionType, setActionType] = useState<OrderAction | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [rejectingOrder, setRejectingOrder] =
    useState<VendorOrder | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const isVendor = session?.user.role === "vendor";

  // Protect this page: only authenticated vendors can access it.
  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (session.user.role !== "vendor") {
      router.replace("/dashboard");
    }
  }, [isPending, session, router]);

  // Load the authenticated vendor's own orders for the selected filter.
  useEffect(() => {
    if (isPending || !isVendor) return;

    const controller = new AbortController();

    const loadOrders = async () => {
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
          `${API_URL}/api/vendor/orders?status=${filter}`,
          {
            headers: {
              Authorization: `Bearer ${tokenResponse.data.token}`,
            },
            signal: controller.signal,
          }
        );

        const result = (await response.json()) as OrdersResponse;

        if (
          !response.ok ||
          !result.success ||
          !Array.isArray(result.data)
        ) {
          throw new Error(
            result.message || "Could not load your orders."
          );
        }

        setOrders(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading your orders."
        );

        setOrders([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadOrders();

    return () => controller.abort();
  }, [isPending, isVendor, filter, reloadKey]);

  const handleFilterChange = (nextFilter: StatusFilter) => {
    if (nextFilter === filter) return;

    setFilter(nextFilter);
    setSuccess("");
    setActionError("");
  };

  const runOrderAction = async (
    order: VendorOrder,
    action: OrderAction,
    reason = ""
  ) => {
    const orderId = order._id || order.id;

    if (!orderId) {
      setActionError("This order is missing its database ID.");
      return;
    }

    setActingOn(orderId);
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
        `${API_URL}/api/vendor/orders/${orderId}/${action}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${tokenResponse.data.token}`,
            ...(action === "reject"
              ? { "Content-Type": "application/json" }
              : {}),
          },
          ...(action === "reject"
            ? {
                body: JSON.stringify({
                  rejectionReason: reason,
                }),
              }
            : {}),
        }
      );

      const result = (await response.json()) as ActionResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            `Could not ${action} this order.`
        );
      }

      setSuccess(
        result.message ||
          `Order ${action === "accept" ? "accepted" : "rejected"} successfully.`
      );

      setRejectingOrder(null);
      setRejectionReason("");

      // Refresh the list so the status and active filter stay accurate.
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

  const handleAccept = (order: VendorOrder) => {
    runOrderAction(order, "accept");
  };

  const handleOpenReject = (order: VendorOrder) => {
    setRejectingOrder(order);
    setRejectionReason("");
    setActionError("");
    setSuccess("");
  };

  const handleCloseReject = () => {
    if (actingOn !== null) return;

    setRejectingOrder(null);
    setRejectionReason("");
  };

  const handleConfirmReject = () => {
    if (!rejectingOrder) return;

    runOrderAction(
      rejectingOrder,
      "reject",
      rejectionReason.trim()
    );
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !isVendor) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading vendor orders...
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
              Vendor
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/dashboard/vendor"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Dashboard
            </Link>

            <Link
              href="/dashboard/vendor/menu"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              My menu
            </Link>

            <Link
              href="/dashboard/vendor/subscription"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Subscription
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
            Vendor orders
          </motion.p>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-3 text-3xl font-black sm:text-4xl"
          >
            Incoming orders
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Review customer orders for your pizzas, accept the ones you
            can deliver, and reject any you cannot fulfil.
          </motion.p>

          <motion.p
            variants={fadeUpVariants}
            className="mt-2 text-xs text-stone-500"
          >
            Only pending orders can be accepted or rejected.
          </motion.p>
        </motion.section>

        {/* Status filters */}
        <motion.div
          role="group"
          aria-label="Filter orders by status"
          className="mt-8 flex flex-wrap gap-2"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15, ease: EASE_OUT }}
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
          <div
            role="status"
            className="mt-6 rounded-xl border border-green-400/20 bg-green-400/10 p-4 text-sm text-green-300"
          >
            {success}
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
          >
            {actionError}
          </div>
        )}

        {/* Order count — its own block so the count and the order cards
            below can render together when orders exist. */}
        <AnimatePresence mode="wait" initial={false}>
        {!loading && !error && orders.length > 0 && (
          <motion.p
            key={`count-${orders.length}-${filter}`}
            role="status"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="mt-8 text-sm text-stone-400"
          >
            {orders.length} {orders.length === 1 ? "order" : "orders"}{" "}
            found
          </motion.p>
        )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          /* Loading */
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-8"
          >
            <p role="status" className="text-sm text-stone-400">
              Loading your orders...
            </p>

            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15]"
                >
                  <div className="h-40 animate-pulse bg-white/[0.05]" />

                  <div className="space-y-3 p-6">
                    <div className="h-5 w-2/3 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-3 w-full animate-pulse rounded bg-white/[0.04]" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-white/[0.04]" />
                    <div className="mt-5 h-24 animate-pulse rounded bg-white/[0.04]" />
                  </div>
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
            className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
          >
            <div className="text-4xl">⚠️</div>

            <h2 className="mt-4 text-xl font-bold">
              We couldn&apos;t load your orders
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error}
            </p>

            <button
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-6 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              Try again
            </button>
          </motion.div>
        ) : orders.length === 0 ? (
          /* Empty state */
          <motion.div
            key={`empty-${filter}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center"
          >
            <span className="text-6xl">🍕</span>

            <h2 className="mt-5 text-2xl font-bold">
              {emptyState.title}
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              {emptyState.description}
            </p>
          </motion.div>
        ) : (
          /* Orders */
          <motion.div
            key={`orders-${filter}-${orders.length}`}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0 }}
            variants={staggerContainerVariants}
            className="mt-5 grid gap-6 lg:grid-cols-2"
          >
            {orders.map((order, index) => {
              const orderId =
                order._id || order.id || `${order.itemName}-${index}`;

              const status =
                order.status?.toLowerCase() || "unknown";

              const statusStyle =
                STATUS_STYLES[status] || STATUS_STYLES.unknown;

              const statusLabel =
                STATUS_LABELS[status] || STATUS_LABELS.unknown;

              const isPendingOrder = status === "pending";

              return (
                <motion.article
                  key={orderId}
                  variants={fadeUpVariants}
                  whileHover={{ y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15] transition-colors duration-300 hover:border-orange-400/30"
                >
                  <div className="relative flex h-44 items-center justify-center overflow-hidden bg-[#332419]">
                    {order.itemImage ? (
                      <img
                        src={order.itemImage}
                        alt={order.itemName}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-6xl">🍕</span>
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
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                      Order #{String(orderId).slice(-6).toUpperCase()}
                    </p>

                    <h2 className="mt-2 text-xl font-bold">
                      {order.itemName}
                    </h2>

                    <p className="mt-1 text-sm text-stone-400">
                      Placed {formatDateTime(order.createdAt)}
                    </p>

                    {/* Customer */}
                    <div className="mt-4 rounded-xl border border-white/10 bg-[#15110e] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                        Customer
                      </p>

                      <p className="mt-2 font-semibold text-stone-100">
                        {order.customerName || "Customer"}
                      </p>

                      {order.customerEmail ? (
                        <a
                          href={`mailto:${order.customerEmail}`}
                          className="mt-1 block break-all text-sm text-stone-400 transition hover:text-orange-400"
                        >
                          {order.customerEmail}
                        </a>
                      ) : (
                        <p className="mt-1 text-sm text-stone-500">
                          Email not available
                        </p>
                      )}
                    </div>

                    {/* Order details */}
                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Quantity
                        </dt>
                        <dd className="mt-1 font-semibold text-stone-100">
                          {order.quantity || 1}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Unit price
                        </dt>
                        <dd className="mt-1 font-semibold text-stone-100">
                          {formatPrice(order.unitPrice ?? 0)}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Total price
                        </dt>
                        <dd className="mt-1 text-lg font-black text-orange-400">
                          {formatPrice(order.totalPrice ?? 0)}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Delivery date
                        </dt>
                        <dd className="mt-1 font-semibold text-stone-100">
                          {formatDateOnly(order.deliveryDate)}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4 sm:col-span-2">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Delivery address
                        </dt>
                        <dd className="mt-1 leading-6 text-stone-200">
                          {order.deliveryAddress || "Not available"}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#15110e] p-4 sm:col-span-2">
                        <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Customer message
                        </dt>
                        <dd className="mt-1 leading-6 text-stone-200">
                          {order.message ||
                            "No special instructions provided."}
                        </dd>
                      </div>
                    </dl>

                    {order.rejectionReason && (
                      <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/[0.07] p-4 text-sm">
                        <p className="text-xs font-semibold uppercase tracking-wider text-red-300">
                          Rejection reason
                        </p>
                        <p className="mt-1 leading-6 text-red-200/90">
                          {order.rejectionReason}
                        </p>
                      </div>
                    )}

                    {/* Pending actions */}
                    {isPendingOrder && (
                      <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row">
                        <button
                          onClick={() => handleAccept(order)}
                          disabled={actingOn !== null}
                          className="flex-1 rounded-full bg-green-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actingOn === orderId &&
                          actionType === "accept"
                            ? "Accepting..."
                            : "Accept order"}
                        </button>

                        <button
                          onClick={() => handleOpenReject(order)}
                          disabled={actingOn !== null}
                          className="flex-1 rounded-full border border-red-400/30 px-5 py-2.5 text-sm font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Reject order
                        </button>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* Reject confirmation dialog */}
      <AnimatePresence>
      {rejectingOrder && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="presentation"
          onClick={handleCloseReject}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-order-title"
            className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Reject order
            </p>

            <h2
              id="reject-order-title"
              className="mt-3 text-2xl font-black"
            >
              Reject {rejectingOrder.itemName}?
            </h2>

            <p className="mt-2 text-sm leading-6 text-stone-400">
              This order will be marked as rejected and the customer
              will not receive it. You can optionally explain why.
            </p>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleConfirmReject();
              }}
              className="mt-6"
            >
              <label
                htmlFor="rejectionReason"
                className="mb-2 block text-sm font-semibold"
              >
                Rejection reason (optional)
              </label>

              <textarea
                id="rejectionReason"
                value={rejectionReason}
                onChange={(event) =>
                  setRejectionReason(event.target.value)
                }
                maxLength={MAX_REJECTION_REASON_LENGTH}
                rows={3}
                disabled={actingOn !== null}
                placeholder="e.g. We are out of ingredients for this order."
                className="w-full resize-y rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500 disabled:opacity-60"
              />

              <p className="mt-2 text-right text-xs text-stone-500">
                {rejectionReason.length}/
                {MAX_REJECTION_REASON_LENGTH} characters
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={handleCloseReject}
                  disabled={actingOn !== null}
                  className="flex-1 rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Keep order
                </button>

                <button
                  type="submit"
                  disabled={actingOn !== null}
                  className="flex-1 rounded-full bg-red-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actingOn !== null && actionType === "reject"
                    ? "Rejecting..."
                    : "Confirm rejection"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { formatPrice } from "@/lib/format";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

type CustomerOrder = {
  _id?: string;
  id?: string;
  customerName?: string;
  customerEmail?: string;
  vendorName?: string;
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

type OrderResponse = {
  success: boolean;
  message?: string;
  data?: CustomerOrder;
};

const STATUS_STYLES: Record<string, string> = {
  pending:
    "border-amber-400/30 bg-amber-400/10 text-amber-300",
  accepted:
    "border-green-400/30 bg-green-400/10 text-green-300",
  rejected:
    "border-red-400/30 bg-red-400/10 text-red-300",
  cancelled:
    "border-white/15 bg-white/5 text-stone-300",
  unknown:
    "border-white/15 bg-white/5 text-stone-300",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled: "Cancelled",
  unknown: "Status unavailable",
};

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

type TimelineStepState =
  | "completed"
  | "current"
  | "upcoming"
  | "rejected"
  | "cancelled"
  | "unknown";

type TimelineStep = {
  key: string;
  title: string;
  subtitle: string;
  state: TimelineStepState;
  time: string;
};

const TIMELINE_NODE_STYLES: Record<TimelineStepState, string> = {
  completed: "border-green-400 bg-green-500 text-[#15110e]",
  current: "border-amber-400 bg-amber-400/15",
  upcoming: "border-dashed border-stone-600 bg-transparent",
  rejected: "border-red-400 bg-red-500 text-white",
  cancelled: "border-stone-500 bg-white/10 text-stone-300",
  unknown: "border-stone-500 bg-white/5 text-stone-400",
};

const TIMELINE_LINE_STYLES: Record<TimelineStepState, string> = {
  completed: "bg-green-400/50",
  current: "bg-amber-400/40",
  upcoming: "bg-white/10",
  rejected: "bg-red-400/40",
  cancelled: "bg-white/15",
  unknown: "bg-white/10",
};

const TIMELINE_TITLE_STYLES: Record<TimelineStepState, string> = {
  completed: "text-stone-100",
  current: "text-amber-300",
  upcoming: "text-stone-600",
  rejected: "text-red-300",
  cancelled: "text-stone-300",
  unknown: "text-stone-400",
};

const TIMELINE_META_STYLES: Record<TimelineStepState, string> = {
  completed: "text-stone-400",
  current: "font-semibold text-amber-400",
  upcoming: "text-stone-600",
  rejected: "text-red-300/90",
  cancelled: "text-stone-400",
  unknown: "text-stone-500",
};

const TIMELINE_NODE_GLYPHS: Partial<Record<TimelineStepState, string>> = {
  completed: "✓",
  rejected: "✕",
  cancelled: "✕",
  unknown: "?",
};

/**
 * Builds the visual progression of an order: "Order Placed" is always the
 * first stage, the actual status transition is the middle stage, and the
 * final completion stage is only ever marked as reached when the data says
 * so (rejected/cancelled orders end at their real terminal outcome).
 */
function buildTimelineSteps(
  order: CustomerOrder,
  status: string
): TimelineStep[] {
  const steps: TimelineStep[] = [
    {
      key: "placed",
      title: "Order Placed",
      subtitle: "We received your order",
      state: "completed",
      time: formatDateTime(order.createdAt),
    },
  ];

  if (status === "pending") {
    steps.push({
      key: "awaiting",
      title: "Awaiting Vendor",
      subtitle: "The vendor is reviewing your order",
      state: "current",
      time: "In progress",
    });
  } else if (status === "accepted") {
    steps.push({
      key: "accepted",
      title: "Order Accepted",
      subtitle: "The vendor accepted your order",
      state: "completed",
      time: formatDateTime(order.acceptedAt),
    });
  } else if (status === "rejected") {
    steps.push({
      key: "rejected",
      title: "Order Rejected",
      subtitle: "The vendor declined this order",
      state: "rejected",
      time: formatDateTime(order.rejectedAt),
    });
  } else if (status === "cancelled") {
    steps.push({
      key: "cancelled",
      title: "Order Cancelled",
      subtitle: "You cancelled this order",
      state: "cancelled",
      time: formatDateTime(order.cancelledAt),
    });
  } else {
    steps.push({
      key: "unknown",
      title: "Status unavailable",
      subtitle: "The latest status could not be determined",
      state: "unknown",
      time: formatDateTime(order.updatedAt),
    });
  }

  const isTerminal = status === "rejected" || status === "cancelled";

  steps.push({
    key: "completion",
    title: "Order Completed",
    subtitle: isTerminal
      ? "This order ended before reaching this step"
      : "Marked complete when the order is fulfilled",
    state: "upcoming",
    time: "Not reached yet",
  });

  return steps;
}

export default function OrderDetailsPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  const { data: session, isPending } = authClient.useSession();

  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");

  const isCustomer = session?.user.role === "customer";

  // Protect this page: only authenticated customers can access it.
  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (session.user.role !== "customer") {
      router.replace("/dashboard");
    }
  }, [isPending, session, router]);

  useEffect(() => {
    if (isPending || !isCustomer || !id) return;

    const controller = new AbortController();

    const loadOrder = async () => {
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
          `${API_URL}/api/orders/${id}`,
          {
            headers: {
              Authorization: `Bearer ${tokenResponse.data.token}`,
            },
            signal: controller.signal,
          }
        );

        const result = (await response.json()) as OrderResponse;

        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Could not load this order."
          );
        }

        setOrder(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading this order."
        );

        setOrder(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadOrder();

    return () => controller.abort();
  }, [isPending, isCustomer, id, reloadKey]);

  const handleCancelOrder = async () => {
    if (!id) return;

    setCancelling(true);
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
        `${API_URL}/api/orders/${id}/cancel`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${tokenResponse.data.token}`,
          },
        }
      );

      const result = (await response.json()) as OrderResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Could not cancel this order."
        );
      }

      setSuccess(result.message || "Order cancelled successfully.");

      if (result.data) {
        setOrder(result.data);
      } else {
        setReloadKey((key) => key + 1);
      }
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !isCustomer) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading order details...
        </motion.p>
      </main>
    );
  }

  const orderId = order?._id || order?.id || id;
  const status = order?.status?.toLowerCase() || "unknown";
  const statusStyle =
    STATUS_STYLES[status] || STATUS_STYLES.unknown;
  const statusLabel =
    STATUS_LABELS[status] || STATUS_LABELS.unknown;
  const isPendingOrder = status === "pending";
  const timelineSteps = order ? buildTimelineSteps(order, status) : [];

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
              Customer
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/dashboard"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Dashboard
            </Link>

            <Link
              href="/dashboard/orders"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              My orders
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
        <Link
          href="/dashboard/orders"
          className="text-sm font-semibold text-stone-400 transition-colors hover:text-orange-400"
        >
          ← Back to my orders
        </Link>

        <AnimatePresence mode="wait" initial={false}>
        {/* Loading */}
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]"
          >
            <div className="space-y-5">
              <div className="h-6 w-32 animate-pulse rounded bg-white/[0.05]" />
              <div className="h-10 w-2/3 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-64 animate-pulse rounded-2xl bg-white/[0.04]" />
            </div>

            <div className="h-72 animate-pulse rounded-2xl bg-white/[0.04]" />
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

            <h1 className="mt-4 text-2xl font-bold">
              Order could not be loaded
            </h1>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setReloadKey((key) => key + 1)}
                className="rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
              >
                Try again
              </button>

              <Link
                href="/dashboard/orders"
                className="rounded-full border border-white/15 px-6 py-3 text-sm font-bold transition-colors hover:border-orange-400 hover:text-orange-400"
              >
                My orders
              </Link>
            </div>
          </motion.div>
        ) : order ? (
          /* Order */
          <motion.div
            key={`order-${orderId}`}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0 }}
            variants={staggerContainerVariants}
          >
            <motion.section variants={fadeUpVariants} className="mt-8">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  {statusLabel}
                </span>

                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Order #{String(orderId).slice(-6).toUpperCase()}
                </p>
              </div>

              <h1 className="mt-3 text-3xl font-black sm:text-4xl">
                {order.itemName}
              </h1>

              <p className="mt-2 text-sm text-stone-400">
                {order.vendorName || "PizzaHub vendor"}
              </p>
            </motion.section>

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
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                className="mt-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
              >
                {actionError}
              </motion.div>
            )}

            <motion.div
              variants={fadeUpVariants}
              className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]"
            >
              <section className="space-y-8">
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15]">
                  <div className="flex h-52 items-center justify-center overflow-hidden bg-[#332419]">
                    {order.itemImage ? (
                      <img
                        src={order.itemImage}
                        alt={order.itemName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-7xl">🍕</span>
                    )}
                  </div>

                  <div className="p-6 sm:p-8">
                    <h2 className="text-xl font-bold">Order summary</h2>

                    <dl className="mt-5 space-y-3 border-t border-white/10 pt-5 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Item</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {order.itemName}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Vendor</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {order.vendorName || "PizzaHub vendor"}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Unit price</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {formatPrice(order.unitPrice ?? 0)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Quantity</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {order.quantity || 1}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-3">
                        <dt className="font-semibold text-stone-300">
                          Total
                        </dt>
                        <dd className="text-right text-xl font-black text-orange-400">
                          {formatPrice(order.totalPrice ?? 0)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#211a15] p-6 sm:p-8">
                  <h2 className="text-xl font-bold">Delivery details</h2>

                  <dl className="mt-5 space-y-4 border-t border-white/10 pt-5 text-sm">
                    <div>
                      <dt className="text-stone-500">
                        Delivery address
                      </dt>
                      <dd className="mt-1 leading-6 text-stone-200">
                        {order.deliveryAddress || "Not available"}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-stone-500">
                        Preferred date
                      </dt>
                      <dd className="text-right font-medium text-stone-200">
                        {formatDateOnly(order.deliveryDate)}
                      </dd>
                    </div>

                    {order.message && (
                      <div>
                        <dt className="text-stone-500">Message</dt>
                        <dd className="mt-1 leading-6 text-stone-200">
                          {order.message}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </section>

              <aside className="space-y-6">
                <div className="rounded-2xl border border-white/[0.08] bg-[#201a15] p-6">
                  <h2 className="text-lg font-bold">Order status</h2>

                  <span
                    className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle}`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {statusLabel}
                  </span>

                  <ol
                    aria-label="Order status timeline"
                    className="mt-5 border-t border-white/10 pt-4"
                  >
                    {timelineSteps.map((step, index) => (
                      <li
                        key={step.key}
                        data-state={step.state}
                        aria-current={
                          step.state === "current" ? "step" : undefined
                        }
                        className="relative flex items-start gap-3 pb-5 last:pb-0"
                      >
                        {index < timelineSteps.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-[9.5px] top-5 h-[calc(100%-1.25rem)] w-px ${TIMELINE_LINE_STYLES[step.state]}`}
                          />
                        )}

                        <span
                          aria-hidden="true"
                          className={`relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-black leading-none ${TIMELINE_NODE_STYLES[step.state]}`}
                        >
                          {step.state === "current" ? (
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                          ) : (
                            TIMELINE_NODE_GLYPHS[step.state]
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <p
                              className={`text-sm font-semibold ${TIMELINE_TITLE_STYLES[step.state]}`}
                            >
                              {step.title}
                            </p>

                            <p
                              className={`text-[11px] ${TIMELINE_META_STYLES[step.state]}`}
                            >
                              {step.time}
                            </p>
                          </div>

                          <p className="mt-0.5 text-xs leading-5 text-stone-500">
                            {step.subtitle}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {status === "rejected" && order.rejectionReason && (
                    <div className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm">
                      <p className="text-xs font-semibold uppercase tracking-wider text-red-300">
                        Rejection reason
                      </p>

                      <p className="mt-2 leading-6 text-red-200/90">
                        {order.rejectionReason}
                      </p>
                    </div>
                  )}

                  {isPendingOrder && (
                    <button
                      onClick={handleCancelOrder}
                      disabled={cancelling}
                      className="mt-6 w-full rounded-xl border border-red-400/30 px-5 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cancelling
                        ? "Cancelling order..."
                        : "Cancel order"}
                    </button>
                  )}
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#201a15] p-6">
                  <h3 className="text-lg font-bold">Need something else?</h3>

                  <p className="mt-2 text-sm leading-6 text-stone-400">
                    Browse the menu for more pizzas or return to your
                    order history.
                  </p>

                  <div className="mt-5 flex flex-col gap-3">
                    <Link
                      href="/menu"
                      className="rounded-full bg-orange-500 px-5 py-2.5 text-center text-xs font-bold text-white transition hover:bg-orange-600"
                    >
                      Browse menu →
                    </Link>

                    <Link
                      href="/dashboard/orders"
                      className="rounded-full border border-white/15 px-5 py-2.5 text-center text-xs font-bold transition hover:border-orange-400 hover:text-orange-400"
                    >
                      My orders
                    </Link>
                  </div>
                </div>
              </aside>
            </motion.div>
          </motion.div>
        ) : null}
        </AnimatePresence>
      </div>
    </main>
  );
}

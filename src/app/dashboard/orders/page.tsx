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

type CustomerOrder = {
  _id?: string;
  id?: string;
  itemName: string;
  itemImage?: string;
  vendorName?: string;
  quantity?: number;
  unitPrice?: number | string;
  totalPrice?: number | string;
  status?: string;
  deliveryDate?: string;
  createdAt?: string;
};

type OrdersResponse = {
  success: boolean;
  message?: string;
  results?: number;
  data?: CustomerOrder[];
};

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

export default function OrderHistoryPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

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
    if (isPending || !isCustomer) return;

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

        const response = await fetch(`${API_URL}/api/orders`, {
          headers: {
            Authorization: `Bearer ${tokenResponse.data.token}`,
          },
          signal: controller.signal,
        });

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
  }, [isPending, isCustomer, reloadKey]);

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
          Loading your orders...
        </motion.p>
      </main>
    );
  }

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
        <motion.section
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
          className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end"
        >
          <motion.div variants={fadeUpVariants}>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Customer orders
            </p>

            <h1 className="mt-3 text-3xl font-black sm:text-4xl">
              My orders
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-400">
              Track your pizza orders, delivery details, and current
              status.
            </p>
          </motion.div>

          <motion.div variants={fadeUpVariants}>
            <Link
              href="/menu"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              + Order another pizza
            </Link>
          </motion.div>
        </motion.section>

        <AnimatePresence mode="wait" initial={false}>
        {/* Item count */}
        {!loading && !error && orders.length > 0 ? (
          <motion.p
            key={`count-${orders.length}`}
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
        ) : null}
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

            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15]"
                >
                  <div className="h-44 animate-pulse bg-white/[0.05]" />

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
            key="empty"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center"
          >
            <span className="text-6xl">🍕</span>

            <h2 className="mt-5 text-2xl font-bold">
              You haven&apos;t ordered yet
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              Browse the menu, choose a pizza, and place your first
              order.
            </p>

            <Link
              href="/menu"
              className="mt-7 inline-flex rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              Browse the menu →
            </Link>
          </motion.div>
        ) : (
          /* Orders */
          <motion.div
            key={`orders-${orders.length}`}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0 }}
            variants={staggerContainerVariants}
            className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {orders.map((order, index) => {
              const orderId =
                order._id || order.id || `${order.itemName}-${index}`;

              const detailHref = order._id || order.id
                ? `/dashboard/orders/${order._id || order.id}`
                : "/dashboard/orders";

              const status =
                order.status?.toLowerCase() || "unknown";

              const statusStyle =
                STATUS_STYLES[status] || STATUS_STYLES.unknown;

              const statusLabel =
                STATUS_LABELS[status] || STATUS_LABELS.unknown;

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
                      {order.vendorName || "PizzaHub vendor"}
                    </p>

                    <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Quantity</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {order.quantity || 1}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Total</dt>
                        <dd className="text-right font-black text-orange-400">
                          {formatPrice(order.totalPrice ?? 0)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Delivery</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {formatDateOnly(order.deliveryDate)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Placed</dt>
                        <dd className="text-right font-medium text-stone-200">
                          {formatDateOnly(order.createdAt)}
                        </dd>
                      </div>
                    </dl>

                    <Link
                      href={detailHref}
                      className="mt-5 inline-flex justify-center rounded-full border border-white/15 px-5 py-2.5 text-xs font-bold transition hover:border-orange-400 hover:bg-orange-500"
                    >
                      View order details →
                    </Link>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </main>
  );
}

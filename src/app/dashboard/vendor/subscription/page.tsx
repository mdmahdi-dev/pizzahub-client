"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";
import {
  VendorSubscriptionApiError,
  fetchVendorSubscription,
  formatSubscriptionDate,
  formatSubscriptionLimit,
  formatSubscriptionStatus,
  type VendorSubscription,
} from "@/lib/vendor-subscription";
import { API_URL } from "@/lib/api-config";

type CheckoutResponse = {
  success: boolean;
  message?: string;
  data?: {
    sessionId?: string;
    url?: string;
  };
};

const STATUS_STYLES: Record<string, string> = {
  active: "border-green-400/30 bg-green-400/10 text-green-300",
  trialing: "border-green-400/30 bg-green-400/10 text-green-300",
  past_due: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  unpaid: "border-red-400/30 bg-red-400/10 text-red-300",
  canceled: "border-red-400/30 bg-red-400/10 text-red-300",
  cancelled: "border-red-400/30 bg-red-400/10 text-red-300",
  incomplete: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  incomplete_expired:
    "border-red-400/30 bg-red-400/10 text-red-300",
  inactive: "border-white/15 bg-white/5 text-stone-300",
  unknown: "border-white/15 bg-white/5 text-stone-300",
};

function getStatusStyle(status?: string | null) {
  const normalized = status?.trim().toLowerCase() ?? "";

  return STATUS_STYLES[
    normalized in STATUS_STYLES ? normalized : "unknown"
  ];
}

function SubscriptionPageFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
      <p role="status" className="text-stone-400">
        Loading subscription...
      </p>
    </main>
  );
}

export default function VendorSubscriptionPage() {
  return (
    <Suspense fallback={<SubscriptionPageFallback />}>
      <VendorSubscriptionContent />
    </Suspense>
  );
}

function VendorSubscriptionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending } = authClient.useSession();

  const [subscription, setSubscription] =
    useState<VendorSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutNeedsSignIn, setCheckoutNeedsSignIn] =
    useState(false);

  const isVendor = session?.user.role === "vendor";
  const checkoutParam = searchParams.get("checkout");
  const isSuccessReturn = checkoutParam === "success";
  const isCancelledReturn =
    checkoutParam === "cancelled" || checkoutParam === "canceled";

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

  // Load the effective subscription state from the backend.
  useEffect(() => {
    if (isPending || !isVendor) return;

    const controller = new AbortController();

    const loadSubscription = async () => {
      try {
        setLoading(true);
        setError("");
        setUnauthorized(false);

        const tokenResponse = await authClient.token();

        if (tokenResponse.error || !tokenResponse.data?.token) {
          throw new Error(
            tokenResponse.error?.message ||
              "Authentication token could not be retrieved."
          );
        }

        const data = await fetchVendorSubscription(
          tokenResponse.data.token,
          controller.signal
        );

        setSubscription(data);
      } catch (loadError: unknown) {
        if (
          loadError instanceof Error &&
          loadError.name === "AbortError"
        ) {
          return;
        }

        if (
          loadError instanceof VendorSubscriptionApiError &&
          (loadError.status === 401 || loadError.status === 403)
        ) {
          setUnauthorized(true);
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Something went wrong while loading your subscription."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    loadSubscription();

    return () => controller.abort();
  }, [isPending, isVendor, reloadKey]);

  const handleRefresh = () => {
    if (refreshing) return;

    setRefreshing(true);
    setReloadKey((key) => key + 1);
  };

  const handleCheckout = async () => {
    if (
      checkoutLoading ||
      !subscription ||
      subscription.isPremium ||
      !subscription.billingConfigured
    ) {
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError("");
    setCheckoutNeedsSignIn(false);

    try {
      const tokenResponse = await authClient.token();

      if (tokenResponse.error || !tokenResponse.data?.token) {
        throw new Error(
          tokenResponse.error?.message ||
            "Authentication token could not be retrieved."
        );
      }

      const response = await fetch(
        `${API_URL}/api/vendor/subscription/checkout`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenResponse.data.token}`,
          },
        }
      );

      let result: CheckoutResponse | null = null;

      try {
        result = (await response.json()) as CheckoutResponse;
      } catch {
        result = null;
      }

      if (response.status === 409) {
        setCheckoutError(
          result?.message ||
            "You already have an active Premium subscription."
        );
        setReloadKey((key) => key + 1);
        return;
      }

      if (response.status === 503) {
        setCheckoutError(
          result?.message ||
            "Subscription billing is not configured right now."
        );
        return;
      }

      if (response.status === 401) {
        setCheckoutNeedsSignIn(true);

        throw new Error(
          result?.message ||
            "Your session has expired. Please sign in again."
        );
      }

      if (response.status === 403) {
        throw new Error(
          result?.message ||
            "You are not authorized to start a subscription."
        );
      }

      if (
        !response.ok ||
        !result?.success ||
        !result.data?.url
      ) {
        throw new Error(
          result?.message ||
            "Could not start the subscription checkout."
        );
      }

      let checkoutUrl: URL;

      try {
        checkoutUrl = new URL(result.data.url);
      } catch {
        throw new Error(
          "Stripe returned an invalid checkout URL. Checkout was not started."
        );
      }

      if (checkoutUrl.protocol !== "https:") {
        throw new Error(
          "Stripe returned an insecure checkout URL. Checkout was not started."
        );
      }

      window.location.assign(checkoutUrl.toString());
    } catch (checkoutFailure: unknown) {
      setCheckoutError(
        checkoutFailure instanceof Error
          ? checkoutFailure.message
          : "Something went wrong while starting checkout."
      );
    } finally {
      setCheckoutLoading(false);
    }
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
          Loading subscription...
        </motion.p>
      </main>
    );
  }

  const planLabel = subscription?.isPremium ? "Premium" : "Free";
  const effectivePlanLabel = subscription?.plan
    ? subscription.plan.charAt(0).toUpperCase() +
      subscription.plan.slice(1)
    : planLabel;
  const statusLabel = subscription
    ? formatSubscriptionStatus(subscription.subscriptionStatus)
    : "No active subscription";
  const statusStyle = getStatusStyle(
    subscription?.subscriptionStatus
  );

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
              href="/dashboard/vendor/orders"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Orders
            </Link>

            <Link
              href="/dashboard/vendor/subscription"
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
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
            Vendor billing
          </motion.p>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-3 text-3xl font-black sm:text-4xl"
          >
            Subscription
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Review your current plan and upgrade to Premium for
            unlimited active menu items.
          </motion.p>
        </motion.section>

        {/* Stripe return notices */}
        {(isSuccessReturn || isCancelledReturn) && (
          <div
            role="status"
            className={`mt-6 rounded-xl border p-4 text-sm ${
              isSuccessReturn
                ? "border-green-400/20 bg-green-400/10 text-green-300"
                : "border-amber-400/20 bg-amber-400/10 text-amber-300"
            }`}
          >
            <p className="font-bold">
              {isSuccessReturn
                ? "Checkout completed"
                : "Checkout cancelled"}
            </p>

            <p className="mt-1 leading-6">
              {isSuccessReturn
                ? "Stripe has accepted your payment details. Premium activates only after Stripe confirms the subscription through a verified webhook. Refresh the status below in a moment."
                : "You left Stripe Checkout before finishing. Your current plan has not changed and you have not been charged."}
            </p>

            {isSuccessReturn && (
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="mt-3 rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? "Refreshing..." : "Refresh status"}
              </button>
            )}
          </div>
        )}

        {/* Initial loading */}
        {loading && !subscription && (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="mt-8 rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
          >
            <p role="status" className="text-sm text-stone-400">
              Loading your subscription...
            </p>

            <div className="mt-6 space-y-3">
              <div className="h-8 w-48 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-4 w-72 animate-pulse rounded bg-white/[0.04]" />
              <div className="h-4 w-56 animate-pulse rounded bg-white/[0.04]" />
            </div>

            <div className="mt-8 grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <div
                  key={item}
                  className="h-16 animate-pulse rounded-xl bg-white/[0.04]"
                />
              ))}
            </div>
          </motion.section>
        )}

        {/* Unauthorized */}
        {!loading && unauthorized && (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
          >
            <div className="text-4xl">🔒</div>

            <h2 className="mt-4 text-xl font-bold">
              Vendor access required
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error ||
                "You are not authorized to view this subscription."}
            </p>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? "Checking..." : "Try again"}
              </button>

              <Link
                href="/login"
                className="rounded-full border border-white/15 px-6 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
              >
                Sign in again
              </Link>
            </div>
          </div>
        )}

        {/* Initial error */}
        {!loading &&
          !unauthorized &&
          error &&
          !subscription && (
            <div
              role="alert"
              className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
            >
              <div className="text-4xl">⚠️</div>

              <h2 className="mt-4 text-xl font-bold">
                We couldn&apos;t load your subscription
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
                {error}
              </p>

              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="mt-6 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? "Trying again..." : "Try again"}
              </button>
            </div>
          )}

        {/* Subscription details */}
        {subscription && !unauthorized && (
          <>
            {/* Refresh error */}
            {error && (
              <div
                role="alert"
                className="mt-6 flex flex-col justify-between gap-4 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300 sm:flex-row sm:items-center"
              >
                <p>
                  Could not refresh your subscription status. Showing
                  the last known details.
                </p>

                <button
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="shrink-0 rounded-full border border-red-400/30 px-4 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {refreshing ? "Refreshing..." : "Try again"}
                </button>
              </div>
            )}

            {/* Current plan */}
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="mt-8 overflow-hidden rounded-2xl border border-orange-400/20 bg-orange-400/[0.07] p-6 sm:p-8"
            >
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                    Current subscription
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <h2 className="text-3xl font-black">
                      {planLabel} plan
                    </h2>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusStyle}`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-current"
                      />
                      {statusLabel}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-stone-300">
                    {formatSubscriptionLimit(subscription)}.
                  </p>

                  {subscription.isPremium &&
                    subscription.subscriptionExpiresAt && (
                      <p className="mt-1 text-xs text-stone-500">
                        {subscription.cancelAtPeriodEnd
                          ? "Access ends"
                          : "Renews"}{" "}
                        on{" "}
                        {formatSubscriptionDate(
                          subscription.subscriptionExpiresAt
                        )}
                        .
                      </p>
                    )}
                </div>

                <button
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="shrink-0 rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {refreshing ? "Refreshing..." : "Refresh status"}
                </button>
              </div>

              {subscription.cancelAtPeriodEnd && (
                <p className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-4 py-3 text-sm leading-6 text-amber-200/90">
                  Your Premium subscription is set to cancel at the
                  end of the current billing period. You keep
                  Premium access until{" "}
                  {formatSubscriptionDate(
                    subscription.subscriptionExpiresAt
                  )}
                  .
                </p>
              )}

              <dl className="mt-8 grid gap-5 border-t border-white/10 pt-6 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Effective plan
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {effectivePlanLabel}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Status
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {statusLabel}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Active item limit
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {subscription.isUnlimited
                      ? "Unlimited"
                      : (subscription.activeItemLimit ?? "Unavailable")}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Expiry / renewal
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {formatSubscriptionDate(
                      subscription.subscriptionExpiresAt
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Cancellation
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {subscription.cancelAtPeriodEnd
                      ? "Scheduled at period end"
                      : "Not scheduled"}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Last payment
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-stone-200">
                    {formatSubscriptionDate(
                      subscription.lastPaymentAt
                    )}
                  </dd>
                </div>
              </dl>

              <p className="mt-6 text-xs text-stone-500">
                Status last updated{" "}
                {formatSubscriptionDate(subscription.updatedAt)}.
              </p>
            </motion.section>

            {/* Upgrade */}
            {!subscription.isPremium && (
              <motion.section
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT }}
                className="mt-6 grid gap-6 rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8 lg:grid-cols-[1fr_340px]"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                    Premium plan
                  </p>

                  <h2 className="mt-3 text-2xl font-black">
                    Remove the active-item limit
                  </h2>

                  <p className="mt-3 max-w-xl text-sm leading-7 text-stone-400">
                    Premium keeps your existing menu, orders, and
                    account exactly as they are while removing the
                    limit on active pizzas.
                  </p>

                  <ul className="mt-5 space-y-3 text-sm text-stone-300">
                    <li className="flex gap-3">
                      <span className="text-green-400">✓</span>
                      Unlimited active menu items
                    </li>
                    <li className="flex gap-3">
                      <span className="text-green-400">✓</span>
                      Keep every approved and pending pizza
                    </li>
                    <li className="flex gap-3">
                      <span className="text-green-400">✓</span>
                      Cancel at the end of your billing period
                    </li>
                  </ul>
                </div>

                <div className="flex flex-col rounded-xl border border-orange-400/20 bg-[#15110e] p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                    Upgrade
                  </p>

                  <p className="mt-2 text-lg font-bold">
                    Premium access
                  </p>

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Billing is handled securely by Stripe. After
                    checkout, Premium activates only when Stripe
                    confirms the subscription through a webhook.
                  </p>

                  <button
                    onClick={handleCheckout}
                    disabled={
                      checkoutLoading ||
                      !subscription.billingConfigured
                    }
                    className="mt-5 w-full rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {checkoutLoading
                      ? "Redirecting to Stripe..."
                      : "Upgrade to Premium"}
                  </button>

                  {!subscription.billingConfigured && (
                    <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.07] px-3 py-2 text-xs leading-5 text-amber-200/90">
                      Subscription billing is not configured for this
                      environment yet. The upgrade button stays
                      disabled until billing is available.
                    </p>
                  )}

                  {checkoutError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-xs leading-5 text-red-300"
                    >
                      <p>{checkoutError}</p>

                      {checkoutNeedsSignIn && (
                        <Link
                          href="/login"
                          className="mt-2 inline-flex font-bold text-red-200 underline underline-offset-2 hover:text-white"
                        >
                          Sign in again
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </motion.section>
            )}

            {/* Premium active */}
            {subscription.isPremium && (
              <motion.section
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT }}
                className="mt-6 rounded-2xl border border-green-400/20 bg-green-400/[0.06] p-6 sm:p-8"
              >
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-green-300">
                  Premium active
                </p>

                <h2 className="mt-2 text-2xl font-black">
                  Your menu has no active-item limit
                </h2>

                <p className="mt-2 max-w-2xl text-sm leading-7 text-stone-400">
                  Premium is confirmed for this vendor account. There
                  is no further action needed. If you change or
                  cancel your plan with Stripe, this page will
                  reflect the new status after the next webhook
                  update.
                </p>
              </motion.section>
            )}
          </>
        )}

        {/* Fallback if the vendor has no data and no error */}
        {!loading &&
          !unauthorized &&
          !error &&
          !subscription && (
            <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center">
              <span className="text-6xl">💳</span>

              <h2 className="mt-5 text-2xl font-bold">
                Subscription status unavailable
              </h2>

              <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
                We could not find subscription information for this
                account. Try refreshing the status.
              </p>

              <button
                onClick={handleRefresh}
                className="mt-7 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Refresh status
              </button>
            </div>
          )}
      </div>
    </main>
  );
}

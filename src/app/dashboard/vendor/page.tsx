
"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";
import {
  fetchVendorSubscription,
  formatSubscriptionDate,
  formatSubscriptionLimit,
  formatSubscriptionStatus,
  type VendorSubscription,
} from "@/lib/vendor-subscription";
import { API_URL } from "@/lib/api-config";

type ApiResponse = {
  success: boolean;
  message: string;
  data?: {
    id: string;
  };
};

export default function VendorDashboardPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const formRef = useRef<HTMLFormElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const isVendor = session?.user.role === "vendor";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Classic");
  const [location, setLocation] = useState("");
  const [price, setPrice] = useState("");
  const [image, setImage] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [subscription, setSubscription] =
    useState<VendorSubscription | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] =
    useState(true);
  const [subscriptionError, setSubscriptionError] = useState("");
  const [subscriptionReloadKey, setSubscriptionReloadKey] =
    useState(0);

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

  // Load the vendor's effective plan from the backend.
  useEffect(() => {
    if (isPending || !isVendor) return;

    const controller = new AbortController();

    const loadSubscription = async () => {
      try {
        setSubscriptionLoading(true);
        setSubscriptionError("");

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

        setSubscriptionError(
          loadError instanceof Error
            ? loadError.message
            : "Something went wrong while loading your plan."
        );
      } finally {
        if (!controller.signal.aborted) {
          setSubscriptionLoading(false);
        }
      }
    };

    loadSubscription();

    return () => controller.abort();
  }, [isPending, isVendor, subscriptionReloadKey]);

  const handleCreateMenuItem = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (!image) {
        throw new Error("Please select a pizza image.");
      }

      const tokenResponse = await authClient.token();

      if (tokenResponse.error || !tokenResponse.data?.token) {
        throw new Error("Authentication token could not be retrieved.");
      }

      const formData = new FormData();

      formData.append("name", name);
      formData.append("description", description);
      formData.append("category", category);
      formData.append("location", location);
      formData.append("price", price);
      formData.append("image", image);

      const response = await fetch(`${API_URL}/api/vendor/menu`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenResponse.data.token}`,
        },
        body: formData,
      });

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not create menu item.");
      }

      setSuccess(result.message);

      setName("");
      setDescription("");
      setCategory("Classic");
      setLocation("");
      setPrice("");
      setImage(null);

      formRef.current?.reset();
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !session || !isVendor) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading vendor dashboard...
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
              Vendor
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/dashboard/vendor"
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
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

      <motion.div
        className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16"
        initial="hidden"
        animate="visible"
        variants={staggerContainerVariants}
      >
        {/* Welcome */}
        <motion.section variants={fadeUpVariants}>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
            Vendor workspace
          </p>

          <h1 className="mt-3 text-3xl font-black sm:text-4xl">
            Welcome, {session.user.name}!
          </h1>

          <p className="mt-3 text-sm text-stone-400">
            {session.user.email}
          </p>

          <p className="mt-1 text-sm text-stone-500">
            {session.user.businessName || "Your PizzaHub business"}
          </p>
        </motion.section>

        {/* Plan information */}
        <motion.section
          variants={fadeUpVariants}
          className="mt-9 flex flex-col justify-between gap-5 rounded-2xl border border-orange-400/20 bg-orange-400/[0.07] p-6 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
              Current subscription
            </p>

            {subscriptionLoading && !subscription ? (
              <div role="status" className="mt-3">
                <p className="text-sm text-stone-400">
                  Loading your plan...
                </p>

                <div className="mt-3 space-y-2">
                  <div className="h-5 w-28 animate-pulse rounded bg-white/10" />
                  <div className="h-3 w-52 animate-pulse rounded bg-white/[0.06]" />
                </div>
              </div>
            ) : subscription ? (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <h2 className="text-xl font-bold">
                    {subscription.isPremium
                      ? "Premium Plan"
                      : "Free Plan"}
                  </h2>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      subscription.isPremium
                        ? "border-green-400/30 bg-green-400/10 text-green-300"
                        : "border-white/15 bg-white/5 text-stone-300"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {formatSubscriptionStatus(
                      subscription.subscriptionStatus
                    )}
                  </span>
                </div>

                <p className="mt-2 text-sm text-stone-400">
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

                {!subscription.isPremium && (
                  <Link
                    href="/dashboard/vendor/subscription"
                    className="mt-4 inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600"
                  >
                    Upgrade to Premium →
                  </Link>
                )}
              </>
            ) : subscriptionError ? (
              <>
                <h2 className="mt-2 text-xl font-bold">
                  Plan status unavailable
                </h2>

                <p className="mt-2 text-sm leading-6 text-red-300">
                  {subscriptionError}
                </p>

                <button
                  onClick={() =>
                    setSubscriptionReloadKey((key) => key + 1)
                  }
                  className="mt-4 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
                >
                  Try again
                </button>
              </>
            ) : (
              <p className="mt-2 text-sm text-stone-400">
                Subscription status is unavailable.
              </p>
            )}
          </div>

          <div className="shrink-0 rounded-xl border border-orange-400/20 px-5 py-3 text-center">
            <p className="text-xs text-stone-400">Account role</p>
            <p className="mt-1 font-bold capitalize text-orange-400">
              {session.user.role}
            </p>
          </div>
        </motion.section>

        {/* Create menu item */}
        <motion.section
          variants={fadeUpVariants}
          className="mt-12 grid gap-8 lg:grid-cols-[1fr_340px]"
        >
          <div className="rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                Grow your menu
              </p>

              <h2 className="mt-3 text-2xl font-black">
                Add a new pizza
              </h2>

              <p className="mt-2 text-sm leading-6 text-stone-400">
                Add your pizza details and upload an attractive image.
                Your product will be reviewed by an administrator before
                appearing on the public menu.
              </p>
            </div>

            <form
              ref={formRef}
              onSubmit={handleCreateMenuItem}
              className="space-y-6"
            >
              {/* Pizza name */}
              <div>
                <label htmlFor="name" className="mb-2 block text-sm font-semibold">
                  Pizza name *
                </label>

                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={100}
                  placeholder="e.g. Classic Margherita"
                  className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="description"
                  className="mb-2 block text-sm font-semibold"
                >
                  Description *
                </label>

                <textarea
                  id="description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  required
                  maxLength={1000}
                  rows={4}
                  placeholder="Describe the ingredients, flavor and specialty..."
                  className="w-full resize-y rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500"
                />

                <p className="mt-2 text-right text-xs text-stone-500">
                  {description.length}/1000 characters
                </p>
              </div>

              {/* Category and price */}
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="category"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Category *
                  </label>

                  <select
                    id="category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none focus:border-orange-500"
                  >
                    <option value="Classic">Classic</option>
                    <option value="Cheese">Cheese</option>
                    <option value="BBQ">BBQ</option>
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Chicken">Chicken</option>
                    <option value="Seafood">Seafood</option>
                    <option value="Spicy">Spicy</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="price"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Price (BDT) *
                  </label>

                  <input
                    id="price"
                    type="number"
                    min="1"
                    step="0.01"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    required
                    placeholder="e.g. 450"
                    className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label
                  htmlFor="location"
                  className="mb-2 block text-sm font-semibold"
                >
                  Restaurant location *
                </label>

                <input
                  id="location"
                  type="text"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  required
                  maxLength={100}
                  placeholder="e.g. Sylhet"
                  className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none focus:border-orange-500"
                />
              </div>

              {/* Image */}
              <div>
                <label
                  htmlFor="image"
                  className="mb-2 block text-sm font-semibold"
                >
                  Pizza image *
                </label>

                <div className="rounded-xl border border-dashed border-white/20 bg-[#15110e] p-5">
                  <input
                    ref={imageInputRef}
                    id="image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(event) =>
                      setImage(event.target.files?.[0] || null)
                    }
                    className="block w-full cursor-pointer text-sm text-stone-400 file:mr-4 file:rounded-lg file:border-0 file:bg-orange-500 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-orange-600"
                  />

                  <p className="mt-3 text-xs text-stone-500">
                    JPG, PNG or WebP. Maximum file size: 5 MB.
                  </p>

                  {image && (
                    <p className="mt-3 text-sm text-green-400">
                      Selected: {image.name}
                    </p>
                  )}
                </div>
              </div>

              {/* Feedback */}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
                >
                  {error}
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="rounded-xl border border-green-400/20 bg-green-400/10 p-4 text-sm text-green-300"
                >
                  <p className="font-bold">Pizza submitted successfully!</p>
                  <p className="mt-1">{success}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-orange-500 px-6 py-4 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Uploading and saving..." : "Submit pizza for approval →"}
              </button>
            </form>
          </div>

          {/* Side information */}
          <motion.aside
            className="space-y-6"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            variants={staggerContainerVariants}
          >
            <motion.div
              variants={fadeUpVariants}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-2xl border border-white/10 bg-[#1e1915] p-6"
            >
              <div className="text-3xl">📸</div>
              <h3 className="mt-4 text-lg font-bold">Quality images matter</h3>
              <p className="mt-2 text-sm leading-7 text-stone-400">
                Upload clear, attractive photos that show your pizza
                and help customers discover your menu.
              </p>
            </motion.div>

            <motion.div
              variants={fadeUpVariants}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-2xl border border-white/10 bg-[#1e1915] p-6"
            >
              <div className="text-3xl">🛡️</div>
              <h3 className="mt-4 text-lg font-bold">Admin review</h3>
              <p className="mt-2 text-sm leading-7 text-stone-400">
                New menu items are submitted with pending status.
                They become visible to customers after approval.
              </p>
            </motion.div>

            <motion.div
              variants={fadeUpVariants}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-2xl border border-white/10 bg-[#1e1915] p-6"
            >
              <div className="text-3xl">⭐</div>
              <h3 className="mt-4 text-lg font-bold">
                {subscription?.isPremium
                  ? "Premium plan active"
                  : "Plan limits"}
              </h3>
              <p className="mt-2 text-sm leading-7 text-stone-400">
                {subscription
                  ? `${formatSubscriptionLimit(subscription)}.`
                  : subscriptionLoading
                    ? "Checking your subscription plan..."
                    : "Open Subscription to review your plan and limits."}
              </p>

              <Link
                href="/dashboard/vendor/subscription"
                className="mt-3 inline-flex text-sm font-bold text-orange-400 transition-colors hover:text-orange-300"
              >
                View subscription →
              </Link>
            </motion.div>
          </motion.aside>
        </motion.section>
      </motion.div>
    </main>
  );
}

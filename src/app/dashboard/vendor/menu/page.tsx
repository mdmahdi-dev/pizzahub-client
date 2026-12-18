"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { formatPrice } from "@/lib/format";
import {
  fetchVendorSubscription,
  formatSubscriptionDate,
  type VendorSubscription,
} from "@/lib/vendor-subscription";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const CATEGORIES = [
  "Classic",
  "Cheese",
  "BBQ",
  "Vegetarian",
  "Chicken",
  "Seafood",
  "Spicy",
];

type VendorMenuItem = {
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
};

type MenuResponse = {
  success: boolean;
  message?: string;
  results?: number;
  data?: VendorMenuItem[];
};

type ActionResponse = {
  success: boolean;
  message?: string;
  data?: VendorMenuItem;
};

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

export default function VendorMenuPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [items, setItems] = useState<VendorMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [subscription, setSubscription] =
    useState<VendorSubscription | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] =
    useState(true);
  const [subscriptionError, setSubscriptionError] = useState("");
  const [subscriptionReloadKey, setSubscriptionReloadKey] =
    useState(0);

  // Edit dialog state.
  const [editingItem, setEditingItem] =
    useState<VendorMenuItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const editImageInputRef = useRef<HTMLInputElement>(null);

  // Delete dialog state.
  const [deletingItem, setDeletingItem] =
    useState<VendorMenuItem | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Activation state.
  const [statusUpdatingId, setStatusUpdatingId] =
    useState<string | null>(null);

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

  // Load the authenticated vendor's own menu items.
  useEffect(() => {
    if (isPending || !isVendor) return;

    const controller = new AbortController();

    const loadMenu = async () => {
      try {
        setLoading(true);
        setError("");

        const token = await getAuthToken();

        const response = await fetch(`${API_URL}/api/vendor/menu`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        const result = (await response.json()) as MenuResponse;

        if (
          !response.ok ||
          !result.success ||
          !Array.isArray(result.data)
        ) {
          throw new Error(
            result.message || "Could not load your menu items."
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
            : "Something went wrong while loading your menu."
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
  }, [isPending, isVendor, reloadKey]);

  // Load the vendor's effective plan from the backend.
  useEffect(() => {
    if (isPending || !isVendor) return;

    const controller = new AbortController();

    const loadSubscription = async () => {
      try {
        setSubscriptionLoading(true);
        setSubscriptionError("");

        const token = await getAuthToken();

        const data = await fetchVendorSubscription(
          token,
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

  const isPremium = subscription?.isPremium === true;
  const activeItemLimit = subscription?.activeItemLimit ?? null;

  const activeCount = items.filter(
    (item) => item.isActive === true
  ).length;

  const freePlanLimitReached =
    subscription !== null &&
    !isPremium &&
    activeItemLimit !== null &&
    activeCount >= activeItemLimit;

  const isBusy =
    savingEdit || deleting || statusUpdatingId !== null;

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  const handleOpenEdit = (item: VendorMenuItem) => {
    if (!item._id && !item.id) {
      setActionError("This pizza is missing its database ID.");
      return;
    }

    setEditingItem(item);
    setEditName(item.name || "");
    setEditDescription(item.description || "");
    setEditCategory(item.category || "Classic");
    setEditLocation(item.location || "");
    setEditPrice(String(item.price ?? ""));
    setEditImage(null);
    setEditError("");
    setSuccess("");
    setActionError("");

    if (editImageInputRef.current) {
      editImageInputRef.current.value = "";
    }
  };

  const handleCloseEdit = () => {
    if (savingEdit) return;

    setEditingItem(null);
    setEditImage(null);
    setEditError("");
  };

  const handleEditSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingItem) return;

    const itemId = editingItem._id || editingItem.id;

    if (!itemId) {
      setEditError("This pizza is missing its database ID.");
      return;
    }

    const name = editName.trim();
    const description = editDescription.trim();
    const category = editCategory.trim();
    const location = editLocation.trim();
    const price = Number(editPrice);

    if (!name || !description || !category || !location) {
      setEditError("Please fill in every required field.");
      return;
    }

    if (name.length > 100) {
      setEditError("Pizza name cannot exceed 100 characters.");
      return;
    }

    if (description.length > 1000) {
      setEditError("Description cannot exceed 1000 characters.");
      return;
    }

    if (category.length > 50) {
      setEditError("Category cannot exceed 50 characters.");
      return;
    }

    if (location.length > 100) {
      setEditError("Location cannot exceed 100 characters.");
      return;
    }

    if (!Number.isFinite(price) || price <= 0) {
      setEditError("Please provide a valid price greater than zero.");
      return;
    }

    if (editImage) {
      if (!ALLOWED_IMAGE_TYPES.includes(editImage.type)) {
        setEditError("Only JPG, PNG or WebP images are allowed.");
        return;
      }

      if (editImage.size > MAX_IMAGE_SIZE) {
        setEditError("Image size must not exceed 5 MB.");
        return;
      }
    }

    setSavingEdit(true);
    setEditError("");

    try {
      const token = await getAuthToken();

      // Only editable fields are sent. Vendor, approval status and
      // subscription data are controlled by the backend.
      const formData = new FormData();

      formData.append("name", name);
      formData.append("description", description);
      formData.append("category", category);
      formData.append("location", location);
      formData.append("price", String(price));

      if (editImage) {
        formData.append("image", editImage);
      }

      const response = await fetch(
        `${API_URL}/api/vendor/menu/${itemId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const result = (await response.json()) as ActionResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Could not update this menu item."
        );
      }

      setSuccess(result.message || "Menu item updated successfully.");
      setEditingItem(null);
      setEditImage(null);
      setActionError("");
      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setEditError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenDelete = (item: VendorMenuItem) => {
    if (!item._id && !item.id) {
      setActionError("This pizza is missing its database ID.");
      return;
    }

    setDeletingItem(item);
    setDeleteError("");
    setSuccess("");
    setActionError("");
  };

  const handleCloseDelete = () => {
    if (deleting) return;

    setDeletingItem(null);
    setDeleteError("");
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;

    const itemId = deletingItem._id || deletingItem.id;

    if (!itemId) {
      setDeleteError("This pizza is missing its database ID.");
      return;
    }

    setDeleting(true);
    setDeleteError("");

    try {
      const token = await getAuthToken();

      const response = await fetch(
        `${API_URL}/api/vendor/menu/${itemId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = (await response.json()) as ActionResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Could not delete this menu item."
        );
      }

      setSuccess(result.message || "Menu item deleted successfully.");
      setDeletingItem(null);
      setActionError("");
      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleActive = async (item: VendorMenuItem) => {
    const itemId = item._id || item.id;

    if (!itemId) {
      setActionError("This pizza is missing its database ID.");
      return;
    }

    const nextIsActive = item.isActive !== true;

    setStatusUpdatingId(itemId);
    setActionError("");
    setSuccess("");

    try {
      const token = await getAuthToken();

      // Only the visibility flag is sent.
      const response = await fetch(
        `${API_URL}/api/vendor/menu/${itemId}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ isActive: nextIsActive }),
        }
      );

      const result = (await response.json()) as ActionResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            "Could not update this menu item's availability."
        );
      }

      setSuccess(
        result.message ||
          `Menu item ${nextIsActive ? "activated" : "deactivated"} successfully.`
      );

      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setStatusUpdatingId(null);
    }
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
          Loading your menu...
        </motion.p>
      </main>
    );
  }

  const editImageSrc = editImage
    ? null
    : editingItem?.imageUrl ||
      editingItem?.image ||
      editingItem?.photoUrl;

  const categoryOptions =
    editCategory && !CATEGORIES.includes(editCategory)
      ? [editCategory, ...CATEGORIES]
      : CATEGORIES;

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

      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
        {/* Page heading */}
        <motion.section
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
          className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end"
        >
          <motion.div variants={fadeUpVariants}>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Vendor menu
            </p>

            <h1 className="mt-3 text-3xl font-black sm:text-4xl">
              My menu
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-400">
              Every pizza you have submitted, with its current review
              and availability status.
            </p>

            <p className="mt-2 max-w-2xl text-xs leading-5 text-stone-500">
              New items stay pending until an administrator approves
              them. Editing the details or image of an approved or
              rejected pizza sends it back to Pending admin approval.
            </p>
          </motion.div>

          <motion.div variants={fadeUpVariants}>
            <Link
              href="/dashboard/vendor"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              + Add new pizza
            </Link>
          </motion.div>
        </motion.section>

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

        {/* Subscription plan */}
        {!loading && !error && subscriptionLoading && !subscription && (
          <section className="mt-8 rounded-2xl border border-white/10 bg-[#1e1915] p-5">
            <p role="status" className="text-sm text-stone-400">
              Checking your subscription plan...
            </p>
          </section>
        )}

        {!loading &&
          !error &&
          !subscriptionLoading &&
          subscriptionError &&
          !subscription && (
            <section
              role="alert"
              className="mt-8 flex flex-col justify-between gap-4 rounded-2xl border border-red-400/20 bg-red-400/[0.08] p-5 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-300">
                  Plan status unavailable
                </p>

                <p className="mt-1 text-sm leading-6 text-red-200/90">
                  {subscriptionError}
                </p>
              </div>

              <button
                onClick={() =>
                  setSubscriptionReloadKey((key) => key + 1)
                }
                className="shrink-0 rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600"
              >
                Try again
              </button>
            </section>
          )}

        {!loading &&
          !error &&
          subscription &&
          !subscription.isPremium && (
            <section
              className={`mt-8 flex flex-col justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center ${
                freePlanLimitReached
                  ? "border-amber-400/30 bg-amber-400/[0.07]"
                  : "border-white/10 bg-[#1e1915]"
              }`}
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                  Free plan
                </p>

                <p className="mt-1 text-lg font-bold">
                  {activeCount} of {activeItemLimit ?? "—"} active
                  pizzas
                </p>

                <p className="mt-1 text-sm leading-6 text-stone-400">
                  {freePlanLimitReached
                    ? "All active slots are in use. Deactivate a pizza before activating another, or upgrade to Premium."
                    : activeItemLimit !== null
                      ? `You can keep up to ${activeItemLimit} pizzas active at once. Inactive pizzas stay saved but are hidden from the public menu.`
                      : "Your plan limit could not be determined. The server still enforces the limit when you activate a pizza."}
                </p>

                <Link
                  href="/dashboard/vendor/subscription"
                  className="mt-3 inline-flex text-sm font-bold text-orange-400 transition hover:text-orange-300"
                >
                  Upgrade to Premium →
                </Link>
              </div>

              {activeItemLimit !== null && (
                <div
                  className="flex shrink-0 items-center gap-1.5"
                  aria-hidden="true"
                >
                  {Array.from({ length: activeItemLimit }).map(
                    (_, index) => (
                      <span
                        key={index}
                        className={`h-2.5 w-8 rounded-full ${
                          index < activeCount
                            ? "bg-orange-500"
                            : "bg-white/10"
                        }`}
                      />
                    )
                  )}
                </div>
              )}
            </section>
          )}

        {!loading && !error && subscription?.isPremium && (
          <section className="mt-8 flex flex-col justify-between gap-4 rounded-2xl border border-orange-400/20 bg-orange-400/[0.07] p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                Premium plan
              </p>

              <p className="mt-1 text-lg font-bold">
                Unlimited active pizzas
              </p>

              <p className="mt-1 text-sm leading-6 text-stone-400">
                Your Premium subscription is active. You can keep as
                many pizzas active as you need.
              </p>

              {subscription.subscriptionExpiresAt && (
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

            <Link
              href="/dashboard/vendor/subscription"
              className="shrink-0 rounded-full border border-white/15 px-5 py-2.5 text-center text-sm font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
            >
              Manage subscription
            </Link>
          </section>
        )}

        {/* Item count */}
        {!loading && !error && items.length > 0 && (
          <p role="status" className="mt-8 text-sm text-stone-400">
            {items.length} {items.length === 1 ? "pizza" : "pizzas"} in
            your menu
          </p>
        )}

        <AnimatePresence mode="wait" initial={false}>
        {/* Loading */}
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-8"
          >
            <p role="status" className="text-sm text-stone-400">
              Loading your menu...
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
              We couldn&apos;t load your menu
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
        ) : items.length === 0 ? (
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
              Your menu is empty
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              You haven&apos;t submitted any pizzas yet. Add your first
              pizza and it will appear here while it waits for admin
              approval.
            </p>

            <Link
              href="/dashboard/vendor"
              className="mt-7 inline-flex rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              Add your first pizza →
            </Link>
          </motion.div>
        ) : (
          /* Menu items */
          <motion.div
            key={`items-${items.length}`}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0 }}
            variants={staggerContainerVariants}
            className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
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

              const isActive = item.isActive === true;

              const isActivating =
                statusUpdatingId === itemId;

              const activationBlocked =
                !isActive && freePlanLimitReached;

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

                      <div className="shrink-0 text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                          Visibility
                        </p>

                        <span
                          className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            isActive
                              ? "border-green-400/20 bg-green-400/10 text-green-300"
                              : "border-white/10 bg-white/5 text-stone-400"
                          }`}
                        >
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                    </div>

                    {item.description && (
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-stone-400">
                        {item.description}
                      </p>
                    )}

                    <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm">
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

                    {(status === "approved" ||
                      status === "rejected") && (
                      <p className="mt-4 rounded-lg border border-amber-400/15 bg-amber-400/[0.06] px-3 py-2 text-xs leading-5 text-amber-200/80">
                        Changing this pizza&apos;s details or image
                        will send it back to Pending admin approval.
                      </p>
                    )}

                    <div className="mt-auto pt-5">
                      <div className="flex gap-3 border-t border-white/10 pt-4">
                        <button
                          onClick={() => handleOpenEdit(item)}
                          disabled={isBusy}
                          className="flex-1 rounded-full border border-white/15 px-4 py-2.5 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleOpenDelete(item)}
                          disabled={isBusy}
                          className="flex-1 rounded-full border border-red-400/30 px-4 py-2.5 text-sm font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>

                      <button
                        onClick={() => handleToggleActive(item)}
                        disabled={isBusy || activationBlocked}
                        title={
                          activationBlocked &&
                          activeItemLimit !== null
                            ? `Your plan allows only ${activeItemLimit} active pizzas.`
                            : undefined
                        }
                        className={`mt-3 w-full rounded-full px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                          isActive
                            ? "border border-white/15 text-stone-200 hover:border-orange-400 hover:text-orange-400"
                            : "bg-orange-500 text-white hover:bg-orange-600"
                        }`}
                      >
                        {isActivating
                          ? isActive
                            ? "Deactivating..."
                            : "Activating..."
                          : isActive
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* Edit dialog */}
      <AnimatePresence>
      {editingItem && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="presentation"
          onClick={handleCloseEdit}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-pizza-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Edit pizza
            </p>

            <h2
              id="edit-pizza-title"
              className="mt-3 text-2xl font-black"
            >
              {editingItem.name}
            </h2>

            {(editingItem.status === "approved" ||
              editingItem.status === "rejected") && (
              <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-sm leading-6 text-amber-200/90">
                <p className="font-bold text-amber-300">
                  Admin approval required
                </p>
                <p className="mt-1">
                  Changing this pizza&apos;s details or replacing its
                  image will send it back to Pending admin approval. It
                  will be hidden from the public menu until it is
                  approved again.
                </p>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="edit-name"
                  className="mb-2 block text-sm font-semibold"
                >
                  Pizza name *
                </label>

                <input
                  id="edit-name"
                  type="text"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  required
                  maxLength={100}
                  disabled={savingEdit}
                  className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-description"
                  className="mb-2 block text-sm font-semibold"
                >
                  Description *
                </label>

                <textarea
                  id="edit-description"
                  value={editDescription}
                  onChange={(event) =>
                    setEditDescription(event.target.value)
                  }
                  required
                  maxLength={1000}
                  rows={4}
                  disabled={savingEdit}
                  className="w-full resize-y rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500 disabled:opacity-60"
                />

                <p className="mt-2 text-right text-xs text-stone-500">
                  {editDescription.length}/1000 characters
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-category"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Category *
                  </label>

                  <select
                    id="edit-category"
                    value={editCategory}
                    onChange={(event) =>
                      setEditCategory(event.target.value)
                    }
                    required
                    disabled={savingEdit}
                    className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none focus:border-orange-500 disabled:opacity-60"
                  >
                    {categoryOptions.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-price"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Price (BDT) *
                  </label>

                  <input
                    id="edit-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={editPrice}
                    onChange={(event) =>
                      setEditPrice(event.target.value)
                    }
                    required
                    disabled={savingEdit}
                    className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none focus:border-orange-500 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-location"
                  className="mb-2 block text-sm font-semibold"
                >
                  Restaurant location *
                </label>

                <input
                  id="edit-location"
                  type="text"
                  value={editLocation}
                  onChange={(event) =>
                    setEditLocation(event.target.value)
                  }
                  required
                  maxLength={100}
                  disabled={savingEdit}
                  className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-image"
                  className="mb-2 block text-sm font-semibold"
                >
                  Pizza image (optional replacement)
                </label>

                <div className="rounded-xl border border-dashed border-white/20 bg-[#15110e] p-5">
                  {editImageSrc && (
                    <div className="mb-4 flex items-center gap-4">
                      <img
                        src={editImageSrc}
                        alt={editingItem.name}
                        className="h-16 w-16 rounded-lg object-cover"
                      />

                      <p className="text-xs leading-5 text-stone-500">
                        Current image. Choose a new file to replace it.
                      </p>
                    </div>
                  )}

                  <input
                    ref={editImageInputRef}
                    id="edit-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={savingEdit}
                    onChange={(event) =>
                      setEditImage(event.target.files?.[0] || null)
                    }
                    className="block w-full cursor-pointer text-sm text-stone-400 file:mr-4 file:rounded-lg file:border-0 file:bg-orange-500 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-orange-600 disabled:opacity-60"
                  />

                  <p className="mt-3 text-xs text-stone-500">
                    JPG, PNG or WebP. Maximum file size: 5 MB. Leave
                    empty to keep the current image.
                  </p>

                  {editImage && (
                    <p className="mt-3 text-sm text-green-400">
                      Selected: {editImage.name}
                    </p>
                  )}
                </div>
              </div>

              {editError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
                >
                  {editError}
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={handleCloseEdit}
                  disabled={savingEdit}
                  className="flex-1 rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingEdit ? "Saving changes..." : "Save changes"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Delete confirmation dialog */}
      <AnimatePresence>
      {deletingItem && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="presentation"
          onClick={handleCloseDelete}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-pizza-title"
            className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Delete pizza
            </p>

            <h2
              id="delete-pizza-title"
              className="mt-3 text-2xl font-black"
            >
              Delete {deletingItem.name}?
            </h2>

            <p className="mt-2 text-sm leading-6 text-stone-400">
              This permanently removes the pizza from your menu and
              from the public menu. This action cannot be undone.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleCloseDelete}
                disabled={deleting}
                className="flex-1 rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Keep pizza
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="flex-1 rounded-full bg-red-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete pizza"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </main>
  );
}

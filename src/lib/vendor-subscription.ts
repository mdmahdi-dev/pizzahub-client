const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export type VendorSubscription = {
  plan: string;
  isPremium: boolean;
  isUnlimited: boolean;
  activeItemLimit: number | null;
  subscriptionPlan: string;
  subscriptionStatus: string | null;
  subscriptionExpiresAt: string | null;
  cancelAtPeriodEnd: boolean;
  lastPaymentAt: string | null;
  updatedAt: string | null;
  billingConfigured: boolean;
};

type SubscriptionResponse = {
  success: boolean;
  message?: string;
  data?: VendorSubscription;
};

export class VendorSubscriptionApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "VendorSubscriptionApiError";
    this.status = status;
  }
}

export async function fetchVendorSubscription(
  token: string,
  signal?: AbortSignal
): Promise<VendorSubscription> {
  const response = await fetch(`${API_URL}/api/vendor/subscription`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  let result: SubscriptionResponse | null = null;

  try {
    result = (await response.json()) as SubscriptionResponse;
  } catch {
    result = null;
  }

  if (!response.ok || !result?.success || !result.data) {
    throw new VendorSubscriptionApiError(
      result?.message || "Could not load your subscription status.",
      response.status
    );
  }

  return result.data;
}

export function formatSubscriptionStatus(status?: string | null) {
  const normalized = status?.trim().toLowerCase();

  if (!normalized) {
    return "No active subscription";
  }

  const labels: Record<string, string> = {
    active: "Active",
    trialing: "Trialing",
    past_due: "Past due",
    unpaid: "Unpaid",
    canceled: "Cancelled",
    cancelled: "Cancelled",
    inactive: "Inactive",
    incomplete: "Incomplete",
    incomplete_expired: "Incomplete expired",
  };

  return (
    labels[normalized] ||
    normalized
      .replace(/_/g, " ")
      .replace(/\b\w/g, (character) => character.toUpperCase())
  );
}

export function formatSubscriptionDate(value?: string | null) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatSubscriptionLimit(
  subscription: Pick<
    VendorSubscription,
    "isUnlimited" | "activeItemLimit"
  >
) {
  if (subscription.isUnlimited) {
    return "Unlimited active menu items";
  }

  if (subscription.activeItemLimit !== null) {
    return `Up to ${subscription.activeItemLimit} active menu items`;
  }

  return "Active menu item limit unavailable";
}

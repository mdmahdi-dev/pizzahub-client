import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OrderDetailsPage from "@/app/dashboard/orders/[id]/page";
import { API_URL } from "@/lib/api-config";
import { formatPrice } from "@/lib/format";

const authMocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  token: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: authMocks.useSession,
    token: authMocks.token,
    signOut: authMocks.signOut,
  },
}));

const navigation = vi.hoisted(() => ({
  params: { id: "order-abc123" } as { id?: string },
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => navigation.params,
  useRouter: () => ({
    replace: navigation.replace,
    refresh: navigation.refresh,
  }),
}));

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

const CUSTOMER: SessionUser = {
  id: "customer-1",
  name: "Ayesha Rahman",
  email: "ayesha@example.com",
  role: "customer",
};

const ORDER_ID = "order-abc123";
const ORDER_URL = `${API_URL}/api/orders/${ORDER_ID}`;
const CANCEL_URL = `${API_URL}/api/orders/${ORDER_ID}/cancel`;

const PENDING_ORDER = {
  _id: ORDER_ID,
  customerName: "Ayesha Rahman",
  customerEmail: "ayesha@example.com",
  vendorName: "Pizza Palace",
  itemName: "Margherita",
  itemImage: "https://images.example/margherita.jpg",
  quantity: 2,
  unitPrice: 850,
  totalPrice: 1700,
  deliveryAddress: "House 12, Road 5, Sylhet",
  deliveryDate: "2026-06-20",
  message: "Extra cheese please",
  status: "pending",
  createdAt: "2026-06-10T10:00:00.000Z",
};

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

function apiFetch(
  handler: (
    url: string,
    init?: RequestInit
  ) => Response | Promise<Response>
) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handler(String(input), init))
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDateOnly(year: number, monthIndex: number, day: number) {
  return new Date(year, monthIndex, day).toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusPanel(): HTMLElement {
  const panel = screen
    .getByRole("heading", { level: 2, name: "Order status" })
    .closest("aside");
  expect(panel).not.toBeNull();
  return panel as HTMLElement;
}

function getTimeline(): HTMLElement {
  return screen.getByRole("list", { name: "Order status timeline" });
}

beforeEach(() => {
  navigation.params = { id: ORDER_ID };
  setSession(null);
  authMocks.token.mockResolvedValue({
    data: { token: "customer-jwt" },
    error: null,
  });
  authMocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OrderDetailsPage", () => {
  it("shows a guard loading state while the session is pending without fetching order details", () => {
    setSession(null, true);
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading order details..."
    );
    expect(
      screen.queryByRole("heading", { level: 1, name: "Margherita" })
    ).not.toBeInTheDocument();
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("redirects guests to the login page without loading order details", async () => {
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/login")
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading order details..."
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["vendor", "admin"] as const)(
    "redirects %s accounts to the dashboard without loading order details",
    async (role) => {
      setSession({
        id: `${role}-1`,
        name: role === "vendor" ? "Vendor User" : "Admin User",
        email: `${role}@example.com`,
        role,
      });
      const fetchMock = apiFetch((url) => {
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<OrderDetailsPage />);

      await waitFor(() =>
        expect(navigation.replace).toHaveBeenCalledWith("/dashboard")
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Loading order details..."
      );
      expect(authMocks.token).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("loads and renders pending order details with summary, delivery, status, and cancellation controls", async () => {
    setSession(CUSTOMER);
    const pendingOrder = deferred<Response>();
    const fetchMock = apiFetch((url) => {
      if (url === ORDER_URL) return pendingOrder.promise;
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    expect(
      screen.getByRole("link", { name: "← Back to my orders" })
    ).toHaveAttribute("href", "/dashboard/orders");
    expect(
      screen.queryByRole("heading", { level: 1, name: "Margherita" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Order summary")).not.toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(ORDER_URL, {
      headers: { Authorization: "Bearer customer-jwt" },
      signal: expect.any(AbortSignal),
    });
    expect(authMocks.token).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingOrder.resolve(
        jsonResponse({ success: true, data: PENDING_ORDER })
      );
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    expect(screen.getByText("Order #ABC123")).toBeInTheDocument();
    expect(screen.getAllByText("Pizza Palace").length).toBeGreaterThanOrEqual(
      2
    );
    expect(
      screen.getByRole("img", { name: "Margherita" })
    ).toHaveAttribute("src", "https://images.example/margherita.jpg");

    expect(
      screen.getByRole("heading", { level: 2, name: "Order summary" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Delivery details" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Order status" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Need something else?" })
    ).toBeInTheDocument();

    expect(screen.getByText(formatPrice(850))).toBeInTheDocument();
    expect(screen.getByText(formatPrice(1700))).toBeInTheDocument();
    expect(screen.getByText("House 12, Road 5, Sylhet")).toBeInTheDocument();
    expect(
      screen.getByText(formatDateOnly(2026, 5, 20))
    ).toBeInTheDocument();
    expect(screen.getByText("Extra cheese please")).toBeInTheDocument();
    expect(
      screen.getAllByText("Message").length
    ).toBeGreaterThanOrEqual(1);

    const statusPanel = getStatusPanel();
    expect(within(statusPanel).getByText("Pending")).toBeInTheDocument();
    expect(
      within(statusPanel).getByText(
        formatDateTime(PENDING_ORDER.createdAt)
      )
    ).toBeInTheDocument();
    expect(
      within(statusPanel).getByRole("button", { name: "Cancel order" })
    ).toBeEnabled();
    expect(
      within(statusPanel).queryByText("Rejection reason")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Dashboard" })
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.getByRole("link", { name: "Browse menu →" })
    ).toHaveAttribute("href", "/menu");
    const myOrdersLinks = screen.getAllByRole("link", { name: "My orders" });
    expect(myOrdersLinks).toHaveLength(2);
    for (const link of myOrdersLinks) {
      expect(link).toHaveAttribute("href", "/dashboard/orders");
    }
  });

  it.each([
    {
      status: "accepted",
      label: "Accepted",
      timestampField: "Accepted",
      timestampValue: "2026-06-11T10:00:00.000Z",
    },
    {
      status: "cancelled",
      label: "Cancelled",
      timestampField: "Cancelled",
      timestampValue: "2026-06-12T10:00:00.000Z",
    },
  ])(
    "renders a $status order with its timestamp and hides the cancel button",
    async ({ status, label, timestampField, timestampValue }) => {
      setSession(CUSTOMER);
      apiFetch((url) => {
        if (url === ORDER_URL) {
          return jsonResponse({
            success: true,
            data: {
              ...PENDING_ORDER,
              status,
              acceptedAt:
                status === "accepted" ? timestampValue : undefined,
              cancelledAt:
                status === "cancelled" ? timestampValue : undefined,
            },
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<OrderDetailsPage />);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Margherita",
        })
      ).toBeInTheDocument();
      expect(screen.getAllByText(label)).toHaveLength(2);

      const statusPanel = getStatusPanel();
      expect(within(statusPanel).getByText(timestampField)).toBeInTheDocument();
      expect(
        within(statusPanel).getByText(formatDateTime(timestampValue))
      ).toBeInTheDocument();
      expect(
        within(statusPanel).queryByRole("button", { name: "Cancel order" })
      ).not.toBeInTheDocument();
      expect(
        within(statusPanel).queryByText("Rejection reason")
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Cancelling order...")).not.toBeInTheDocument();
    }
  );

  it("renders the rejection reason and rejection timestamp without a cancel button", async () => {
    setSession(CUSTOMER);
    const rejectedAt = "2026-06-11T10:00:00.000Z";
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({
          success: true,
          data: {
            ...PENDING_ORDER,
            status: "rejected",
            rejectionReason: "Out of stock today.",
            rejectedAt,
          },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getAllByText("Rejected")).toHaveLength(2);

    const statusPanel = getStatusPanel();
    expect(within(statusPanel).getByText("Rejected")).toBeInTheDocument();
    expect(
      within(statusPanel).getByText(formatDateTime(rejectedAt))
    ).toBeInTheDocument();
    expect(
      within(statusPanel).getByText("Rejection reason")
    ).toBeInTheDocument();
    expect(
      within(statusPanel).getByText("Out of stock today.")
    ).toBeInTheDocument();
    expect(
      within(statusPanel).queryByRole("button", { name: "Cancel order" })
    ).not.toBeInTheDocument();
  });

  it("renders a progress timeline for a pending order with completed, current, and upcoming stages", async () => {
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({ success: true, data: PENDING_ORDER });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const timeline = getTimeline();
    const stages = within(timeline).getAllByRole("listitem");

    expect(stages).toHaveLength(3);

    expect(stages[0]).toHaveAttribute("data-state", "completed");
    expect(within(timeline).getByText("Order Placed")).toBeInTheDocument();
    expect(
      within(timeline).getByText(formatDateTime(PENDING_ORDER.createdAt))
    ).toBeInTheDocument();

    expect(stages[1]).toHaveAttribute("data-state", "current");
    expect(stages[1]).toHaveAttribute("aria-current", "step");
    expect(within(timeline).getByText("Awaiting Vendor")).toBeInTheDocument();
    expect(within(timeline).getByText("In progress")).toBeInTheDocument();

    expect(stages[2]).toHaveAttribute("data-state", "upcoming");
    expect(within(timeline).getByText("Order Completed")).toBeInTheDocument();
    expect(
      within(timeline).getByText("Not reached yet")
    ).toBeInTheDocument();
  });

  it("marks placement and vendor acceptance as completed timeline stages for an accepted order", async () => {
    const acceptedAt = "2026-06-11T10:00:00.000Z";
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({
          success: true,
          data: { ...PENDING_ORDER, status: "accepted", acceptedAt },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const timeline = getTimeline();
    const stages = within(timeline).getAllByRole("listitem");

    expect(stages).toHaveLength(3);
    expect(stages[0]).toHaveAttribute("data-state", "completed");
    expect(stages[1]).toHaveAttribute("data-state", "completed");
    expect(within(timeline).getByText("Order Accepted")).toBeInTheDocument();
    expect(
      within(timeline).getByText(formatDateTime(acceptedAt))
    ).toBeInTheDocument();

    expect(stages[2]).toHaveAttribute("data-state", "upcoming");
    expect(
      within(timeline).getByText("Not reached yet")
    ).toBeInTheDocument();
    expect(
      within(timeline).queryByText("Order Rejected")
    ).not.toBeInTheDocument();
    expect(
      within(timeline).queryByText("Order Cancelled")
    ).not.toBeInTheDocument();
  });

  it("shows rejection as the terminal timeline outcome without a successful completion", async () => {
    const rejectedAt = "2026-06-11T10:00:00.000Z";
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({
          success: true,
          data: {
            ...PENDING_ORDER,
            status: "rejected",
            rejectionReason: "Out of stock today.",
            rejectedAt,
          },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const timeline = getTimeline();
    const stages = within(timeline).getAllByRole("listitem");

    expect(stages).toHaveLength(3);
    expect(stages[0]).toHaveAttribute("data-state", "completed");
    expect(within(timeline).getByText("Order Placed")).toBeInTheDocument();

    expect(stages[1]).toHaveAttribute("data-state", "rejected");
    expect(within(timeline).getByText("Order Rejected")).toBeInTheDocument();
    expect(
      within(timeline).getByText(formatDateTime(rejectedAt))
    ).toBeInTheDocument();

    expect(stages[2]).toHaveAttribute("data-state", "upcoming");
    expect(within(timeline).getByText("Order Completed")).toBeInTheDocument();
    expect(
      within(timeline).getByText("This order ended before reaching this step")
    ).toBeInTheDocument();
    expect(
      within(timeline).getByText("Not reached yet")
    ).toBeInTheDocument();
    expect(screen.queryByText("Order Accepted")).not.toBeInTheDocument();
    expect(screen.queryByText("Order Cancelled")).not.toBeInTheDocument();
  });

  it("shows cancellation as the terminal timeline outcome without a successful completion", async () => {
    const cancelledAt = "2026-06-12T10:00:00.000Z";
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({
          success: true,
          data: { ...PENDING_ORDER, status: "cancelled", cancelledAt },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const timeline = getTimeline();
    const stages = within(timeline).getAllByRole("listitem");

    expect(stages).toHaveLength(3);
    expect(stages[0]).toHaveAttribute("data-state", "completed");

    expect(stages[1]).toHaveAttribute("data-state", "cancelled");
    expect(within(timeline).getByText("Order Cancelled")).toBeInTheDocument();
    expect(
      within(timeline).getByText(formatDateTime(cancelledAt))
    ).toBeInTheDocument();

    expect(stages[2]).toHaveAttribute("data-state", "upcoming");
    expect(
      within(timeline).getByText("This order ended before reaching this step")
    ).toBeInTheDocument();
    expect(screen.queryByText("Order Accepted")).not.toBeInTheDocument();
    expect(screen.queryByText("Order Rejected")).not.toBeInTheDocument();
  });

  it("renders fallback values for missing order fields and an unknown status", async () => {
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({
          success: true,
          data: {
            id: "order-xyz999",
            itemName: "Plain Cheese",
          },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Plain Cheese" })
    ).toBeInTheDocument();
    expect(screen.getByText("Order #XYZ999")).toBeInTheDocument();
    expect(screen.getAllByText("Status unavailable")).toHaveLength(3);
    expect(screen.getAllByText("PizzaHub vendor")).toHaveLength(2);
    expect(screen.getAllByText("Not available")).toHaveLength(4);
    expect(screen.getAllByText(formatPrice(0))).toHaveLength(2);
    expect(screen.queryByText("Message")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel order" })
    ).not.toBeInTheDocument();
  });

  it("shows a load error and retries fetching the order", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    let calls = 0;
    const fetchMock = apiFetch((url) => {
      if (url !== ORDER_URL) {
        throw new Error(`Unexpected request: ${url}`);
      }

      calls += 1;
      if (calls === 1) {
        return jsonResponse(
          { success: false, message: "Order lookup failed." },
          500
        );
      }

      return jsonResponse({ success: true, data: PENDING_ORDER });
    });

    render(<OrderDetailsPage />);

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 1,
        name: "Order could not be loaded",
      })
    ).toBeInTheDocument();
    expect(within(alert).getByText("Order lookup failed.")).toBeInTheDocument();
    expect(
      within(alert).getByRole("link", { name: "My orders" })
    ).toHaveAttribute("href", "/dashboard/orders");
    expect(
      within(alert).getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getByText("Order summary")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    );
  });

  it.each([
    {
      status: 401,
      message: "Session expired. Please sign in again.",
    },
    {
      status: 403,
      message: "You are not allowed to view this order.",
    },
  ])(
    "shows an authorization error when loading fails with HTTP $status",
    async ({ status, message }) => {
      setSession(CUSTOMER);
      apiFetch((url) => {
        if (url === ORDER_URL) {
          return jsonResponse({ success: false, message }, status);
        }
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<OrderDetailsPage />);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(message);
      expect(
        within(alert).getByRole("heading", {
          level: 1,
          name: "Order could not be loaded",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Try again" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { level: 1, name: "Margherita" })
      ).not.toBeInTheDocument();
    }
  );

  it("shows an error without calling the order API when the auth token is unavailable", async () => {
    setSession(CUSTOMER);
    authMocks.token.mockResolvedValue({
      data: null,
      error: { message: "Session has expired." },
    });
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Session has expired.");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Order could not be loaded",
      })
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels a pending order, shows progress, and updates the status from the response", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    const pendingCancel = deferred<Response>();
    const fetchMock = apiFetch((url, init) => {
      if (url === ORDER_URL && !init?.method) {
        return jsonResponse({ success: true, data: PENDING_ORDER });
      }

      if (url === CANCEL_URL && init?.method === "PATCH") {
        return pendingCancel.promise;
      }

      throw new Error(`Unexpected request: ${init?.method} ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    await user.click(
      screen.getByRole("button", { name: "Cancel order" })
    );

    expect(
      screen.getByRole("button", { name: "Cancelling order..." })
    ).toBeDisabled();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(authMocks.token).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, CANCEL_URL, {
      method: "PATCH",
      headers: { Authorization: "Bearer customer-jwt" },
    });

    const cancelledAt = "2026-06-12T10:00:00.000Z";
    await act(async () => {
      pendingCancel.resolve(
        jsonResponse({
          success: true,
          message: "Order cancelled successfully.",
          data: {
            ...PENDING_ORDER,
            status: "cancelled",
            cancelledAt,
          },
        })
      );
    });

    const success = await screen.findByRole("status");
    expect(success).toHaveTextContent("Order cancelled successfully.");
    expect(screen.getAllByText("Cancelled")).toHaveLength(2);

    const statusPanel = getStatusPanel();
    expect(within(statusPanel).getByText("Cancelled")).toBeInTheDocument();
    expect(
      within(statusPanel).getByText(formatDateTime(cancelledAt))
    ).toBeInTheDocument();
    expect(
      within(statusPanel).queryByRole("button", { name: "Cancel order" })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reloads the order after a successful cancellation response without updated data", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    let getCalls = 0;
    const cancelledOrder = {
      ...PENDING_ORDER,
      status: "cancelled",
      cancelledAt: "2026-06-12T10:00:00.000Z",
    };
    const fetchMock = apiFetch((url, init) => {
      if (url === ORDER_URL && !init?.method) {
        getCalls += 1;
        return jsonResponse({
          success: true,
          data: getCalls === 1 ? PENDING_ORDER : cancelledOrder,
        });
      }

      if (url === CANCEL_URL && init?.method === "PATCH") {
        return jsonResponse({
          success: true,
          message: "Order cancelled successfully.",
        });
      }

      throw new Error(`Unexpected request: ${init?.method} ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    await user.click(screen.getByRole("button", { name: "Cancel order" }));

    expect(
      await screen.findByRole("status")
    ).toHaveTextContent("Order cancelled successfully.");
    await waitFor(() => expect(getCalls).toBe(2));
    await waitFor(() =>
      expect(screen.getAllByText("Cancelled")).toHaveLength(2)
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByRole("button", { name: "Cancel order" })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelling order..." }))
      .not.toBeInTheDocument();
  });

  it.each([
    {
      status: 403,
      message: "You can only cancel your own orders.",
    },
    {
      status: 409,
      message: "This order has already been accepted and cannot be cancelled.",
    },
  ])(
    "shows the cancellation error for HTTP $status and keeps the order pending",
    async ({ status, message }) => {
      const user = userEvent.setup();
      setSession(CUSTOMER);
      apiFetch((url, init) => {
        if (url === ORDER_URL && !init?.method) {
          return jsonResponse({ success: true, data: PENDING_ORDER });
        }

        if (url === CANCEL_URL && init?.method === "PATCH") {
          return jsonResponse({ success: false, message }, status);
        }

        throw new Error(`Unexpected request: ${init?.method} ${url}`);
      });

      render(<OrderDetailsPage />);
      await screen.findByRole("heading", { level: 1, name: "Margherita" });

      await user.click(screen.getByRole("button", { name: "Cancel order" }));

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(message);

      expect(screen.getAllByText("Pending")).toHaveLength(2);
      expect(
        screen.getByRole("button", { name: "Cancel order" })
      ).toBeEnabled();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.queryByText("Cancelled")).not.toBeInTheDocument();
    }
  );

  it("shows an error and keeps the order pending when the cancel auth token is unavailable", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    authMocks.token
      .mockResolvedValueOnce({
        data: { token: "customer-jwt" },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Session has expired." },
      });
    const fetchMock = apiFetch((url, init) => {
      if (url === ORDER_URL && !init?.method) {
        return jsonResponse({ success: true, data: PENDING_ORDER });
      }
      throw new Error(`Unexpected request: ${init?.method} ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    await user.click(screen.getByRole("button", { name: "Cancel order" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Session has expired.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authMocks.token).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("signs the customer out and redirects to the login page", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDER_URL) {
        return jsonResponse({ success: true, data: PENDING_ORDER });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderDetailsPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(authMocks.signOut).toHaveBeenCalledTimes(1));
    expect(navigation.replace).toHaveBeenCalledWith("/login");
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});

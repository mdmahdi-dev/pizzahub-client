import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OrderHistoryPage from "@/app/dashboard/orders/page";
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

const routerMocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: routerMocks.replace,
    refresh: routerMocks.refresh,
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

const ORDERS_URL = `${API_URL}/api/orders`;

const ORDERS = [
  {
    _id: "order-abc123",
    itemName: "Margherita",
    itemImage: "https://images.example/margherita.jpg",
    vendorName: "Pizza Palace",
    quantity: 2,
    unitPrice: 850,
    totalPrice: 1700,
    status: "pending",
    deliveryDate: "2026-06-20",
    createdAt: "2026-06-10T10:00:00.000Z",
  },
  {
    id: "order-def456",
    itemName: "BBQ Chicken",
    status: "accepted",
    totalPrice: 1250,
  },
  {
    _id: "order-ghi789",
    itemName: "Farmhouse",
    status: "on-hold",
    totalPrice: 0,
  },
];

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

function formatDateOnly(year: number, monthIndex: number, day: number) {
  return new Date(year, monthIndex, day).toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getOrderCard(itemName: string): HTMLElement {
  const card = screen
    .getByRole("heading", { level: 2, name: itemName })
    .closest("article");
  expect(card).not.toBeNull();
  return card as HTMLElement;
}

beforeEach(() => {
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

describe("OrderHistoryPage", () => {
  it("shows a guard loading state while the session is pending without fetching orders", () => {
    setSession(null, true);
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your orders..."
    );
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(routerMocks.replace).not.toHaveBeenCalled();
  });

  it("redirects guests to the login page without loading orders", async () => {
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    await waitFor(() =>
      expect(routerMocks.replace).toHaveBeenCalledWith("/login")
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your orders..."
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["vendor", "admin"] as const)(
    "redirects %s accounts to the dashboard without loading orders",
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

      render(<OrderHistoryPage />);

      await waitFor(() =>
        expect(routerMocks.replace).toHaveBeenCalledWith("/dashboard")
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Loading your orders..."
      );
      expect(authMocks.token).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("shows a loading state before rendering order cards with status, totals, dates, and links", async () => {
    setSession(CUSTOMER);
    const pendingOrders = deferred<Response>();
    const fetchMock = apiFetch((url) => {
      if (url === ORDERS_URL) return pendingOrders.promise;
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "My orders" })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your orders..."
    );
    expect(
      screen.queryByRole("heading", { level: 2, name: "Margherita" })
    ).not.toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(ORDERS_URL, {
      headers: { Authorization: "Bearer customer-jwt" },
      signal: expect.any(AbortSignal),
    });
    expect(authMocks.token).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingOrders.resolve(
        jsonResponse({
          success: true,
          results: ORDERS.length,
          data: ORDERS,
        })
      );
    });

    expect(
      await screen.findByRole("heading", { level: 2, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getByText("3 orders found")).toBeInTheDocument();

    const margheritaCard = getOrderCard("Margherita");
    expect(within(margheritaCard).getByText("Order #ABC123")).toBeInTheDocument();
    expect(within(margheritaCard).getByText("Pending")).toBeInTheDocument();
    expect(within(margheritaCard).getByText("Pizza Palace")).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("img", { name: "Margherita" })
    ).toHaveAttribute("src", "https://images.example/margherita.jpg");
    expect(within(margheritaCard).getByText("2")).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatPrice(1700))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatDateOnly(2026, 5, 20))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatDateOnly(2026, 5, 10))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("link", {
        name: "View order details →",
      })
    ).toHaveAttribute("href", "/dashboard/orders/order-abc123");

    const bbqCard = getOrderCard("BBQ Chicken");
    expect(within(bbqCard).getByText("Order #DEF456")).toBeInTheDocument();
    expect(within(bbqCard).getByText("Accepted")).toBeInTheDocument();
    expect(
      within(bbqCard).getByText("PizzaHub vendor")
    ).toBeInTheDocument();
    expect(within(bbqCard).getByText("1")).toBeInTheDocument();
    expect(
      within(bbqCard).getByText(formatPrice(1250))
    ).toBeInTheDocument();
    expect(within(bbqCard).getAllByText("Not available")).toHaveLength(2);
    expect(
      within(bbqCard).getByRole("link", {
        name: "View order details →",
      })
    ).toHaveAttribute("href", "/dashboard/orders/order-def456");

    const farmhouseCard = getOrderCard("Farmhouse");
    expect(
      within(farmhouseCard).getByText("Status unavailable")
    ).toBeInTheDocument();
    expect(
      within(farmhouseCard).getByText(formatPrice(0))
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "+ Order another pizza" })
    ).toHaveAttribute("href", "/menu");
    expect(
      screen.getByRole("link", { name: "Browse menu" })
    ).toHaveAttribute("href", "/menu");
    expect(
      screen.getByRole("link", { name: "Dashboard" })
    ).toHaveAttribute("href", "/dashboard");
  });

  it("shows the empty state with a link to browse the menu", async () => {
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDERS_URL) {
        return jsonResponse({ success: true, results: 0, data: [] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "You haven't ordered yet",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Browse the menu, choose a pizza, and place your first order."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Browse the menu →" })
    ).toHaveAttribute("href", "/menu");
    expect(screen.queryByText(/\d+ orders? found/)).not.toBeInTheDocument();
  });

  it("shows an API error and recovers after retrying", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    let calls = 0;
    const fetchMock = apiFetch((url) => {
      if (url !== ORDERS_URL) {
        throw new Error(`Unexpected request: ${url}`);
      }

      calls += 1;
      if (calls === 1) {
        return jsonResponse(
          { success: false, message: "Order history is unavailable." },
          500
        );
      }

      return jsonResponse({
        success: true,
        results: ORDERS.length,
        data: ORDERS,
      });
    });

    render(<OrderHistoryPage />);

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 2,
        name: "We couldn't load your orders",
      })
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("Order history is unavailable.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        level: 2,
        name: "You haven't ordered yet",
      })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenNthCalledWith(2, ORDERS_URL, {
      headers: { Authorization: "Bearer customer-jwt" },
      signal: expect.any(AbortSignal),
    });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getByText("3 orders found")).toBeInTheDocument();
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
      message: "Only customer accounts can view orders.",
    },
  ])(
    "shows the authorization error for HTTP $status",
    async ({ status, message }) => {
      setSession(CUSTOMER);
      apiFetch((url) => {
        if (url === ORDERS_URL) {
          return jsonResponse({ success: false, message }, status);
        }
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<OrderHistoryPage />);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(message);
      expect(
        within(alert).getByRole("heading", {
          level: 2,
          name: "We couldn't load your orders",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Try again" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { level: 2, name: "Margherita" })
      ).not.toBeInTheDocument();
    }
  );

  it("shows an error without calling the orders API when the auth token is unavailable", async () => {
    setSession(CUSTOMER);
    authMocks.token.mockResolvedValue({
      data: null,
      error: { message: "Session has expired." },
    });
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Session has expired.");
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows an error when the orders response payload is malformed", async () => {
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDERS_URL) {
        return jsonResponse({ success: true, data: null });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your orders.");
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "We couldn't load your orders",
      })
    ).toBeInTheDocument();
  });

  it("signs the customer out and redirects to the login page", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    apiFetch((url) => {
      if (url === ORDERS_URL) {
        return jsonResponse({
          success: true,
          results: ORDERS.length,
          data: ORDERS,
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<OrderHistoryPage />);
    await screen.findByRole("heading", { level: 2, name: "Margherita" });

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(authMocks.signOut).toHaveBeenCalledTimes(1));
    expect(routerMocks.replace).toHaveBeenCalledWith("/login");
    expect(routerMocks.refresh).toHaveBeenCalledTimes(1);
  });
});

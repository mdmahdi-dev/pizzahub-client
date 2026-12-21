import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VendorOrdersPage from "@/app/dashboard/vendor/orders/page";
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

const VENDOR: SessionUser = {
  id: "vendor-1",
  name: "Pizza Palace",
  email: "vendor@example.com",
  role: "vendor",
};

const ORDERS_URL = `${API_URL}/api/vendor/orders?status=all`;

const ORDERS = [
  {
    _id: "order-abc123",
    customerName: "Ayesha Rahman",
    customerEmail: "ayesha@example.com",
    itemName: "Margherita",
    itemImage: "https://images.example/margherita.jpg",
    quantity: 2,
    unitPrice: 850,
    totalPrice: 1700,
    status: "pending",
    deliveryDate: "2026-06-20",
    deliveryAddress: "123 Example Street",
    message: "Extra chilli please",
    createdAt: "2026-06-10T10:00:00.000Z",
  },
  {
    _id: "order-def456",
    customerName: "Karim Hossain",
    itemName: "BBQ Chicken",
    quantity: 1,
    unitPrice: 1250,
    totalPrice: 1250,
    status: "accepted",
    createdAt: "2026-06-11T09:30:00.000Z",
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
  setSession(VENDOR);
  authMocks.token.mockResolvedValue({
    data: { token: "vendor-jwt" },
    error: null,
  });
  authMocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("VendorOrdersPage", () => {
  it("shows the vendor guard loading state while the session is pending without fetching orders", () => {
    setSession(null, true);
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<VendorOrdersPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading vendor orders..."
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(routerMocks.replace).not.toHaveBeenCalled();
  });

  it("redirects guests to the login page without loading orders", async () => {
    setSession(null);
    const fetchMock = apiFetch((url) => {
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<VendorOrdersPage />);

    await waitFor(() =>
      expect(routerMocks.replace).toHaveBeenCalledWith("/login")
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading vendor orders..."
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["customer", "admin"] as const)(
    "redirects %s accounts to the dashboard without loading orders",
    async (role) => {
      setSession({
        id: `${role}-1`,
        name: role === "admin" ? "Admin User" : "Customer User",
        email: `${role}@example.com`,
        role,
      });
      const fetchMock = apiFetch((url) => {
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<VendorOrdersPage />);

      await waitFor(() =>
        expect(routerMocks.replace).toHaveBeenCalledWith("/dashboard")
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Loading vendor orders..."
      );
      expect(authMocks.token).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("shows a loading state before rendering the fetched order cards", async () => {
    const pendingOrders = deferred<Response>();
    const fetchMock = apiFetch((url) => {
      if (url === ORDERS_URL) return pendingOrders.promise;
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<VendorOrdersPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Incoming orders" })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your orders..."
    );
    expect(
      screen.queryByRole("heading", { level: 2, name: "Margherita" })
    ).not.toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(ORDERS_URL, {
      headers: { Authorization: "Bearer vendor-jwt" },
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
    expect(screen.getByText("2 orders found")).toBeInTheDocument();
  });

  it("renders every order returned by the API with its details and pending actions", async () => {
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

    render(<VendorOrdersPage />);

    expect(
      await screen.findByRole("heading", { level: 2, name: "Margherita" })
    ).toBeInTheDocument();

    const margheritaCard = getOrderCard("Margherita");
    expect(within(margheritaCard).getByText("Order #ABC123")).toBeInTheDocument();
    expect(within(margheritaCard).getByText("Pending")).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText("Ayesha Rahman")
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("link", {
        name: "ayesha@example.com",
      })
    ).toHaveAttribute("href", "mailto:ayesha@example.com");
    expect(
      within(margheritaCard).getByRole("img", { name: "Margherita" })
    ).toHaveAttribute("src", "https://images.example/margherita.jpg");
    expect(within(margheritaCard).getByText("2")).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatPrice(850))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatPrice(1700))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatDateOnly(2026, 5, 20))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText("123 Example Street")
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("button", { name: "Accept order" })
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("button", { name: "Reject order" })
    ).toBeInTheDocument();

    const bbqCard = getOrderCard("BBQ Chicken");
    expect(within(bbqCard).getByText("Order #DEF456")).toBeInTheDocument();
    expect(within(bbqCard).getByText("Accepted")).toBeInTheDocument();
    expect(within(bbqCard).getByText("Karim Hossain")).toBeInTheDocument();
    // Unit price and total price are both ৳1,250 for this order.
    expect(within(bbqCard).getAllByText(formatPrice(1250))).toHaveLength(2);
    expect(within(bbqCard).queryByRole("button", { name: "Accept order" })).toBeNull();
    expect(within(bbqCard).queryByRole("button", { name: "Reject order" })).toBeNull();
  });

  it("shows the order count together with the order cards", async () => {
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

    render(<VendorOrdersPage />);

    expect(
      await screen.findByRole("heading", { level: 2, name: "Margherita" })
    ).toBeInTheDocument();

    // Regression guard: the count and the cards must render at the same
    // time instead of hiding the cards behind the count branch.
    expect(screen.getByText("2 orders found")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "BBQ Chicken" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Loading your orders/)).not.toBeInTheDocument();
  });

  it("shows the empty state when the vendor has no orders", async () => {
    apiFetch((url) => {
      if (url === ORDERS_URL) {
        return jsonResponse({ success: true, results: 0, data: [] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<VendorOrdersPage />);

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "No orders yet",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "When customers order your pizzas, their orders will appear here."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+ orders? found/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Margherita" })
    ).not.toBeInTheDocument();
  });

  it("shows an API error and recovers after retrying", async () => {
    const user = userEvent.setup();
    let calls = 0;
    const fetchMock = apiFetch((url) => {
      if (url !== ORDERS_URL) {
        throw new Error(`Unexpected request: ${url}`);
      }

      calls += 1;
      if (calls === 1) {
        return jsonResponse(
          { success: false, message: "Vendor orders are unavailable." },
          500
        );
      }

      return jsonResponse({
        success: true,
        results: ORDERS.length,
        data: ORDERS,
      });
    });

    render(<VendorOrdersPage />);

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 2,
        name: "We couldn't load your orders",
      })
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("Vendor orders are unavailable.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Margherita" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ orders? found/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Margherita" })
    ).toBeInTheDocument();
    expect(screen.getByText("2 orders found")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    );
  });
});

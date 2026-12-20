import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminAnalyticsPage from "@/app/dashboard/admin/page";
import { API_URL } from "@/lib/api-config";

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
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: navigation.replace,
    refresh: navigation.refresh,
    push: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type AnalyticsFixture = {
  totalUsers: number;
  customerCount: number;
  vendorCount: number;
  totalMenuItems: number;
  menuItemsByStatus: Record<string, number>;
  totalOrders: number;
  ordersByStatus: Record<string, number>;
  paidSubscriptionTransactionCount: number;
  monthlyRevenue: Array<{
    month: string;
    currency: string;
    amount: number;
    transactionCount: number;
  }>;
};

const ADMIN_USER: SessionUser = {
  id: "admin-1",
  name: "Site Admin",
  email: "admin@example.com",
  role: "admin",
};

const ANALYTICS: AnalyticsFixture = {
  totalUsers: 42,
  customerCount: 30,
  vendorCount: 10,
  totalMenuItems: 8,
  menuItemsByStatus: {
    approved: 5,
    pending: 2,
    rejected: 1,
  },
  totalOrders: 14,
  ordersByStatus: {
    pending: 4,
    delivered: 8,
    cancelled: 2,
  },
  paidSubscriptionTransactionCount: 6,
  monthlyRevenue: [
    {
      month: "2026-03",
      currency: "usd",
      amount: 350000,
      transactionCount: 2,
    },
    {
      month: "2026-05",
      currency: "usd",
      amount: 150000,
      transactionCount: 1,
    },
    {
      month: "2026-04",
      currency: "jpy",
      amount: 250000,
      transactionCount: 2,
    },
    {
      month: "2026-05",
      currency: "jpy",
      amount: 150000,
      transactionCount: 1,
    },
  ],
};

const EMPTY_ANALYTICS: AnalyticsFixture = {
  totalUsers: 0,
  customerCount: 0,
  vendorCount: 0,
  totalMenuItems: 0,
  menuItemsByStatus: {},
  totalOrders: 0,
  ordersByStatus: {},
  paidSubscriptionTransactionCount: 0,
  monthlyRevenue: [],
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(
  implementation: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>
) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));
  setSession(null);
  authMocks.token.mockResolvedValue({
    data: { token: "admin-jwt" },
    error: null,
  });
  authMocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AdminAnalyticsPage", () => {
  it("shows an accessible loading state while analytics are fetched, then renders empty data", async () => {
    const pendingFetch = deferred<Response>();
    const fetchMock = stubFetch(() => pendingFetch.promise);
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading admin analytics...");
    expect(status.closest("[aria-busy='true']")).not.toBeNull();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/admin/analytics`,
      expect.objectContaining({
        headers: { Authorization: "Bearer admin-jwt" },
      })
    );

    await act(async () => {
      pendingFetch.resolve(
        jsonResponse({ success: true, data: EMPTY_ANALYTICS })
      );
    });

    expect(
      await screen.findByText("No subscription revenue yet")
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("redirects unauthenticated visitors to login without fetching analytics", async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ success: true, data: ANALYTICS }))
    );
    setSession(null);

    render(<AdminAnalyticsPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading admin analytics..."
    );
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/login")
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["customer", "vendor"] as const)(
    "redirects authenticated %s users away from the admin overview",
    async (role) => {
      const fetchMock = stubFetch(() =>
        Promise.resolve(jsonResponse({ success: true, data: ANALYTICS }))
      );
      setSession({
        id: `${role}-1`,
        name: role === "customer" ? "Customer User" : "Vendor User",
        email: `${role}@example.com`,
        role,
      });

      render(<AdminAnalyticsPage />);

      await waitFor(() =>
        expect(navigation.replace).toHaveBeenCalledWith("/dashboard")
      );
      expect(authMocks.token).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("heading", { name: "Analytics overview" })
      ).not.toBeInTheDocument();
    }
  );

  it("renders KPI cards, charts, and formatted six-month revenue from mock analytics", async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ success: true, data: ANALYTICS }))
    );
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    const metrics = await screen.findByRole("region", {
      name: "Platform key metrics",
    });

    expect(within(metrics).getByText("Total users")).toBeInTheDocument();
    expect(within(metrics).getByText("42")).toBeInTheDocument();
    expect(within(metrics).getByText("Customers")).toBeInTheDocument();
    expect(within(metrics).getByText("30")).toBeInTheDocument();
    expect(within(metrics).getByText("Vendors")).toBeInTheDocument();
    expect(within(metrics).getByText("10")).toBeInTheDocument();
    expect(
      within(metrics).getByText("Total menu items")
    ).toBeInTheDocument();
    expect(within(metrics).getByText("8")).toBeInTheDocument();
    expect(within(metrics).getByText("5 approved")).toBeInTheDocument();
    expect(within(metrics).getByText("Total orders")).toBeInTheDocument();
    expect(within(metrics).getByText("14")).toBeInTheDocument();
    expect(within(metrics).getByText("4 pending")).toBeInTheDocument();
    expect(
      within(metrics).getByText("Paid subscription transactions")
    ).toBeInTheDocument();
    expect(within(metrics).getByText("6")).toBeInTheDocument();

    const charts = screen.getByRole("region", {
      name: "Analytics charts",
    });

    expect(
      within(charts).getByRole("img", {
        name: "Monthly subscription revenue in USD: $5,000.00 across 3 transactions in the last six months.",
      })
    ).toBeInTheDocument();
    expect(
      within(charts).getByRole("img", {
        name: "Orders by status: Delivered 8, Pending 4, Cancelled 2.",
      })
    ).toBeInTheDocument();
    expect(
      within(charts).getByRole("img", {
        name: "Menu items by approval status: Approved 5, Pending 2, Rejected 1.",
      })
    ).toBeInTheDocument();

    const details = screen.getByRole("list", {
      name: "Monthly revenue details",
    });
    expect(within(details).getAllByRole("listitem")).toHaveLength(6);
    expect(within(details).getByText("Mar 2026")).toBeInTheDocument();
    expect(within(details).getByText("$3,500.00")).toBeInTheDocument();
    expect(within(details).getByText("May 2026")).toBeInTheDocument();
    expect(within(details).getByText("$1,500.00")).toBeInTheDocument();

    expect(screen.getByText(/Six-month total:/)).toHaveTextContent(
      "Six-month total: $5,000.00 from 3 transactions."
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/admin/analytics`,
      expect.objectContaining({
        headers: { Authorization: "Bearer admin-jwt" },
      })
    );
  });

  it("keeps revenue separated by currency when the selection changes", async () => {
    const user = userEvent.setup();
    stubFetch(() =>
      Promise.resolve(jsonResponse({ success: true, data: ANALYTICS }))
    );
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    const currencySelect = (await screen.findByLabelText(
      "Currency"
    )) as HTMLSelectElement;

    expect(currencySelect).toHaveValue("usd");
    expect(
      screen.getByRole("option", { name: "USD — $5,000.00" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "JPY — ¥400,000" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "Monthly subscription revenue in USD: $5,000.00 across 3 transactions in the last six months.",
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Six-month total:/)).toHaveTextContent(
      "Six-month total: $5,000.00 from 3 transactions."
    );

    await user.selectOptions(currencySelect, "jpy");

    expect(currencySelect).toHaveValue("jpy");
    expect(
      screen.getByRole("img", {
        name: "Monthly subscription revenue in JPY: ¥400,000 across 3 transactions in the last six months.",
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("img", {
        name: /Monthly subscription revenue in USD/,
      })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Six-month total:/)).toHaveTextContent(
      "Six-month total: ¥400,000 from 3 transactions."
    );
    expect(
      screen.getByRole("option", { name: "USD — $5,000.00" })
    ).toBeInTheDocument();
  });

  it("shows an error state and recovers when retry succeeds", async () => {
    const user = userEvent.setup();
    const responseQueue: Response[] = [
      jsonResponse(
        {
          success: false,
          message: "Analytics service unavailable",
        },
        500
      ),
      jsonResponse({ success: true, data: ANALYTICS }),
    ];
    const fetchMock = vi.fn(() =>
      Promise.resolve(responseQueue.shift() as Response)
    );
    vi.stubGlobal("fetch", fetchMock);
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        name: "We couldn't load analytics",
      })
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("Analytics service unavailable")
    ).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("region", { name: "Platform key metrics" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${API_URL}/api/admin/analytics`,
      expect.objectContaining({
        headers: { Authorization: "Bearer admin-jwt" },
      })
    );
  });

  it.each([401, 403] as const)(
    "shows an authorization error with a sign-in link for HTTP %i",
    async (status) => {
      stubFetch(() =>
        Promise.resolve(
          jsonResponse(
            {
              success: false,
              message: "Admin access is required.",
            },
            status
          )
        )
      );
      setSession(ADMIN_USER);

      render(<AdminAnalyticsPage />);

      const alert = await screen.findByRole("alert");
      expect(
        within(alert).getByRole("heading", {
          name: "Administrator access required",
        })
      ).toBeInTheDocument();
      expect(
        within(alert).getByText("Admin access is required.")
      ).toBeInTheDocument();
      expect(
        within(alert).getByRole("button", { name: "Try again" })
      ).toBeInTheDocument();
      expect(
        within(alert).getByRole("link", { name: "Sign in again" })
      ).toHaveAttribute("href", "/login");
      expect(
        screen.queryByRole("region", { name: "Platform key metrics" })
      ).not.toBeInTheDocument();
    }
  );

  it("renders empty chart states and hides the currency selector when there is no data", async () => {
    stubFetch(() =>
      Promise.resolve(jsonResponse({ success: true, data: EMPTY_ANALYTICS }))
    );
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    expect(
      await screen.findByText("No subscription revenue yet")
    ).toBeInTheDocument();
    expect(screen.getByText("No orders recorded")).toBeInTheDocument();
    expect(screen.getByText("No menu items recorded")).toBeInTheDocument();
    expect(screen.queryByLabelText("Currency")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Platform key metrics" })
    ).toBeInTheDocument();
  });

  it("shows an error when the authentication token cannot be retrieved", async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ success: true, data: ANALYTICS }))
    );
    authMocks.token.mockResolvedValue({
      data: null,
      error: { message: "Session has expired" },
    });
    setSession(ADMIN_USER);

    render(<AdminAnalyticsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Session has expired"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

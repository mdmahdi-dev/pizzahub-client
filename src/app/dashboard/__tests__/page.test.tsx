import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";

const authMocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: authMocks.useSession,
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

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

beforeEach(() => {
  authMocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DashboardPage", () => {
  it("shows a loading status while the session is pending", async () => {
    setSession(null, true);
    render(<DashboardPage />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading dashboard...");

    await waitFor(() => expect(authMocks.useSession).toHaveBeenCalled());
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("redirects unauthenticated users to the login page", async () => {
    setSession(null);
    render(<DashboardPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading dashboard..."
    );
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/login")
    );
    expect(authMocks.signOut).not.toHaveBeenCalled();
  });

  it("renders the customer dashboard with accessible links and signs out", async () => {
    const user = userEvent.setup();
    setSession({
      id: "customer-1",
      name: "Ayesha Rahman",
      email: "ayesha@example.com",
      role: "customer",
    });

    render(<DashboardPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "PizzaHub" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Welcome, Ayesha Rahman!",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("CUSTOMER DASHBOARD")).toBeInTheDocument();
    expect(screen.getByText("ayesha@example.com")).toBeInTheDocument();
    expect(screen.getByText("customer")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /My orders/ })
    ).toHaveAttribute("href", "/dashboard/orders");
    expect(
      screen.getByRole("link", { name: /Browse the menu/ })
    ).toHaveAttribute("href", "/menu");

    expect(navigation.replace).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(authMocks.signOut).toHaveBeenCalledTimes(1));
    expect(navigation.replace).toHaveBeenCalledWith("/login");
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});

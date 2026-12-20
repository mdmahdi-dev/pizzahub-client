import type { ComponentType } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminMenuPage from "@/app/dashboard/admin/menu/page";
import AdminTransactionsPage from "@/app/dashboard/admin/transactions/page";
import AdminUsersPage from "@/app/dashboard/admin/users/page";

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

type AdminGuardPage = {
  name: string;
  Component: ComponentType;
};

const ADMIN_PAGES: AdminGuardPage[] = [
  { name: "AdminMenuPage", Component: AdminMenuPage },
  { name: "AdminUsersPage", Component: AdminUsersPage },
  {
    name: "AdminTransactionsPage",
    Component: AdminTransactionsPage,
  },
];

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

beforeEach(() => {
  setSession(null);
  authMocks.token.mockResolvedValue({
    data: { token: "admin-jwt" },
    error: null,
  });
  authMocks.signOut.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Admin dashboard route guards", () => {
  for (const { name, Component } of ADMIN_PAGES) {
    describe(name, () => {
      it("redirects unauthenticated visitors to /login without fetching data", async () => {
        render(<Component />);

        expect(screen.getByRole("status")).toBeInTheDocument();
        await waitFor(() =>
          expect(navigation.replace).toHaveBeenCalledWith("/login")
        );
        expect(authMocks.token).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
      });

      it.each(["customer", "vendor"] as const)(
        "redirects %s users to /dashboard without fetching data",
        async (role) => {
          setSession({
            id: `${role}-1`,
            name: role === "customer" ? "Customer User" : "Vendor User",
            email: `${role}@example.com`,
            role,
          });

          render(<Component />);

          expect(screen.getByRole("status")).toBeInTheDocument();
          await waitFor(() =>
            expect(navigation.replace).toHaveBeenCalledWith("/dashboard")
          );
          expect(authMocks.token).not.toHaveBeenCalled();
          expect(fetch).not.toHaveBeenCalled();
        }
      );
    });
  }
});

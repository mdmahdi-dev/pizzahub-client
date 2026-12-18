import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";

const authMocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  token: vi.fn(),
  signInEmail: vi.fn(),
  signInSocial: vi.fn(),
  signUpEmail: vi.fn(),
  signOut: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: authMocks.useSession,
    token: authMocks.token,
    signIn: {
      email: authMocks.signInEmail,
      social: authMocks.signInSocial,
    },
    signUp: {
      email: authMocks.signUpEmail,
    },
    signOut: authMocks.signOut,
  },
}));

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  searchParams: new URLSearchParams(),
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
  useSearchParams: () => navigation.searchParams,
}));

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

function setSession(user: SessionUser | null) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending: false,
    isRefetching: false,
    refetch: authMocks.refetch,
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function getForm() {
  const submitButton = screen.getByRole("button", { name: "Sign in" });
  const form = submitButton.closest("form");
  expect(form).not.toBeNull();
  return form as HTMLFormElement;
}

beforeEach(() => {
  navigation.searchParams = new URLSearchParams();
  setSession(null);
  authMocks.token.mockResolvedValue({
    data: { token: "test-jwt" },
    error: null,
  });
  authMocks.signInEmail.mockResolvedValue({ error: null });
  authMocks.signInSocial.mockResolvedValue({ error: null });
  authMocks.signUpEmail.mockResolvedValue({ error: null });
  authMocks.signOut.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LoginPage", () => {
  it("renders the login form with accessible labels and controls", () => {
    render(<LoginPage />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "PizzaHub" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Welcome back!" })
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email address");
    expect(emailInput).toBeRequired();
    expect(emailInput).toHaveAttribute("type", "email");
    expect(emailInput).toHaveAttribute("autocomplete", "email");

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toBeRequired();
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(passwordInput).toHaveAttribute("minlength", "8");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");

    expect(
      screen.getByRole("button", { name: "Sign in" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show password" })
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Continue with Google" })
    ).toBeInTheDocument();

    const forgotLink = screen.getByRole("link", {
      name: "Forgot password?",
    });
    expect(forgotLink).toHaveAttribute("href", "/forgot-password");
  });

  it("validates email format and exposes the password length constraint", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    const form = getForm();
    const emailInput = screen.getByLabelText(
      "Email address"
    ) as HTMLInputElement;
    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;

    expect(form.checkValidity()).toBe(false);
    expect(passwordInput).toHaveAttribute("minlength", "8");
    expect(passwordInput.minLength).toBe(8);

    await user.type(emailInput, "not-an-email");
    await user.type(passwordInput, "short");

    expect(emailInput.validity.typeMismatch).toBe(true);
    expect(form.checkValidity()).toBe(false);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(authMocks.signInEmail).not.toHaveBeenCalled();

    await user.clear(emailInput);
    await user.type(emailInput, "customer@example.com");
    await user.clear(passwordInput);
    await user.type(passwordInput, "supersecret");

    expect(form.checkValidity()).toBe(true);
  });

  it("toggles password visibility with an accessible pressed state", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(passwordInput).toHaveAttribute("type", "text");
    const hideButton = screen.getByRole("button", { name: "Hide password" });
    expect(hideButton).toHaveAttribute("aria-pressed", "true");

    await user.click(hideButton);

    expect(passwordInput).toHaveAttribute("type", "password");
    expect(
      screen.getByRole("button", { name: "Show password" })
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("switches between login and registration modes", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Register" }));

    expect(
      screen.getByRole("heading", { level: 2, name: "Create your account" })
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toBeRequired();
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "autocomplete",
      "new-password"
    );
    expect(
      screen.queryByRole("link", { name: "Forgot password?" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create account" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      screen.getByRole("heading", { level: 2, name: "Welcome back!" })
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Forgot password?" })
    ).toBeInTheDocument();
  });

  it("shows a loading state and an accessible error when sign-in fails", async () => {
    const user = userEvent.setup();
    let resolveSignIn: ((value: { error: { message: string } }) => void) | null =
      null;

    authMocks.signInEmail.mockImplementation(
      () =>
        new Promise<{ error: { message: string } }>((resolve) => {
          resolveSignIn = resolve;
        })
    );

    render(<LoginPage />);

    await user.type(
      screen.getByLabelText("Email address"),
      "customer@example.com"
    );
    await user.type(screen.getByLabelText("Password"), "supersecret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(authMocks.signInEmail).toHaveBeenCalledWith({
      email: "customer@example.com",
      password: "supersecret",
    });

    const pendingButton = screen.getByRole("button", {
      name: "Please wait...",
    });
    expect(pendingButton).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Continue with Google" })
    ).toBeDisabled();

    await act(async () => {
      resolveSignIn?.({ error: { message: "Invalid email or password" } });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password"
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("registers a vendor and redirects to the role dashboard after verification", async () => {
    const user = userEvent.setup();
    const vendorUser: SessionUser = {
      id: "vendor-1",
      name: "Chef Mario",
      email: "chef@example.com",
      role: "vendor",
    };
    setSession(vendorUser);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: {
            user: {
              id: "vendor-1",
              email: "chef@example.com",
              role: "vendor",
            },
          },
        })
      )
    );

    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Register" }));
    await user.type(screen.getByLabelText("Full name"), "Chef Mario");
    await user.type(screen.getByLabelText("Email address"), "chef@example.com");
    await user.type(screen.getByLabelText("Password"), "supersecret");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(authMocks.signUpEmail).toHaveBeenCalledWith({
        name: "Chef Mario",
        email: "chef@example.com",
        password: "supersecret",
      })
    );

    expect(authMocks.token).toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(
      "http://api.pizzahub.test/api/auth/me",
      expect.objectContaining({
        headers: { Authorization: "Bearer test-jwt" },
      })
    );

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/dashboard/vendor")
    );
  });

  it("signs in and redirects an admin to the admin dashboard", async () => {
    const user = userEvent.setup();
    setSession({
      id: "admin-1",
      name: "Site Admin",
      email: "admin@example.com",
      role: "admin",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: {
            user: {
              id: "admin-1",
              email: "admin@example.com",
              role: "admin",
            },
          },
        })
      )
    );

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email address"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "supersecret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/dashboard/admin")
    );
  });

  it("starts Google OAuth with callback URLs and reports failures", async () => {
    const user = userEvent.setup();
    let resolveSocial:
      | ((value: { error: { message: string } }) => void)
      | null = null;

    authMocks.signInSocial.mockImplementation(
      () =>
        new Promise<{ error: { message: string } }>((resolve) => {
          resolveSocial = resolve;
        })
    );

    render(<LoginPage />);

    await user.click(
      screen.getByRole("button", { name: "Continue with Google" })
    );

    expect(authMocks.signInSocial).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/login?oauth=google",
      errorCallbackURL: "/login?oauth=google&oauth_error=1",
    });

    expect(
      screen.getByRole("button", { name: "Connecting to Google..." })
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();

    await act(async () => {
      resolveSocial?.({ error: { message: "Google sign-in is unavailable" } });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Google sign-in is unavailable"
    );
    expect(
      screen.getByRole("button", { name: "Continue with Google" })
    ).toBeEnabled();
  });

  it("shows an accessible alert when Google OAuth returns an error", async () => {
    navigation.searchParams = new URLSearchParams(
      "oauth=google&error=access_denied&error_description=Access%20denied"
    );

    render(<LoginPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Access denied"
    );
  });
});

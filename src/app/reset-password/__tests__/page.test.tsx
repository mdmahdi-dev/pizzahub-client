import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ResetPasswordPage from "@/app/reset-password/page";

const authMocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    resetPassword: authMocks.resetPassword,
  },
}));

const navigation = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => navigation.searchParams,
}));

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

async function fillMatchingPasswords(
  user: ReturnType<typeof userEvent.setup>,
  password = "supersecret"
) {
  const newPassword = screen.getByLabelText("New password");
  const confirmPassword = screen.getByLabelText("Confirm password");

  await user.type(newPassword, password);
  await user.type(confirmPassword, password);
}

beforeEach(() => {
  navigation.searchParams = new URLSearchParams("token=reset-token-123");
  authMocks.resetPassword.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ResetPasswordPage", () => {
  it("shows an accessible missing-token state with recovery links", () => {
    navigation.searchParams = new URLSearchParams();
    render(<ResetPasswordPage />);

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Reset link unavailable",
      })
    ).toBeInTheDocument();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This password reset link is missing its token. Please request a new one."
    );
    expect(
      screen.getByRole("link", { name: "Request a new reset link" })
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: "Back to login" })
    ).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("shows an accessible invalid-token state when the URL contains an error", () => {
    navigation.searchParams = new URLSearchParams(
      "token=expired-token&error=INVALID_TOKEN"
    );
    render(<ResetPasswordPage />);

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Reset link unavailable",
      })
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This password reset link is invalid or has expired. Please request a new one."
    );
    expect(
      screen.getByRole("link", { name: "Request a new reset link" })
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: "Back to login" })
    ).toHaveAttribute("href", "/login");
  });

  it("renders labelled password fields and toggles each visibility control", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordPage />);

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Choose a new password",
      })
    ).toBeInTheDocument();

    const newPassword = screen.getByLabelText("New password");
    const confirmPassword = screen.getByLabelText("Confirm password");

    expect(newPassword).toBeRequired();
    expect(newPassword).toHaveAttribute("type", "password");
    expect(newPassword).toHaveAttribute("minlength", "8");
    expect(newPassword).toHaveAttribute("autocomplete", "new-password");
    expect(confirmPassword).toBeRequired();
    expect(confirmPassword).toHaveAttribute("type", "password");
    expect(confirmPassword).toHaveAttribute("minlength", "8");
    expect(confirmPassword).toHaveAttribute("autocomplete", "new-password");

    const showNew = screen.getByRole("button", {
      name: "Show new password",
    });
    const showConfirm = screen.getByRole("button", {
      name: "Show confirm password",
    });
    expect(showNew).toHaveAttribute("aria-pressed", "false");
    expect(showConfirm).toHaveAttribute("aria-pressed", "false");

    await user.click(showNew);
    expect(newPassword).toHaveAttribute("type", "text");
    expect(confirmPassword).toHaveAttribute("type", "password");
    expect(
      screen.getByRole("button", { name: "Hide new password" })
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(showConfirm);
    expect(confirmPassword).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Hide confirm password" })
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(
      screen.getByRole("button", { name: "Hide new password" })
    );
    await user.click(
      screen.getByRole("button", { name: "Hide confirm password" })
    );

    expect(newPassword).toHaveAttribute("type", "password");
    expect(confirmPassword).toHaveAttribute("type", "password");
    expect(
      screen.getByRole("button", { name: "Show new password" })
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Show confirm password" })
    ).toHaveAttribute("aria-pressed", "false");

    expect(
      screen.getByRole("button", { name: "Reset password" })
    ).toBeEnabled();
    expect(
      screen.getByRole("link", { name: "Back to login" })
    ).toHaveAttribute("href", "/login");
  });

  it("validates password length and matching confirmation without calling auth", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordPage />);

    const newPassword = screen.getByLabelText("New password");
    const confirmPassword = screen.getByLabelText("Confirm password");

    await user.type(newPassword, "short");
    await user.type(confirmPassword, "short");
    await user.click(
      screen.getByRole("button", { name: "Reset password" })
    );

    const lengthAlert = screen.getByRole("alert");
    expect(lengthAlert).toHaveTextContent(
      "Password must be at least 8 characters long."
    );
    expect(lengthAlert).toHaveAttribute("id", "reset-password-error");
    expect(newPassword).toHaveAttribute("aria-invalid", "true");
    expect(confirmPassword).toHaveAttribute("aria-invalid", "true");
    expect(newPassword).toHaveAttribute(
      "aria-describedby",
      "reset-password-error"
    );
    expect(confirmPassword).toHaveAttribute(
      "aria-describedby",
      "reset-password-error"
    );
    expect(authMocks.resetPassword).not.toHaveBeenCalled();

    await user.clear(newPassword);
    await user.type(newPassword, "supersecret");
    await user.clear(confirmPassword);
    await user.type(confirmPassword, "differentpass");
    await user.click(
      screen.getByRole("button", { name: "Reset password" })
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Passwords do not match."
      )
    );
    expect(newPassword).toHaveAttribute("aria-invalid", "true");
    expect(authMocks.resetPassword).not.toHaveBeenCalled();
  });

  it("shows a loading state and the success screen after resetting the password", async () => {
    const user = userEvent.setup();
    const pending = deferred<{ error: null }>();
    authMocks.resetPassword.mockReturnValue(pending.promise);

    render(<ResetPasswordPage />);
    await fillMatchingPasswords(user);

    await user.click(
      screen.getByRole("button", { name: "Reset password" })
    );

    expect(authMocks.resetPassword).toHaveBeenCalledWith({
      newPassword: "supersecret",
      token: "reset-token-123",
    });

    const pendingButton = screen.getByRole("button", {
      name: "Updating password...",
    });
    expect(pendingButton).toBeDisabled();

    await act(async () => {
      pending.resolve({ error: null });
    });

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Password updated",
      })
    ).toBeInTheDocument();

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      "Your password has been reset successfully. You can now sign in with your new password."
    );
    expect(status).toHaveAttribute("aria-live", "polite");

    const loginLink = screen.getByRole("link", { name: "Back to login" });
    expect(loginLink).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset password" })
    ).not.toBeInTheDocument();
  });

  it("maps an expired reset token error to a friendly message", async () => {
    const user = userEvent.setup();
    authMocks.resetPassword.mockResolvedValue({
      error: {
        code: "INVALID_TOKEN",
        message: "Token is invalid",
      },
    });

    render(<ResetPasswordPage />);
    await fillMatchingPasswords(user);
    await user.click(
      screen.getByRole("button", { name: "Reset password" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This password reset link is invalid or has expired. Please request a new one."
    );
    expect(
      screen.getByRole("button", { name: "Reset password" })
    ).toBeEnabled();
  });

  it("shows the server error message for other reset failures", async () => {
    const user = userEvent.setup();
    authMocks.resetPassword.mockResolvedValue({
      error: {
        code: "UNKNOWN",
        message: "Password reset is temporarily unavailable",
      },
    });

    render(<ResetPasswordPage />);
    await fillMatchingPasswords(user);
    await user.click(
      screen.getByRole("button", { name: "Reset password" })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Password reset is temporarily unavailable"
    );
    expect(screen.getByLabelText("New password")).toHaveValue(
      "supersecret"
    );
  });
});

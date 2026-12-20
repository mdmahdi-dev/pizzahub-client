import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "@/app/forgot-password/page";

const authMocks = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    requestPasswordReset: authMocks.requestPasswordReset,
  },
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

beforeEach(() => {
  authMocks.requestPasswordReset.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ForgotPasswordPage", () => {
  it("renders the reset request form with accessible controls", () => {
    render(<ForgotPasswordPage />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "PizzaHub" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Forgot your password?",
      })
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email address");
    expect(emailInput).toBeRequired();
    expect(emailInput).toHaveAttribute("type", "email");
    expect(emailInput).toHaveAttribute("autocomplete", "email");
    expect(emailInput).toHaveValue("");
    expect(emailInput).not.toHaveAttribute("aria-invalid");

    expect(
      screen.getByRole("button", { name: "Send reset link" })
    ).toBeEnabled();

    const backLink = screen.getByRole("link", { name: "Back to login" });
    expect(backLink).toHaveAttribute("href", "/login");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("validates that an email address is entered before requesting a reset", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "   ");
    await user.click(
      screen.getByRole("button", { name: "Send reset link" })
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Please enter your email address.");
    expect(alert).toHaveAttribute("id", "forgot-password-error");
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(emailInput).toHaveAttribute(
      "aria-describedby",
      "forgot-password-error"
    );
    expect(authMocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("submits the trimmed email during a loading state and shows a generic success status", async () => {
    const user = userEvent.setup();
    const pending = deferred<{ error: null }>();
    authMocks.requestPasswordReset.mockReturnValue(pending.promise);

    render(<ForgotPasswordPage />);

    const emailInput = screen.getByLabelText(
      "Email address"
    ) as HTMLInputElement;
    await user.type(emailInput, "  customer@example.com  ");
    await user.click(
      screen.getByRole("button", { name: "Send reset link" })
    );

    expect(authMocks.requestPasswordReset).toHaveBeenCalledWith({
      email: "customer@example.com",
      redirectTo: `${window.location.origin}/reset-password`,
    });

    const pendingButton = screen.getByRole("button", {
      name: "Sending...",
    });
    expect(pendingButton).toBeDisabled();

    await act(async () => {
      pending.resolve({ error: null });
    });

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "If an account exists for that email address, we've sent a link to reset your password."
    );
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    expect(emailInput).toHaveValue("");
    expect(emailInput).not.toHaveAttribute("aria-invalid");
    expect(emailInput).not.toHaveAttribute("aria-describedby");
    expect(
      screen.getByRole("button", { name: "Send reset link" })
    ).toBeEnabled();
  });

  it("shows the API error message and re-enables the form", async () => {
    const user = userEvent.setup();
    authMocks.requestPasswordReset.mockResolvedValue({
      error: { message: "Email delivery is temporarily unavailable" },
    });

    render(<ForgotPasswordPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "customer@example.com");
    await user.click(
      screen.getByRole("button", { name: "Send reset link" })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Email delivery is temporarily unavailable"
    );
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("button", { name: "Send reset link" })
    ).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows a clear error when the reset request throws unexpectedly", async () => {
    const user = userEvent.setup();
    authMocks.requestPasswordReset.mockRejectedValue(
      new Error("Network request failed")
    );

    render(<ForgotPasswordPage />);

    await user.type(
      screen.getByLabelText("Email address"),
      "customer@example.com"
    );
    await user.click(
      screen.getByRole("button", { name: "Send reset link" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network request failed"
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Send reset link" })
      ).toBeEnabled()
    );
  });
});

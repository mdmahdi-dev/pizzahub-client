"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

type PasswordInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: string;
  placeholder: string;
  describedBy?: string;
  invalid?: boolean;
};

function PasswordInput({
  id,
  label,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
  placeholder,
  describedBy,
  invalid,
}: PasswordInputProps) {
  const toggleLabel = visible
    ? `Hide ${label.toLowerCase()}`
    : `Show ${label.toLowerCase()}`;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium">
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
          minLength={8}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 pr-12 outline-none transition focus:border-orange-500"
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 transition hover:text-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          {visible ? (
            // Hide password icon
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 3l18 18" />
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
              <path d="M9.9 5.2A11 11 0 0 1 12 5c5 0 8.3 4.2 9.5 7-.5 1.2-1.3 2.3-2.3 3.2" />
              <path d="M6.2 6.2C3.8 7.6 2.5 10 2 12c1.2 2.8 4.5 7 10 7 1 0 1.9-.2 2.8-.5" />
            </svg>
          ) : (
            // Show password icon
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}

function ResetPasswordForm() {
  const searchParams = useSearchParams();

  const token = searchParams.get("token")?.trim() ?? "";
  const tokenError = searchParams.get("error");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (response.error) {
        const message =
          response.error.code === "INVALID_TOKEN"
            ? "This password reset link is invalid or has expired. Please request a new one."
            : response.error.message ||
              "Could not reset your password. Please try again.";

        throw new Error(message);
      }

      setNewPassword("");
      setConfirmPassword("");
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setSuccess(true);
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!token || tokenError) {
    return (
      <>
        <h2 className="text-2xl font-bold">Reset link unavailable</h2>

        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
        >
          {tokenError
            ? "This password reset link is invalid or has expired. Please request a new one."
            : "This password reset link is missing its token. Please request a new one."}
        </p>

        <Link
          href="/forgot-password"
          className="mt-7 block w-full rounded-lg bg-orange-500 px-4 py-3 text-center font-semibold text-white transition hover:bg-orange-600"
        >
          Request a new reset link
        </Link>

        <p className="mt-7 text-center text-sm text-stone-400">
          <Link
            href="/login"
            className="font-semibold text-orange-500 transition hover:text-orange-400"
          >
            Back to login
          </Link>
        </p>
      </>
    );
  }

  if (success) {
    return (
      <>
        <h2 className="text-2xl font-bold">Password updated</h2>

        <p
          role="status"
          aria-live="polite"
          className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400"
        >
          Your password has been reset successfully. You can now sign in
          with your new password.
        </p>

        <Link
          href="/login"
          className="mt-7 block w-full rounded-lg bg-orange-500 px-4 py-3 text-center font-semibold text-white transition hover:bg-orange-600"
        >
          Back to login
        </Link>
      </>
    );
  }

  return (
    <>
      <h2 className="text-2xl font-bold">Choose a new password</h2>

      <p className="mt-2 text-sm text-stone-400">
        Enter a new password for your PizzaHub account.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
        <PasswordInput
          id="new-password"
          label="New password"
          value={newPassword}
          onChange={setNewPassword}
          visible={showNewPassword}
          onToggle={() => setShowNewPassword((previous) => !previous)}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          describedBy={error ? "reset-password-error" : undefined}
          invalid={Boolean(error)}
        />

        <PasswordInput
          id="confirm-password"
          label="Confirm password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          visible={showConfirmPassword}
          onToggle={() => setShowConfirmPassword((previous) => !previous)}
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          describedBy={error ? "reset-password-error" : undefined}
          invalid={Boolean(error)}
        />

        {error && (
          <p
            id="reset-password-error"
            role="alert"
            className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Updating password..." : "Reset password"}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-stone-400">
        <Link
          href="/login"
          className="font-semibold text-orange-500 transition hover:text-orange-400"
        >
          Back to login
        </Link>
      </p>
    </>
  );
}

function ResetPasswordFallback() {
  return (
    <>
      <h2 className="text-2xl font-bold">Reset your password</h2>

      <p role="status" className="mt-4 text-sm text-stone-400">
        Loading your reset link...
      </p>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#11100e] px-4 py-12 text-white">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-black tracking-tight">
            Pizza<span className="text-orange-500">Hub</span>
          </h1>

          <p className="mt-3 text-sm text-stone-400">
            Fresh pizza. Happy moments. Delivered to you.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#1b1916] p-7 shadow-2xl sm:p-9">
          <Suspense fallback={<ResetPasswordFallback />}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

const GENERIC_SUCCESS_MESSAGE =
  "If an account exists for that email address, we've sent a link to reset your password. Please check your inbox and spam folder. The link expires in one hour.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);

    try {
      // The reset email always returns to this application's reset page.
      const redirectTo = new URL(
        "/reset-password",
        window.location.origin
      ).toString();

      const response = await authClient.requestPasswordReset({
        email: trimmedEmail,
        redirectTo,
      });

      if (response.error) {
        throw new Error(
          response.error.message ||
            "Could not request a password reset. Please try again."
        );
      }

      // Keep the response generic so account existence is never revealed.
      setSuccess(GENERIC_SUCCESS_MESSAGE);
      setEmail("");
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
          <h2 className="text-2xl font-bold">Forgot your password?</h2>

          <p className="mt-2 text-sm text-stone-400">
            Enter your email address and we&apos;ll send you a link to
            choose a new password.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium"
              >
                Email address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "forgot-password-error" : undefined}
                className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 outline-none transition focus:border-orange-500"
              />
            </div>

            {error && (
              <p
                id="forgot-password-error"
                role="alert"
                className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
              >
                {error}
              </p>
            )}

            {success && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400"
              >
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-stone-400">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-semibold text-orange-500 transition hover:text-orange-400"
            >
              Back to login
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

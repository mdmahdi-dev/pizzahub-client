
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

type AuthMode = "login" | "register";

type ApiResponse = {
  success: boolean;
  message: string;
  data?: {
    user?: {
      id: string;
      email: string;
      role: string;
    };
  };
};

export default function LoginPage() {
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      // Register or sign in using Better Auth.
      const authResponse =
        mode === "register"
          ? await authClient.signUp.email({
            name,
            email,
            password,
          })
          : await authClient.signIn.email({
            email,
            password,
          });

      if (authResponse.error) {
        throw new Error(authResponse.error.message);
      }

      // Retrieve JWT for the Express backend.
      const tokenResponse = await authClient.token();

      if (tokenResponse.error || !tokenResponse.data?.token) {
        throw new Error(
          tokenResponse.error?.message ||
          "Could not retrieve authentication token."
        );
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL;

      if (!apiUrl) {
        throw new Error("Backend API URL is not configured.");
      }

      // Verify the JWT with Express.
      const response = await fetch(`${apiUrl}/api/auth/me`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenResponse.data.token}`,
        },
      });

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Backend authentication failed."
        );
      }

      // Authentication successful. Navigate to dashboard.
      const role = result.data?.user?.role;

      router.push(
        role === "vendor"
          ? "/dashboard/vendor"
          : role === "admin"
            ? "/dashboard/admin/menu"
            : "/dashboard"
      );
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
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
          <h2 className="text-2xl font-bold">
            {mode === "login"
              ? "Welcome back!"
              : "Create your account"}
          </h2>

          <p className="mt-2 text-sm text-stone-400">
            {mode === "login"
              ? "Sign in to continue to PizzaHub."
              : "Join PizzaHub and discover your favorite pizzas."}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="name"
                  className="mb-2 block text-sm font-medium"
                >
                  Full name
                </label>

                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  autoComplete="name"
                  placeholder="Your name"
                  className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 outline-none transition focus:border-orange-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium"
              >
                Email address
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 outline-none transition focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                autoComplete={
                  mode === "login"
                    ? "current-password"
                    : "new-password"
                }
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 outline-none transition focus:border-orange-500"
              />
            </div>

            {error && (
              <p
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
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-stone-400">
            {mode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setMode(
                  mode === "login" ? "register" : "login"
                );
                setError("");
              }}
              className="ml-2 font-semibold text-orange-500 hover:text-orange-400"
            >
              {mode === "login" ? "Register" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}

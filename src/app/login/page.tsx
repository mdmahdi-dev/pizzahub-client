
"use client";

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/dashboard-route";
import { API_URL } from "@/lib/api-config";

type AuthMode = "login" | "register";

type VerifiedBackendUser = {
  id: string;
  email: string;
  role: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data?: {
    user?: Partial<VerifiedBackendUser>;
  };
};

async function verifyBackendSession(): Promise<VerifiedBackendUser> {
  // Retrieve JWT for the Express backend.
  const tokenResponse = await authClient.token();

  if (tokenResponse.error || !tokenResponse.data?.token) {
    throw new Error(
      tokenResponse.error?.message ||
        "Could not retrieve authentication token."
    );
  }

  // Verify the JWT with Express.
  const response = await fetch(`${API_URL}/api/auth/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${tokenResponse.data.token}`,
    },
  });

  let result: ApiResponse | null = null;

  try {
    result = (await response.json()) as ApiResponse;
  } catch {
    result = null;
  }

  if (!response.ok || !result?.success) {
    throw new Error(result?.message || "Backend authentication failed.");
  }

  const user = result.data?.user;

  if (
    !user ||
    typeof user.id !== "string" ||
    typeof user.email !== "string" ||
    typeof user.role !== "string" ||
    !user.id ||
    !user.email ||
    !user.role
  ) {
    throw new Error("Backend authentication response was incomplete.");
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
  };
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthProvider = searchParams.get("oauth");
  const oauthError = searchParams.get("error");
  const oauthErrorDescription = searchParams.get("error_description");
  const oauthHandled = useRef(false);
  const sessionRefreshRequested = useRef(false);
  const redirecting = useRef(false);

  // Subscribe to Better Auth's shared session store so it stays mounted
  // and can be refreshed before protected dashboard navigation.
  const {
    data: clientSession,
    isPending: sessionPending,
    isRefetching: sessionRefetching,
    refetch: refetchSession,
  } = authClient.useSession();

  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(
    oauthProvider === "google" && !oauthError
  );
  const [pendingRedirect, setPendingRedirect] =
    useState<VerifiedBackendUser | null>(null);

  // Wait for a confirmed Better Auth session that matches the backend
  // verified account before navigating to a protected dashboard. This
  // prevents stale unauthenticated session snapshots from bouncing the
  // user back to /login on the first attempt.
  useEffect(() => {
    if (!pendingRedirect || redirecting.current) return;

    if (sessionPending || sessionRefetching) return;

    const sessionUser = clientSession?.user ?? null;
    const matchesVerifiedAccount =
      sessionUser !== null &&
      (sessionUser.id === pendingRedirect.id ||
        (typeof sessionUser.email === "string" &&
          sessionUser.email.toLowerCase() ===
            pendingRedirect.email.toLowerCase()));

    if (matchesVerifiedAccount) {
      redirecting.current = true;
      router.replace(getDashboardPath(pendingRedirect.role));
      return;
    }

    if (!sessionRefreshRequested.current) {
      sessionRefreshRequested.current = true;
      void refetchSession();
      return;
    }

    // A fresh session check still does not match the verified account.
    sessionRefreshRequested.current = false;
    redirecting.current = false;
    setPendingRedirect(null);
    setError("Your session could not be confirmed. Please sign in again.");
    setLoading(false);
    setGoogleLoading(false);
  }, [
    pendingRedirect,
    sessionPending,
    sessionRefetching,
    clientSession,
    refetchSession,
    router,
  ]);

  useEffect(() => {
    if (oauthProvider !== "google" || oauthHandled.current) {
      return;
    }

    oauthHandled.current = true;

    const completeGoogleSignIn = async () => {
      setError("");

      if (oauthError) {
        setGoogleLoading(false);
        setError(
          oauthErrorDescription ||
            "Google sign-in was cancelled or could not be completed. Please try again."
        );
        return;
      }

      setGoogleLoading(true);

      try {
        const verifiedUser = await verifyBackendSession();

        sessionRefreshRequested.current = false;
        redirecting.current = false;
        setPendingRedirect(verifiedUser);
      } catch (error: unknown) {
        setError(
          error instanceof Error
            ? error.message
            : "Google sign-in could not be verified. Please try again."
        );
        setGoogleLoading(false);
      }
    };

    completeGoogleSignIn();
  }, [oauthProvider, oauthError, oauthErrorDescription]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading || googleLoading) return;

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

      const verifiedUser = await verifyBackendSession();

      // The redirect effect waits for Better Auth's client session store
      // to confirm this account before navigating.
      sessionRefreshRequested.current = false;
      redirecting.current = false;
      setPendingRedirect(verifiedUser);
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setGoogleLoading(true);

    try {
      const callbackUrl = new URL("/login", window.location.origin);
      callbackUrl.searchParams.set("oauth", "google");

      const errorCallbackUrl = new URL("/login", window.location.origin);
      errorCallbackUrl.searchParams.set("oauth", "google");
      errorCallbackUrl.searchParams.set("oauth_error", "1");

      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${callbackUrl.pathname}${callbackUrl.search}`,
        errorCallbackURL: `${errorCallbackUrl.pathname}${errorCallbackUrl.search}`,
      });

      if (result.error) {
        throw new Error(
          result.error.message || "Could not start Google sign-in."
        );
      }
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not start Google sign-in. Please try again."
      );
      setGoogleLoading(false);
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

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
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
                  className="w-full rounded-lg border border-white/10 bg-[#11100e] px-4 py-3 pr-12 outline-none transition focus:border-orange-500"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  title={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 transition hover:text-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {showPassword ? (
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

            {mode === "login" && (
              <div className="-mt-2 text-right">
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-orange-500 transition hover:text-orange-400"
                >
                  Forgot password?
                </Link>
              </div>
            )}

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
              disabled={loading || googleLoading}
              className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-white/10" />
            <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
              or
            </span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || googleLoading}
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#11100e] px-4 py-3 font-semibold text-white transition hover:border-orange-500/60 hover:bg-[#15110e] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              width="20"
              height="20"
              aria-hidden="true"
            >
              <path
                fill="#FFC107"
                d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
              />
              <path
                fill="#FF3D00"
                d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
              />
              <path
                fill="#4CAF50"
                d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
              />
              <path
                fill="#1976D2"
                d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
              />
            </svg>

            {googleLoading ? "Connecting to Google..." : "Continue with Google"}
          </button>

          <p className="mt-7 text-center text-sm text-stone-400">
            {mode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
                setShowPassword(false);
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

function LoginPageFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#11100e] px-4 py-12 text-white">
      <p role="status" className="text-sm text-stone-400">
        Loading sign in...
      </p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}

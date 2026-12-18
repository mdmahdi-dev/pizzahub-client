"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;
const MAX_SEARCH_LENGTH = 100;

type RoleFilter = "all" | "customer" | "vendor" | "admin";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  businessName?: string | null;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: string | null;
  isBlocked?: boolean;
  blockedAt?: string | null;
  blockedBy?: string | null;
  createdAt?: string | null;
};

type AccessAction = "block" | "unblock";

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type UsersResponse = {
  success: boolean;
  message?: string;
  results?: number;
  pagination?: Partial<Pagination>;
  data?: AdminUser[];
};

type UserResponse = {
  success: boolean;
  message?: string;
  data?: AdminUser;
};

type AccessActionResponse = {
  success: boolean;
  message?: string;
  data?: AdminUser;
};

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "customer", label: "Customer" },
  { value: "vendor", label: "Vendor" },
  { value: "admin", label: "Admin" },
];

const ROLE_STYLES: Record<string, string> = {
  customer: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  vendor: "border-orange-400/30 bg-orange-400/10 text-orange-300",
  admin: "border-purple-400/30 bg-purple-400/10 text-purple-300",
  unknown: "border-white/15 bg-white/5 text-stone-300",
};

const ROLE_LABELS: Record<string, string> = {
  customer: "Customer",
  vendor: "Vendor",
  admin: "Admin",
  unknown: "Unknown role",
};

async function getAuthToken() {
  const tokenResponse = await authClient.token();

  if (tokenResponse.error || !tokenResponse.data?.token) {
    throw new Error(
      tokenResponse.error?.message ||
        "Authentication token could not be retrieved."
    );
  }

  return tokenResponse.data.token;
}

function getRoleKey(role?: string | null) {
  const normalized = role?.toLowerCase();

  return normalized && normalized in ROLE_STYLES
    ? normalized
    : "unknown";
}

function formatLabel(value?: string | null) {
  if (!value) return "";

  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getAccessActionError(
  status: number,
  action: AccessAction,
  result: AccessActionResponse | null
) {
  if (result?.message) {
    return result.message;
  }

  switch (status) {
    case 400:
      return "Invalid request. Please check the user and try again.";
    case 401:
    case 403:
      return "You are not authorized to change this user's access. Please sign in again.";
    case 404:
      return "User not found. The user list has been refreshed.";
    case 409:
      return action === "block"
        ? "This user cannot be blocked because they are the last active administrator."
        : "This user's access could not be changed.";
    default:
      return action === "block"
        ? "Could not block this user."
        : "Could not unblock this user.";
  }
}

export default function AdminUsersPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailUser, setDetailUser] = useState<AdminUser | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  const [pendingAction, setPendingAction] = useState<{
    user: AdminUser;
    type: AccessAction;
  } | null>(null);
  const [acting, setActing] = useState<{
    id: string;
    type: AccessAction;
  } | null>(null);
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");

  const actionLoading = acting !== null;

  const isAdmin = session?.user.role === "admin";

  const currentUserId = session?.user.id;
  const currentUserEmail = session?.user.email?.toLowerCase();

  const isCurrentUser = (user: AdminUser) =>
    Boolean(currentUserId && currentUserId === user.id) ||
    Boolean(
      currentUserEmail &&
        user.email &&
        currentUserEmail === user.email.toLowerCase()
    );

  // Protect this page: only authenticated admins can access it.
  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (session.user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [isPending, session, router]);

  // Debounce typing so the backend is not queried on every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = searchInput.trim();

      if (trimmed === search) return;

      setSearch(trimmed);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  // Load users for the current page, search term and role filter.
  useEffect(() => {
    if (isPending || !isAdmin) return;

    const controller = new AbortController();

    const loadUsers = async () => {
      try {
        setLoading(true);
        setError("");
        setUnauthorized(false);

        const token = await getAuthToken();

        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (search) {
          params.set("search", search);
        }

        if (role !== "all") {
          params.set("role", role);
        }

        const response = await fetch(
          `${API_URL}/api/admin/users?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          }
        );

        let result: UsersResponse | null = null;

        try {
          result = (await response.json()) as UsersResponse;
        } catch {
          result = null;
        }

        if (response.status === 401 || response.status === 403) {
          setUnauthorized(true);

          throw new Error(
            result?.message ||
              "Your account is not authorized to view users."
          );
        }

        if (
          !response.ok ||
          !result?.success ||
          !Array.isArray(result.data)
        ) {
          throw new Error(result?.message || "Could not load users.");
        }

        const responsePage = result.pagination;
        const limit = responsePage?.limit ?? PAGE_SIZE;
        const total = responsePage?.total ?? result.data.length;
        const totalPages =
          responsePage?.totalPages ??
          (total === 0 ? 0 : Math.ceil(total / limit));

        setUsers(result.data);
        setPagination({
          page: responsePage?.page ?? page,
          limit,
          total,
          totalPages,
        });
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading users."
        );

        setUsers([]);
        setPagination(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadUsers();

    return () => controller.abort();
  }, [isPending, isAdmin, page, role, search, reloadKey]);

  // Load the selected user's details from the dedicated endpoint.
  useEffect(() => {
    if (!detailId || isPending || !isAdmin) return;

    const controller = new AbortController();

    const loadUserDetails = async () => {
      try {
        setDetailLoading(true);
        setDetailError("");
        setDetailUser(null);

        const token = await getAuthToken();

        const response = await fetch(
          `${API_URL}/api/admin/users/${detailId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          }
        );

        let result: UserResponse | null = null;

        try {
          result = (await response.json()) as UserResponse;
        } catch {
          result = null;
        }

        if (
          !response.ok ||
          !result?.success ||
          !result.data
        ) {
          throw new Error(
            result?.message || "Could not load this user's details."
          );
        }

        setDetailUser(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setDetailError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading this user."
        );
      } finally {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      }
    };

    loadUserDetails();

    return () => controller.abort();
  }, [detailId, detailReloadKey, isPending, isAdmin]);

  // Close the dialog with Escape and keep the page behind it fixed.
  useEffect(() => {
    if (!detailId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetailId(null);
      }
    };

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [detailId]);

  // The block/unblock confirmation uses the same accessible dialog
  // behavior as the user details dialog.
  useEffect(() => {
    if (!pendingAction) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !actionLoading) {
        setPendingAction(null);
        setActionError("");
      }
    };

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pendingAction, actionLoading]);

  const hasFilters = Boolean(search) || role !== "all";
  const total = pagination?.total ?? 0;
  const currentPage = pagination?.page ?? page;
  const totalPages = pagination?.totalPages ?? 0;
  const rangeStart =
    total === 0 ? 0 : (currentPage - 1) * (pagination?.limit ?? PAGE_SIZE) + 1;
  const rangeEnd = Math.min(
    currentPage * (pagination?.limit ?? PAGE_SIZE),
    total
  );

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmed = searchInput.trim();

    if (trimmed !== search) {
      setSearch(trimmed);
    }

    setSuccess("");
    setActionError("");
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setSearch("");
    setSuccess("");
    setActionError("");
    setPage(1);
  };

  const handleRoleChange = (nextRole: RoleFilter) => {
    if (nextRole === role) return;

    setRole(nextRole);
    setSuccess("");
    setActionError("");
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setRole("all");
    setSuccess("");
    setActionError("");
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1) return;

    if (totalPages > 0 && nextPage > totalPages) return;

    setSuccess("");
    setActionError("");
    setPage(nextPage);
  };

  const handleOpenDetails = (user: AdminUser) => {
    if (!user.id) {
      setError("This user is missing their database ID.");
      return;
    }

    setDetailId(user.id);
    setDetailUser(null);
    setDetailError("");
  };

  const handleCloseDetails = () => {
    setDetailId(null);
    setDetailUser(null);
    setDetailError("");
  };

  const handleRequestAccessChange = (
    user: AdminUser,
    type: AccessAction
  ) => {
    if (!user.id) {
      setActionError("This user is missing their database ID.");
      setSuccess("");
      return;
    }

    if (type === "block" && isCurrentUser(user)) {
      setActionError("You cannot block your own administrator account.");
      setSuccess("");
      return;
    }

    setPendingAction({ user, type });
    setActionError("");
    setSuccess("");
  };

  const handleCloseAccessDialog = () => {
    if (actionLoading) return;

    setPendingAction(null);
    setActionError("");
  };

  const handleConfirmAccessChange = async () => {
    if (!pendingAction || actionLoading) return;

    const { user, type } = pendingAction;

    if (!user.id) {
      setActionError("This user is missing their database ID.");
      return;
    }

    // The backend is the final authority, but this keeps the UI from
    // accidentally attempting a self-block.
    if (type === "block" && isCurrentUser(user)) {
      setActionError("You cannot block your own administrator account.");
      return;
    }

    setActing({ id: user.id, type });
    setActionError("");
    setSuccess("");

    try {
      const token = await getAuthToken();

      const response = await fetch(
        `${API_URL}/api/admin/users/${encodeURIComponent(user.id)}/${type}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      let result: AccessActionResponse | null = null;

      try {
        result = (await response.json()) as AccessActionResponse;
      } catch {
        result = null;
      }

      if (!response.ok || !result?.success) {
        if (response.status === 404) {
          // The user may have been removed since the list was loaded.
          setReloadKey((key) => key + 1);
        }

        throw new Error(
          getAccessActionError(response.status, type, result)
        );
      }

      const updatedUser = result.data;
      const nextBlocked = type === "block";

      // Update the visible user immediately, then refresh from the API.
      setUsers((currentUsers) =>
        currentUsers.map((item) =>
          item.id === user.id
            ? {
                ...item,
                ...(updatedUser ?? {}),
                isBlocked: nextBlocked,
              }
            : item
        )
      );

      setDetailUser((currentDetail) =>
        currentDetail && currentDetail.id === user.id
          ? {
              ...currentDetail,
              ...(updatedUser ?? {}),
              isBlocked: nextBlocked,
            }
          : currentDetail
      );

      setSuccess(
        result.message ||
          `User ${
            type === "block" ? "blocked" : "unblocked"
          } successfully.`
      );

      setPendingAction(null);
      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : `Something went wrong while trying to ${type} this user.`
      );
    } finally {
      setActing(null);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#15110e] text-white">
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading admin users...
        </motion.p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#15110e] text-white">
      {/* Header */}
      <motion.header
        className="border-b border-white/10 bg-[#1b1612]"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" className="text-2xl font-black">
            Pizza<span className="text-orange-500">Hub</span>
            <span className="ml-2 text-sm font-medium text-stone-500">
              Admin
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/dashboard/admin"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Overview
            </Link>

            <Link
              href="/dashboard/admin/menu"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Menu approvals
            </Link>

            <Link
              href="/dashboard/admin/users"
              aria-current="page"
              className="text-sm font-semibold text-orange-400"
            >
              Users
            </Link>

            <Link
              href="/dashboard/admin/transactions"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Transactions
            </Link>

            <Link
              href="/menu"
              className="text-sm text-stone-300 transition hover:text-orange-400"
            >
              Browse menu
            </Link>

            <button
              onClick={handleSignOut}
              className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold transition hover:border-orange-400 hover:text-orange-400"
            >
              Sign out
            </button>
          </div>
        </div>
      </motion.header>

      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
        {/* Page heading */}
        <motion.section
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
        >
          <motion.p
            variants={fadeUpVariants}
            className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400"
          >
            Admin workspace
          </motion.p>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-3 text-3xl font-black sm:text-4xl"
          >
            Users
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-3 max-w-2xl text-sm leading-6 text-stone-400"
          >
            Browse every PizzaHub account, review roles and access
            status, and open a user for more details.
          </motion.p>
        </motion.section>

        {/* Search and role filters */}
        <motion.section
          aria-label="Search and filter users"
          className="mt-8 rounded-2xl border border-white/10 bg-[#1e1915] p-5 sm:p-6"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT }}
        >
          <form
            role="search"
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="flex-1">
              <label
                htmlFor="user-search"
                className="mb-2 block text-sm font-semibold"
              >
                Search users
              </label>

              <input
                id="user-search"
                type="search"
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                maxLength={MAX_SEARCH_LENGTH}
                placeholder="Search by name or email"
                className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500"
              />
            </div>

            <div className="flex items-end gap-3">
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-stone-300 transition hover:border-orange-400 hover:text-orange-400"
                >
                  Clear
                </button>
              )}

              <button
                type="submit"
                className="rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Search
              </button>
            </div>
          </form>

          <div className="mt-6">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Filter by role
            </p>

            <div
              role="group"
              aria-label="Filter users by role"
              className="mt-3 flex flex-wrap gap-2"
            >
              {ROLE_FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleRoleChange(option.value)}
                  aria-pressed={role === option.value}
                  className={
                    role === option.value
                      ? "rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition"
                      : "rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-300 transition hover:border-orange-400 hover:text-orange-400"
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </motion.section>

        {/* Access action feedback */}
        {success && (
          <div
            role="status"
            className="mt-6 rounded-xl border border-green-400/20 bg-green-400/10 p-4 text-sm text-green-300"
          >
            {success}
          </div>
        )}

        {actionError && !pendingAction && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
          >
            {actionError}
          </div>
        )}

        {/* User count */}
        {!loading && !error && users.length > 0 && (
          <p role="status" className="mt-8 text-sm text-stone-400">
            {total} {total === 1 ? "user" : "users"} found
          </p>
        )}

        {/* Loading */}
        {loading && (
          <div className="mt-8">
            <p role="status" className="text-sm text-stone-400">
              Loading users...
            </p>

            <div className="mt-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#211a15] p-5"
                >
                  <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-white/[0.06]" />

                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
                  </div>

                  <div className="hidden h-6 w-20 animate-pulse rounded-full bg-white/[0.05] sm:block" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-12 text-center"
          >
            <div className="text-4xl">
              {unauthorized ? "🔒" : "⚠️"}
            </div>

            <h2 className="mt-4 text-xl font-bold">
              {unauthorized
                ? "Administrator access required"
                : "We couldn't load users"}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {error}
            </p>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                onClick={() => setReloadKey((key) => key + 1)}
                className="rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Try again
              </button>

              {unauthorized && (
                <Link
                  href="/login"
                  className="rounded-full border border-white/15 px-6 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
                >
                  Sign in again
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && users.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center">
            <span className="text-6xl">👥</span>

            <h2 className="mt-5 text-2xl font-bold">
              {hasFilters
                ? "No users match your filters"
                : "No users found"}
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
              {hasFilters
                ? "Try a different name or email, or clear the role filter to see every account."
                : "There are no user accounts in the database yet."}
            </p>

            {hasFilters && (
              <button
                onClick={handleResetFilters}
                className="mt-7 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Users table (desktop) */}
        {!loading && !error && users.length > 0 && (
          <>
            <div className="mt-5 hidden overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15] lg:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <caption className="sr-only">
                    PizzaHub user accounts
                  </caption>

                  <thead className="border-b border-white/10 bg-white/[0.03] text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        User
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Role
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Business
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Plan
                      </th>
                      <th scope="col" className="px-5 py-4 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-4 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.06]">
                    {users.map((user) => {
                      const roleKey = getRoleKey(user.role);
                      const isBlocked = user.isBlocked === true;
                      const isSelf = isCurrentUser(user);
                      const isActing = acting?.id === user.id;
                      const actionType: AccessAction = isBlocked
                        ? "unblock"
                        : "block";
                      const isSelfBlock = isSelf && actionType === "block";

                      return (
                        <tr
                          key={user.id}
                          className="transition hover:bg-white/[0.03]"
                        >
                          <td className="px-5 py-4">
                            <p className="font-semibold text-stone-100">
                              {user.name || "Unnamed user"}
                              {isSelf && (
                                <span className="ml-2 rounded-full border border-orange-400/30 bg-orange-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 break-all text-xs text-stone-500">
                              {user.email || "No email"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${ROLE_STYLES[roleKey]}`}
                            >
                              {ROLE_LABELS[roleKey]}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-stone-300">
                            {user.businessName || "—"}
                          </td>

                          <td className="px-5 py-4 text-stone-300">
                            {formatLabel(user.subscriptionPlan) || "—"}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                                isBlocked
                                  ? "border-red-400/30 bg-red-400/10 text-red-300"
                                  : "border-green-400/30 bg-green-400/10 text-green-300"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-current"
                              />
                              {isBlocked ? "Blocked" : "Active"}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenDetails(user)}
                                className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
                              >
                                View details
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleRequestAccessChange(
                                    user,
                                    actionType
                                  )
                                }
                                disabled={actionLoading || isSelfBlock}
                                title={
                                  isSelfBlock
                                    ? "You cannot block your own administrator account."
                                    : undefined
                                }
                                aria-label={
                                  isSelfBlock
                                    ? "You cannot block your own administrator account"
                                    : `${actionType === "block" ? "Block" : "Unblock"} ${
                                        user.name || user.email
                                      }`
                                }
                                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                  actionType === "unblock"
                                    ? "border-green-400/30 text-green-300 hover:bg-green-500 hover:text-white"
                                    : "border-red-400/30 text-red-300 hover:bg-red-500 hover:text-white"
                                }`}
                              >
                                {isActing
                                  ? actionType === "block"
                                    ? "Blocking..."
                                    : "Unblocking..."
                                  : isSelfBlock
                                    ? "Your account"
                                    : actionType === "block"
                                      ? "Block"
                                      : "Unblock"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* User cards (mobile and tablet) */}
            <motion.div
              className="mt-5 grid gap-4 sm:grid-cols-2 lg:hidden"
              initial="hidden"
              animate="visible"
              variants={staggerContainerVariants}
            >
              {users.map((user) => {
                const roleKey = getRoleKey(user.role);
                const isBlocked = user.isBlocked === true;
                const isSelf = isCurrentUser(user);
                const isActing = acting?.id === user.id;
                const actionType: AccessAction = isBlocked
                  ? "unblock"
                  : "block";
                const isSelfBlock = isSelf && actionType === "block";

                return (
                  <motion.article
                    key={user.id}
                    variants={fadeUpVariants}
                    whileHover={{ y: -4 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#211a15] p-5 transition-colors hover:border-orange-400/30"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-lg font-bold">
                            {user.name || "Unnamed user"}
                          </h2>

                          {isSelf && (
                            <span className="shrink-0 rounded-full border border-orange-400/30 bg-orange-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                              You
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 break-all text-xs text-stone-500">
                          {user.email || "No email"}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${ROLE_STYLES[roleKey]}`}
                      >
                        {ROLE_LABELS[roleKey]}
                      </span>
                    </div>

                    <dl className="mt-4 space-y-2.5 border-t border-white/10 pt-4 text-sm">
                      {user.businessName && (
                        <div className="flex items-center justify-between gap-4">
                          <dt className="text-stone-500">Business</dt>
                          <dd className="text-right font-medium text-stone-200">
                            {user.businessName}
                          </dd>
                        </div>
                      )}

                      {user.subscriptionPlan && (
                        <div className="flex items-center justify-between gap-4">
                          <dt className="text-stone-500">Plan</dt>
                          <dd className="text-right font-medium text-stone-200">
                            {formatLabel(user.subscriptionPlan)}
                          </dd>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-stone-500">Status</dt>
                        <dd>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                              isBlocked
                                ? "border-red-400/30 bg-red-400/10 text-red-300"
                                : "border-green-400/30 bg-green-400/10 text-green-300"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-current"
                            />
                            {isBlocked ? "Blocked" : "Active"}
                          </span>
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDetails(user)}
                        className="w-full rounded-full border border-white/15 px-4 py-2.5 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400"
                      >
                        View details
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleRequestAccessChange(user, actionType)
                        }
                        disabled={actionLoading || isSelfBlock}
                        title={
                          isSelfBlock
                            ? "You cannot block your own administrator account."
                            : undefined
                        }
                        aria-label={
                          isSelfBlock
                            ? "You cannot block your own administrator account"
                            : `${actionType === "block" ? "Block" : "Unblock"} ${
                                user.name || user.email
                              }`
                        }
                        className={`w-full rounded-full border px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          actionType === "unblock"
                            ? "border-green-400/30 text-green-300 hover:bg-green-500 hover:text-white"
                            : "border-red-400/30 text-red-300 hover:bg-red-500 hover:text-white"
                        }`}
                      >
                        {isActing
                          ? actionType === "block"
                            ? "Blocking..."
                            : "Unblocking..."
                          : isSelfBlock
                            ? "Your account"
                            : actionType === "block"
                              ? "Block"
                              : "Unblock"}
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          </>
        )}

        {/* Pagination */}
        {!loading &&
          !error &&
          users.length > 0 &&
          pagination &&
          pagination.total > 0 && (
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#1e1915] px-5 py-4 sm:flex-row">
              <p className="text-sm text-stone-400">
                Showing{" "}
                <span className="font-semibold text-stone-200">
                  {rangeStart}–{rangeEnd}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-stone-200">
                  {pagination.total}
                </span>{" "}
                {pagination.total === 1 ? "user" : "users"} · Page{" "}
                <span className="font-semibold text-stone-200">
                  {currentPage}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-stone-200">
                  {Math.max(totalPages, currentPage)}
                </span>
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/15 disabled:hover:text-stone-200"
                >
                  Previous
                </button>

                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={
                    totalPages === 0 || currentPage >= totalPages
                  }
                  className="rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-orange-500"
                >
                  Next
                </button>
              </div>
            </div>
          )}
      </div>

      {/* User details dialog */}
      <AnimatePresence>
      {detailId && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="presentation"
          onClick={handleCloseDetails}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-details-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                  User details
                </p>

                <h2
                  id="user-details-title"
                  className="mt-3 truncate text-2xl font-black"
                >
                  {detailUser?.name ||
                    detailUser?.email ||
                    "Loading user..."}
                </h2>
              </div>

              <button
                type="button"
                onClick={handleCloseDetails}
                autoFocus
                aria-label="Close user details"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-lg text-stone-300 transition hover:border-orange-400 hover:text-orange-400"
              >
                ×
              </button>
            </div>

            {detailLoading && (
              <p
                role="status"
                className="mt-8 rounded-xl border border-white/10 bg-[#15110e] p-5 text-sm text-stone-400"
              >
                Loading user details...
              </p>
            )}

            {!detailLoading && detailError && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
              >
                <p>{detailError}</p>

                <button
                  type="button"
                  onClick={() =>
                    setDetailReloadKey((key) => key + 1)
                  }
                  className="mt-4 rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600"
                >
                  Try again
                </button>
              </div>
            )}

            {!detailLoading && !detailError && detailUser && (
              <div className="mt-6">
                <div className="flex flex-wrap gap-2">
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                      ROLE_STYLES[getRoleKey(detailUser.role)]
                    }`}
                  >
                    {ROLE_LABELS[getRoleKey(detailUser.role)]}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      detailUser.isBlocked === true
                        ? "border-red-400/30 bg-red-400/10 text-red-300"
                        : "border-green-400/30 bg-green-400/10 text-green-300"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {detailUser.isBlocked === true
                      ? "Blocked"
                      : "Active"}
                  </span>
                </div>

                <dl className="mt-6 space-y-4 border-t border-white/10 pt-5 text-sm">
                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                    <dt className="text-stone-500">Email</dt>
                    <dd className="break-all font-medium text-stone-200 sm:text-right">
                      {detailUser.email || "Not available"}
                    </dd>
                  </div>

                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                    <dt className="text-stone-500">Business name</dt>
                    <dd className="font-medium text-stone-200 sm:text-right">
                      {detailUser.businessName || "Not provided"}
                    </dd>
                  </div>

                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                    <dt className="text-stone-500">
                      Subscription plan
                    </dt>
                    <dd className="font-medium text-stone-200 sm:text-right">
                      {formatLabel(detailUser.subscriptionPlan) ||
                        "Not available"}
                    </dd>
                  </div>

                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                    <dt className="text-stone-500">
                      Subscription expires
                    </dt>
                    <dd className="font-medium text-stone-200 sm:text-right">
                      {formatDate(
                        detailUser.subscriptionExpiresAt
                      )}
                    </dd>
                  </div>

                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                    <dt className="text-stone-500">Joined</dt>
                    <dd className="font-medium text-stone-200 sm:text-right">
                      {formatDate(detailUser.createdAt)}
                    </dd>
                  </div>

                  {detailUser.isBlocked === true &&
                    detailUser.blockedAt && (
                      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-6">
                        <dt className="text-stone-500">Blocked on</dt>
                        <dd className="font-medium text-stone-200 sm:text-right">
                          {formatDate(detailUser.blockedAt)}
                        </dd>
                      </div>
                    )}
                </dl>

                <p className="mt-6 rounded-xl border border-white/10 bg-[#15110e] p-4 text-xs text-stone-500">
                  User ID
                  <span className="mt-1 block break-all font-mono text-stone-400">
                    {detailUser.id}
                  </span>
                </p>

                <p className="mt-4 text-xs leading-5 text-stone-500">
                  Blocked accounts cannot use protected PizzaHub features
                  until an administrator unblocks them.
                </p>

                <button
                  type="button"
                  onClick={handleCloseDetails}
                  className="mt-6 w-full rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
                >
                  Close
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Block / unblock confirmation dialog */}
      <AnimatePresence>
      {pendingAction && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="presentation"
          onClick={handleCloseAccessDialog}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-access-action-title"
            className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#1e1915] p-6 sm:p-8"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              {pendingAction.type === "block"
                ? "Block user"
                : "Unblock user"}
            </p>

            <h2
              id="user-access-action-title"
              className="mt-3 text-2xl font-black"
            >
              {pendingAction.type === "block" ? "Block" : "Unblock"}{" "}
              {pendingAction.user.name ||
                pendingAction.user.email ||
                "this user"}
              ?
            </h2>

            <p className="mt-1 break-all text-sm text-stone-500">
              {pendingAction.user.email || "No email address"}
            </p>

            <p className="mt-4 text-sm leading-6 text-stone-400">
              {pendingAction.type === "block"
                ? "This account will immediately lose access to protected PizzaHub features, including ordering, vendor tools, and admin access. Any existing session will be rejected on its next request."
                : "This account will regain access to protected PizzaHub features, including ordering, vendor tools, and admin access. Existing sessions will work again."}
            </p>

            {pendingAction.type === "block" &&
              getRoleKey(pendingAction.user.role) === "admin" && (
                <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-xs leading-5 text-amber-200">
                  Administrator access will be revoked. The backend
                  will refuse this action if this is the last active
                  administrator.
                </p>
              )}

            {actionError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
              >
                {actionError}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleCloseAccessDialog}
                disabled={actionLoading}
                autoFocus
                className="flex-1 rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-stone-200 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmAccessChange}
                disabled={actionLoading}
                className={`flex-1 rounded-full px-5 py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  pendingAction.type === "block"
                    ? "bg-red-500 hover:bg-red-600"
                    : "bg-green-500 hover:bg-green-600"
                }`}
              >
                {actionLoading
                  ? pendingAction.type === "block"
                    ? "Blocking..."
                    : "Unblocking..."
                  : pendingAction.type === "block"
                    ? "Confirm block"
                    : "Confirm unblock"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </main>
  );
}

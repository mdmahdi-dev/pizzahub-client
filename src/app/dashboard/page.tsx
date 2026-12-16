
"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function DashboardPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (!isPending && !session) {
      router.replace("/login");
    }
  }, [isPending, session, router]);

  const handleSignOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (isPending || !session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#11100e] text-white">
        Loading dashboard...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#11100e] px-6 py-12 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <h1 className="text-3xl font-black">
            Pizza<span className="text-orange-500">Hub</span>
          </h1>

          <button
            onClick={handleSignOut}
            className="rounded-lg bg-orange-500 px-5 py-2 font-semibold hover:bg-orange-600"
          >
            Sign out
          </button>
        </header>

        <section className="py-12">
          <p className="text-sm font-medium text-orange-500">
            CUSTOMER DASHBOARD
          </p>

          <h2 className="mt-3 text-3xl font-bold">
            Welcome, {session.user.name}!
          </h2>

          <p className="mt-3 text-stone-400">
            {session.user.email}
          </p>

          <div className="mt-8 rounded-xl border border-white/10 bg-[#1b1916] p-6">
            <p className="text-sm text-stone-400">Your account role</p>
            <p className="mt-2 text-xl font-semibold capitalize">
              {session.user.role}
            </p>
          </div>

          {session.user.role === "customer" && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Link
                href="/dashboard/orders"
                className="rounded-xl border border-white/10 bg-[#1b1916] p-6 transition hover:border-orange-400/40"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                  Orders
                </p>
                <p className="mt-2 text-lg font-bold">My orders</p>
                <p className="mt-1 text-sm text-stone-400">
                  View your order history, delivery details, and status.
                </p>
              </Link>

              <Link
                href="/menu"
                className="rounded-xl border border-white/10 bg-[#1b1916] p-6 transition hover:border-orange-400/40"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                  Hungry?
                </p>
                <p className="mt-2 text-lg font-bold">Browse the menu</p>
                <p className="mt-1 text-sm text-stone-400">
                  Find another pizza and place a new order.
                </p>
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

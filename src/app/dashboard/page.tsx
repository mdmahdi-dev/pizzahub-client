
"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { authClient } from "@/lib/auth-client";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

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
        <motion.p
          role="status"
          className="text-stone-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          Loading dashboard...
        </motion.p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#11100e] px-6 py-12 text-white">
      <motion.div
        className="mx-auto max-w-5xl"
        initial="hidden"
        animate="visible"
        variants={staggerContainerVariants}
      >
        <motion.header
          variants={fadeUpVariants}
          className="flex items-center justify-between border-b border-white/10 pb-6"
        >
          <h1 className="text-3xl font-black">
            Pizza<span className="text-orange-500">Hub</span>
          </h1>

          <button
            onClick={handleSignOut}
            className="rounded-lg bg-orange-500 px-5 py-2 font-semibold transition-colors hover:bg-orange-600"
          >
            Sign out
          </button>
        </motion.header>

        <section className="py-12">
          <motion.p
            variants={fadeUpVariants}
            className="text-sm font-medium text-orange-500"
          >
            CUSTOMER DASHBOARD
          </motion.p>

          <motion.h2
            variants={fadeUpVariants}
            className="mt-3 text-3xl font-bold"
          >
            Welcome, {session.user.name}!
          </motion.h2>

          <motion.p variants={fadeUpVariants} className="mt-3 text-stone-400">
            {session.user.email}
          </motion.p>

          <motion.div
            variants={fadeUpVariants}
            className="mt-8 rounded-xl border border-white/10 bg-[#1b1916] p-6"
          >
            <p className="text-sm text-stone-400">Your account role</p>
            <p className="mt-2 text-xl font-semibold capitalize">
              {session.user.role}
            </p>
          </motion.div>

          {session.user.role === "customer" && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <motion.div
                variants={fadeUpVariants}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
              >
                <Link
                  href="/dashboard/orders"
                  className="block h-full rounded-xl border border-white/10 bg-[#1b1916] p-6 transition-colors hover:border-orange-400/40"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                    Orders
                  </p>
                  <p className="mt-2 text-lg font-bold">My orders</p>
                  <p className="mt-1 text-sm text-stone-400">
                    View your order history, delivery details, and status.
                  </p>
                </Link>
              </motion.div>

              <motion.div
                variants={fadeUpVariants}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
              >
                <Link
                  href="/menu"
                  className="block h-full rounded-xl border border-white/10 bg-[#1b1916] p-6 transition-colors hover:border-orange-400/40"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                    Hungry?
                  </p>
                  <p className="mt-2 text-lg font-bold">Browse the menu</p>
                  <p className="mt-1 text-sm text-stone-400">
                    Find another pizza and place a new order.
                  </p>
                </Link>
              </motion.div>
            </div>
          )}
        </section>
      </motion.div>
    </main>
  );
}

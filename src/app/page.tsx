
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import AccountNavLink from "@/components/AccountNavLink";
import Reveal from "@/components/Reveal";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
  viewportOnce,
} from "@/lib/motion";

type MenuItem = {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  category?: string;
  price: number | string;
  image?: string;
  imageUrl?: string;
  photoUrl?: string;
};

type MenuResponse = {
  success: boolean;
  results: number;
  data: MenuItem[];
};

type CategoryResponse = {
  success: boolean;
  data: string[];
};

const categoryIcons: Record<string, string> = {
  classic: "🍕",
  cheese: "🧀",
  bbq: "🔥",
  vegetarian: "🌿",
  seafood: "🍤",
  meat: "🥓",
  chicken: "🍗",
  spicy: "🌶️",
};

function getCategoryIcon(category: string) {
  return categoryIcons[category.toLowerCase()] || "🍕";
}

function formatPrice(price: number | string) {
  const amount = Number(price);

  if (!Number.isFinite(amount)) {
    return "Price unavailable";
  }

  return `৳${amount.toLocaleString("en-BD")}`;
}

function PizzaIllustration() {
  return (
    <div className="relative mx-auto flex aspect-square w-full max-w-[470px] items-center justify-center">
      <div className="absolute inset-[5%] rounded-full border border-orange-300/10" />
      <div className="absolute inset-[12%] rounded-full border border-orange-300/10" />

      <div className="relative aspect-square w-[76%] rotate-[-13deg] rounded-full border-[19px] border-[#b96c35] bg-[#f4c66f] shadow-[0_30px_90px_rgba(0,0,0,0.55)]">
        <div
          className="absolute inset-[12px] rounded-full border-[4px] border-[#ffdf9a]"
          style={{
            backgroundColor: "#e9a73f",
            backgroundImage: `
              radial-gradient(circle at 18% 22%, #b42e25 0 7px, transparent 8px),
              radial-gradient(circle at 49% 16%, #b42e25 0 8px, transparent 9px),
              radial-gradient(circle at 75% 32%, #b42e25 0 7px, transparent 8px),
              radial-gradient(circle at 32% 51%, #b42e25 0 8px, transparent 9px),
              radial-gradient(circle at 68% 61%, #b42e25 0 8px, transparent 9px),
              radial-gradient(circle at 48% 83%, #b42e25 0 7px, transparent 8px),
              radial-gradient(circle at 85% 80%, #b42e25 0 6px, transparent 7px),
              radial-gradient(circle at 15% 75%, #b42e25 0 7px, transparent 8px),
              radial-gradient(circle at 52% 43%, #f8e5a1 0 8px, transparent 9px),
              radial-gradient(circle at 81% 52%, #f8e5a1 0 7px, transparent 8px),
              radial-gradient(circle at 24% 40%, #f8e5a1 0 7px, transparent 8px)
            `,
          }}
        />

        <span className="absolute left-[25%] top-[18%] h-3 w-3 rounded-full bg-green-700" />
        <span className="absolute left-[66%] top-[23%] h-3 w-3 rounded-full bg-green-700" />
        <span className="absolute left-[43%] top-[65%] h-3 w-3 rounded-full bg-green-700" />
        <span className="absolute left-[76%] top-[75%] h-2.5 w-2.5 rounded-full bg-green-700" />
        <span className="absolute left-[19%] top-[70%] h-2.5 w-2.5 rounded-full bg-green-700" />
      </div>

      <div className="absolute right-0 top-[17%] rotate-6 rounded-2xl border border-white/10 bg-[#282019] px-4 py-3 shadow-xl">
        <p className="text-xs text-stone-400">Made with love</p>
        <p className="mt-1 font-bold text-orange-400">Fresh & delicious</p>
      </div>

      <div className="absolute bottom-[15%] left-0 -rotate-6 rounded-2xl border border-white/10 bg-[#282019] px-4 py-3 shadow-xl">
        <p className="text-xs text-stone-400">Your next favorite</p>
        <p className="mt-1 font-bold text-white">Pizza is here 🍕</p>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [featuredItems, setFeaturedItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadHomepageData = async () => {
      try {
        setLoading(true);
        setError("");

        const [menuResponse, categoryResponse] = await Promise.all([
          fetch(`${API_URL}/api/menu`, {
            signal: controller.signal,
          }),
          fetch(`${API_URL}/api/categories`, {
            signal: controller.signal,
          }),
        ]);

        if (!menuResponse.ok) {
          throw new Error("Could not load the menu.");
        }

        const menuData =
          (await menuResponse.json()) as MenuResponse;

        setFeaturedItems(
          Array.isArray(menuData.data)
            ? menuData.data.slice(0, 6)
            : []
        );

        if (categoryResponse.ok) {
          const categoryData =
            (await categoryResponse.json()) as CategoryResponse;

          setCategories(
            Array.isArray(categoryData.data)
              ? categoryData.data
              : []
          );
        }
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading the homepage."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadHomepageData();

    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen overflow-hidden bg-[#15110e] text-white">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#15110e]/90 backdrop-blur-xl">
        <nav className="mx-auto flex h-[78px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-xl">
              🍕
            </span>
            <span className="text-2xl font-black tracking-tight">
              Pizza<span className="text-orange-500">Hub</span>
            </span>
          </Link>

          <div className="hidden items-center gap-9 text-sm font-medium text-stone-300 md:flex">
            <a href="#home" className="transition hover:text-orange-400">
              Home
            </a>
            <a href="#categories" className="transition hover:text-orange-400">
              Categories
            </a>
            <a href="#featured" className="transition hover:text-orange-400">
              Our menu
            </a>
            <a href="#why-us" className="transition hover:text-orange-400">
              About us
            </a>
          </div>

          <AccountNavLink
            className="rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600"
            signInContent={
              <>
                Sign in <span className="ml-1">↗</span>
              </>
            }
          />
        </nav>
      </header>

      {/* Hero */}
      <section
        id="home"
        className="relative mx-auto grid min-h-[650px] max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:px-10"
      >
        <div className="absolute -left-40 top-20 h-96 w-96 rounded-full bg-orange-600/10 blur-[120px]" />

        <motion.div
          className="relative z-10"
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
        >
          <motion.div
            variants={fadeUpVariants}
            className="inline-flex items-center gap-2 rounded-full border border-orange-400/20 bg-orange-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-orange-300"
          >
            <span className="h-2 w-2 rounded-full bg-orange-400" />
            A little happiness in every slice
          </motion.div>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-8 max-w-2xl text-5xl leading-[1.08] font-black tracking-tight sm:text-6xl lg:text-[76px]"
          >
            Good food.
            <br />
            Great mood.
            <br />
            <span className="text-orange-500">PizzaHub.</span>
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-7 max-w-lg text-base leading-8 text-stone-400 sm:text-lg"
          >
            From classic favorites to bold new flavors, discover
            delicious pizzas made for sharing unforgettable moments.
          </motion.p>

          <motion.div
            variants={fadeUpVariants}
            className="mt-9 flex flex-wrap gap-4"
          >
            <motion.a
              href="#featured"
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-full bg-orange-500 px-7 py-4 text-sm font-bold text-white shadow-lg shadow-orange-950/40 transition-colors hover:bg-orange-600"
            >
              Explore our menu <span className="ml-2">→</span>
            </motion.a>

            <motion.a
              href="#why-us"
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-full border border-white/15 px-7 py-4 text-sm font-bold text-white transition-colors hover:border-orange-400 hover:text-orange-400"
            >
              Discover PizzaHub
            </motion.a>
          </motion.div>

          <motion.div
            variants={fadeUpVariants}
            className="mt-12 flex flex-wrap gap-7 border-t border-white/10 pt-7"
          >
            <div>
              <p className="font-bold text-white">Freshly made</p>
              <p className="mt-1 text-xs text-stone-500">Prepared with care</p>
            </div>
            <div>
              <p className="font-bold text-white">Easy ordering</p>
              <p className="mt-1 text-xs text-stone-500">Simple and convenient</p>
            </div>
            <div>
              <p className="font-bold text-white">Made for sharing</p>
              <p className="mt-1 text-xs text-stone-500">Good times start here</p>
            </div>
          </motion.div>
        </motion.div>

        <motion.div
          className="relative z-10 py-6 lg:py-0"
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease: EASE_OUT }}
        >
          <PizzaIllustration />
        </motion.div>
      </section>

      {/* Intro strip */}
      <motion.section
        className="border-y border-white/[0.07] bg-[#1d1712]"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={viewportOnce}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-12 gap-y-5 px-5 py-7 text-center sm:px-8 lg:justify-between lg:px-10">
          <p className="text-sm font-semibold text-stone-300">
            <span className="mr-2 text-orange-400">✦</span>
            Find your perfect slice
          </p>
          <p className="text-sm font-semibold text-stone-300">
            <span className="mr-2 text-orange-400">✦</span>
            Explore exciting flavors
          </p>
          <p className="text-sm font-semibold text-stone-300">
            <span className="mr-2 text-orange-400">✦</span>
            Enjoy every bite
          </p>
        </div>
      </motion.section>

      {/* Categories */}
      <section
        id="categories"
        className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:px-10"
      >
        <Reveal className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Explore flavors
            </p>
            <h2 className="mt-3 text-3xl font-black sm:text-4xl">
              What are you craving?
            </h2>
            <p className="mt-3 text-sm leading-7 text-stone-400">
              Discover the flavors that make every pizza moment special.
            </p>
          </div>

          <a
            href="#featured"
            className="text-sm font-bold text-orange-400 transition-colors hover:text-orange-300"
          >
            Explore menu <span className="ml-1">→</span>
          </a>
        </Reveal>

        {categories.length > 0 ? (
          <motion.div
            className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            variants={staggerContainerVariants}
          >
            {categories.map((category) => (
              <motion.a
                key={category}
                href="#featured"
                variants={fadeUpVariants}
                whileHover={{ y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="group rounded-2xl border border-white/[0.08] bg-[#1e1915] p-6 text-center transition-colors hover:border-orange-400/40 hover:bg-[#282019]"
              >
                <span className="inline-block text-4xl transition-transform duration-300 group-hover:scale-110">
                  {getCategoryIcon(category)}
                </span>
                <p className="mt-4 text-sm font-bold text-white">
                  {category}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Discover flavor
                </p>
              </motion.a>
            ))}
          </motion.div>
        ) : (
          <Reveal className="mt-10 rounded-2xl border border-dashed border-white/10 bg-[#1e1915] px-6 py-10 text-center">
            <span className="text-3xl">🍕</span>
            <p className="mt-3 font-semibold text-white">
              New flavors are on the way
            </p>
            <p className="mt-2 text-sm text-stone-500">
              Our categories will appear here as vendors publish their menus.
            </p>
          </Reveal>
        )}
      </section>

      {/* Featured menu */}
      <section
        id="featured"
        className="border-y border-white/[0.07] bg-[#1b1612] py-24"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                Made to be loved
              </p>
              <h2 className="mt-3 text-3xl font-black sm:text-4xl">
                Featured pizzas
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-7 text-stone-400">
                A selection of delicious creations from PizzaHub kitchens.
              </p>
            </div>

            <span className="text-sm text-stone-500">
              Showing up to 6 menu items
            </span>
          </Reveal>

          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="mt-10 rounded-xl border border-red-400/20 bg-red-400/10 p-5 text-sm text-red-300"
              >
                {error} Please make sure the PizzaHub server is running.
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
              >
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div
                    key={item}
                    className="h-80 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
                  />
                ))}
              </motion.div>
            ) : featuredItems.length > 0 ? (
              <motion.div
                key="grid"
                className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
                initial="hidden"
                whileInView="visible"
                viewport={viewportOnce}
                variants={staggerContainerVariants}
              >
                {featuredItems.map((item, index) => {
                  const image = item.imageUrl || item.image || item.photoUrl;

                  return (
                    <motion.article
                      key={item._id || item.id || `${item.name}-${index}`}
                      variants={fadeUpVariants}
                      whileHover={{ y: -8 }}
                      transition={{ duration: 0.25, ease: EASE_OUT }}
                      className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#241d17] transition-colors duration-300 hover:border-orange-400/30"
                    >
                      <div className="relative flex h-56 items-center justify-center overflow-hidden bg-[#302319]">
                        {image ? (
                          <img
                            src={image}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#49301d] to-[#251a13]">
                            <span className="text-7xl transition duration-500 group-hover:scale-110">
                              🍕
                            </span>
                          </div>
                        )}

                        {item.category && (
                          <span className="absolute left-4 top-4 rounded-full bg-[#15110e]/90 px-3 py-1.5 text-xs font-semibold text-orange-300 backdrop-blur">
                            {item.category}
                          </span>
                        )}
                      </div>

                      <div className="p-6">
                        <h3 className="text-xl font-bold transition-colors group-hover:text-orange-400">
                          {item.name}
                        </h3>

                        <p className="mt-2 min-h-12 text-sm leading-6 text-stone-400">
                          {item.description || "A delicious creation waiting to be discovered."}
                        </p>

                        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-5">
                          <p className="text-xl font-black text-orange-400">
                            {formatPrice(item.price)}
                          </p>
                          <a
                            href="/login"
                            className="rounded-full border border-white/15 px-4 py-2 text-xs font-bold transition-colors hover:border-orange-400 hover:bg-orange-500 hover:text-white"
                          >
                            Order now →
                          </a>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
                className="mt-12 rounded-2xl border border-dashed border-white/10 bg-[#241d17] px-6 py-14 text-center"
              >
                <span className="text-5xl">🍕</span>
                <h3 className="mt-5 text-xl font-bold">
                  Delicious pizzas are coming soon!
                </h3>
                <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
                  Our kitchens are getting ready. Approved and active menu
                  items from PizzaHub vendors will appear here.
                </p>
                <a
                  href="/login"
                  className="mt-7 inline-flex rounded-full bg-orange-500 px-6 py-3 text-sm font-bold transition-colors hover:bg-orange-600"
                >
                  Join PizzaHub
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Why choose PizzaHub */}
      <section
        id="why-us"
        className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:px-10"
      >
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
            The PizzaHub difference
          </p>
          <h2 className="mt-3 text-3xl font-black sm:text-4xl">
            More than just pizza.
          </h2>
          <p className="mt-4 text-sm leading-7 text-stone-400">
            We make discovering your next favorite meal simple, enjoyable,
            and delicious.
          </p>
        </Reveal>

        <motion.div
          className="mt-14 grid gap-6 md:grid-cols-3"
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={staggerContainerVariants}
        >
          <motion.div
            variants={fadeUpVariants}
            whileHover={{ y: -6 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="rounded-2xl border border-white/[0.08] bg-[#1e1915] p-8 transition-colors hover:border-orange-400/30"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-3xl">
              🥬
            </div>
            <h3 className="mt-6 text-xl font-bold">
              Quality first
            </h3>
            <p className="mt-3 text-sm leading-7 text-stone-400">
              Discover menu creations made with care by our PizzaHub vendors.
            </p>
          </motion.div>

          <motion.div
            variants={fadeUpVariants}
            whileHover={{ y: -6 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="rounded-2xl border border-white/[0.08] bg-[#1e1915] p-8 transition-colors hover:border-orange-400/30"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-3xl">
              ❤️
            </div>
            <h3 className="mt-6 text-xl font-bold">
              Something for everyone
            </h3>
            <p className="mt-3 text-sm leading-7 text-stone-400">
              Explore different categories and discover flavors that match
              your cravings.
            </p>
          </motion.div>

          <motion.div
            variants={fadeUpVariants}
            whileHover={{ y: -6 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="rounded-2xl border border-white/[0.08] bg-[#1e1915] p-8 transition-colors hover:border-orange-400/30"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-3xl">
              📦
            </div>
            <h3 className="mt-6 text-xl font-bold">
              Simple ordering
            </h3>
            <p className="mt-3 text-sm leading-7 text-stone-400">
              Find your favorite pizza and place your order through one
              convenient platform.
            </p>
          </motion.div>
        </motion.div>
      </section>

      {/* How it works */}
      <section className="border-y border-white/[0.07] bg-[#201811] py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
              Easy as one, two, three
            </p>
            <h2 className="mt-3 text-3xl font-black sm:text-4xl">
              Your pizza journey starts here.
            </h2>
          </Reveal>

          <motion.div
            className="mt-14 grid gap-10 md:grid-cols-3"
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            variants={staggerContainerVariants}
          >
            {[
              {
                number: "01",
                icon: "🔎",
                title: "Discover",
                description:
                  "Explore our menu and find the pizza that makes you smile.",
              },
              {
                number: "02",
                icon: "🛒",
                title: "Order",
                description:
                  "Choose your favorite creation and provide your delivery details.",
              },
              {
                number: "03",
                icon: "🍕",
                title: "Enjoy",
                description:
                  "Look forward to your delicious meal and enjoy every bite.",
              },
            ].map((step) => (
              <motion.div
                key={step.number}
                variants={fadeUpVariants}
                className="relative text-center"
              >
                <p className="text-sm font-black tracking-[0.2em] text-orange-500">
                  {step.number}
                </p>
                <div className="mx-auto mt-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-orange-400/20 bg-orange-400/10 text-4xl">
                  {step.icon}
                </div>
                <h3 className="mt-6 text-xl font-bold">{step.title}</h3>
                <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-stone-400">
                  {step.description}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 py-24 sm:px-8 lg:px-10">
        <Reveal className="relative mx-auto max-w-7xl overflow-hidden rounded-[32px] bg-gradient-to-br from-orange-600 to-orange-800 px-7 py-16 text-center sm:px-12">
          <div className="absolute -right-20 -top-32 h-80 w-80 rounded-full border-[40px] border-white/10" />
          <div className="absolute -bottom-40 -left-20 h-80 w-80 rounded-full border-[40px] border-white/10" />

          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-100">
              Great food brings us together
            </p>
            <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-black sm:text-5xl">
              Ready to find your perfect pizza?
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-orange-100">
              Become part of PizzaHub and discover a world of delicious
              possibilities.
            </p>
            <motion.a
              href="/login"
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="mt-8 inline-flex rounded-full bg-white px-8 py-4 text-sm font-black text-orange-700 shadow-xl shadow-orange-950/20 transition-colors hover:bg-orange-50"
            >
              Get started today →
            </motion.a>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#100d0b]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-9 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <Link href="/" className="text-xl font-black">
            Pizza<span className="text-orange-500">Hub</span>
          </Link>

          <p className="text-sm text-stone-500">
            Good food. Great mood. Made with ❤️ at PizzaHub.
          </p>

          <div className="flex gap-6 text-sm text-stone-400">
            <a href="#home" className="transition hover:text-orange-400">
              Home
            </a>
            <a href="#featured" className="transition hover:text-orange-400">
              Menu
            </a>
            <a href="/login" className="transition hover:text-orange-400">
              Account
            </a>
          </div>
        </div>

        <div className="border-t border-white/[0.06] py-5 text-center text-xs text-stone-600">
          © {new Date().getFullYear()} PizzaHub. All rights reserved.
        </div>
      </footer>
    </main>
  );
}

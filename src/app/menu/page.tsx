
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import AccountNavLink from "@/components/AccountNavLink";
import { formatPrice } from "@/lib/format";
import { API_URL } from "@/lib/api-config";
import {
  EASE_OUT,
  fadeUpVariants,
  staggerContainerVariants,
} from "@/lib/motion";

type MenuItem = {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  category?: string;
  location?: string;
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

type Filters = {
  search: string;
  category: string;
  location: string;
  sort: string;
};

const initialFilters: Filters = {
  search: "",
  category: "",
  location: "",
  sort: "newest",
};

export default function MenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [sort, setSort] = useState("newest");

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>(initialFilters);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load available categories.
  useEffect(() => {
    const controller = new AbortController();

    const loadCategories = async () => {
      try {
        const response = await fetch(`${API_URL}/api/categories`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Failed to load categories.");
        }

        const result =
          (await response.json()) as CategoryResponse;

        if (result.success && Array.isArray(result.data)) {
          setCategories(result.data);
        }
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        console.error("Category loading error:", error);
      }
    };

    loadCategories();

    return () => controller.abort();
  }, []);

  // Load menu items whenever applied filters change.
  useEffect(() => {
    const controller = new AbortController();

    const loadMenu = async () => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams();

        if (appliedFilters.search.trim()) {
          params.set("search", appliedFilters.search.trim());
        }

        if (appliedFilters.category) {
          params.set("category", appliedFilters.category);
        }

        if (appliedFilters.location.trim()) {
          params.set("location", appliedFilters.location.trim());
        }

        if (appliedFilters.sort !== "newest") {
          params.set("sort", appliedFilters.sort);
        }

        const query = params.toString();
        const url = query
          ? `${API_URL}/api/menu?${query}`
          : `${API_URL}/api/menu`;

        const response = await fetch(url, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Failed to load menu items.");
        }

        const result = (await response.json()) as MenuResponse;

        if (!result.success || !Array.isArray(result.data)) {
          throw new Error("Invalid menu response from server.");
        }

        setItems(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading the menu."
        );

        setItems([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadMenu();

    return () => controller.abort();
  }, [appliedFilters]);

  const handleFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setAppliedFilters({
      search,
      category,
      location,
      sort,
    });
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setLocation("");
    setSort("newest");
    setAppliedFilters(initialFilters);
  };

  return (
    <main className="min-h-screen bg-[#15110e] text-white">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#15110e]/90 backdrop-blur-xl">
        <nav className="mx-auto flex min-h-[76px] max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-10">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Pizza<span className="text-orange-500">Hub</span>
          </Link>

          <div className="flex flex-wrap items-center gap-3 text-sm font-medium sm:gap-5">
            <Link
              href="/"
              className="text-stone-300 transition hover:text-orange-400"
            >
              Home
            </Link>
            <Link
              href="/menu"
              className="text-orange-400"
            >
              Menu
            </Link>
            <AccountNavLink
              className="rounded-full bg-orange-500 px-5 py-2.5 font-bold text-white transition hover:bg-orange-600"
              signInContent="Sign in"
            />
          </div>
        </nav>
      </header>

      {/* Page heading */}
      <section className="relative overflow-hidden border-b border-white/[0.07] bg-[#201811]">
        <div className="absolute -right-20 -top-40 h-96 w-96 rounded-full bg-orange-600/10 blur-[100px]" />

        <motion.div
          className="relative mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10"
          initial="hidden"
          animate="visible"
          variants={staggerContainerVariants}
        >
          <motion.p
            variants={fadeUpVariants}
            className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400"
          >
            Discover something delicious
          </motion.p>

          <motion.h1
            variants={fadeUpVariants}
            className="mt-4 text-4xl font-black sm:text-5xl lg:text-6xl"
          >
            Explore our <span className="text-orange-500">menu.</span>
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="mt-5 max-w-xl text-sm leading-7 text-stone-400 sm:text-base"
          >
            Find your favorite flavors, explore different creations,
            and discover your next perfect pizza.
          </motion.p>
        </motion.div>
      </section>

      {/* Menu content */}
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-10">
        {/* Filters */}
        <motion.form
          onSubmit={handleFilter}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
          className="rounded-2xl border border-white/[0.08] bg-[#201a15] p-5 sm:p-7"
        >
          <div className="mb-6">
            <h2 className="text-xl font-bold">Find your pizza</h2>
            <p className="mt-1 text-sm text-stone-500">
              Search and filter our available menu.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="search"
                className="mb-2 block text-sm font-medium text-stone-300"
              >
                Search pizza
              </label>
              <input
                id="search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="e.g. Margherita"
                className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="category"
                className="mb-2 block text-sm font-medium text-stone-300"
              >
                Category
              </label>
              <select
                id="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm text-white outline-none focus:border-orange-500"
              >
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="location"
                className="mb-2 block text-sm font-medium text-stone-300"
              >
                Location
              </label>
              <input
                id="location"
                type="text"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="e.g. Sylhet"
                className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="sort"
                className="mb-2 block text-sm font-medium text-stone-300"
              >
                Sort by price
              </label>
              <select
                id="sort"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm text-white outline-none focus:border-orange-500"
              >
                <option value="newest">Newest first</option>
                <option value="price-asc">Price: Low to high</option>
                <option value="price-desc">Price: High to low</option>
              </select>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <motion.button
              type="submit"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="rounded-full bg-orange-500 px-7 py-3 text-sm font-bold transition-colors hover:bg-orange-600"
            >
              Apply filters →
            </motion.button>

            <motion.button
              type="button"
              onClick={clearFilters}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="rounded-full border border-white/15 px-7 py-3 text-sm font-bold text-stone-300 transition-colors hover:border-orange-400 hover:text-orange-400"
            >
              Clear filters
            </motion.button>
          </div>
        </motion.form>

        {/* Results heading */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black">Our pizzas</h2>
            <p className="mt-1 text-sm text-stone-500">
              Find something you&apos;ll love.
            </p>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {!loading && (
              <motion.p
                key={`${items.length}-${JSON.stringify(appliedFilters)}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="text-sm text-stone-400"
              >
                {items.length} {items.length === 1 ? "item" : "items"} found
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {/* Loading */}
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
            >
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <div
                  key={item}
                  className="h-80 animate-pulse rounded-2xl bg-white/[0.05]"
                />
              ))}
            </motion.div>
          ) : error ? (
            /* Error */
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/10 p-7 text-center"
            >
              <p className="font-semibold text-red-300">{error}</p>
              <button
                onClick={() =>
                  setAppliedFilters({ ...appliedFilters })
                }
                className="mt-4 text-sm font-bold text-orange-400 transition-colors hover:text-orange-300"
              >
                Try again
              </button>
            </motion.div>
          ) : items.length > 0 ? (
            /* Menu cards */
            <motion.div
              key={`grid-${appliedFilters.category}-${appliedFilters.location}-${appliedFilters.search}-${appliedFilters.sort}`}
              initial="hidden"
              animate="visible"
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              variants={staggerContainerVariants}
              className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
            >
              {items.map((item, index) => {
                const image =
                  item.imageUrl || item.image || item.photoUrl;

                const itemId = item._id || item.id;

                return (
                  <motion.article
                    key={item._id || item.id || `${item.name}-${index}`}
                    variants={fadeUpVariants}
                    whileHover={{ y: -8 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#211a15] transition-colors duration-300 hover:border-orange-400/30"
                  >
                    <div className="relative flex h-60 items-center justify-center overflow-hidden bg-[#332419]">
                      {image ? (
                        <img
                          src={image}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <span className="text-8xl transition duration-500 group-hover:scale-110">
                          🍕
                        </span>
                      )}

                      {item.category && (
                        <span className="absolute left-4 top-4 rounded-full bg-[#15110e]/90 px-3 py-1.5 text-xs font-semibold text-orange-300">
                          {item.category}
                        </span>
                      )}
                    </div>

                    <div className="p-6">
                      <h3 className="text-xl font-bold transition-colors group-hover:text-orange-400">
                        {item.name}
                      </h3>

                      <p className="mt-2 min-h-12 text-sm leading-6 text-stone-400">
                        {item.description ||
                          "A delicious creation waiting to be discovered."}
                      </p>

                      {item.location && (
                        <p className="mt-3 text-xs text-stone-500">
                          📍 {item.location}
                        </p>
                      )}

                      <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-5">
                        <p className="text-xl font-black text-orange-400">
                          {formatPrice(item.price)}
                        </p>

                        <Link
                          href={itemId ? `/menu/${itemId}` : "/menu"}
                          className="rounded-full border border-white/15 px-4 py-2 text-xs font-bold transition-colors hover:border-orange-400 hover:bg-orange-500"
                        >
                          View &amp; order →
                        </Link>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          ) : (
            /* Empty state */
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="mt-8 rounded-2xl border border-dashed border-white/10 bg-[#201a15] px-6 py-16 text-center"
            >
              <span className="text-6xl">🍕</span>

              <h3 className="mt-5 text-2xl font-bold">
                No pizzas found
              </h3>

              <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-stone-400">
                There are currently no approved menu items matching
                your selection. Try different filters or check back later.
              </p>

              <button
                onClick={clearFilters}
                className="mt-7 rounded-full bg-orange-500 px-6 py-3 text-sm font-bold transition-colors hover:bg-orange-600"
              >
                Clear all filters
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#100d0b] px-5 py-8 text-center">
        <Link href="/" className="text-xl font-black">
          Pizza<span className="text-orange-500">Hub</span>
        </Link>
        <p className="mt-3 text-xs text-stone-500">
          Good food. Great mood. Made with ❤️ at PizzaHub.
        </p>
      </footer>
    </main>
  );
}

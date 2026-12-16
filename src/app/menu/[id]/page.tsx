"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/dashboard-route";
import { formatPrice } from "@/lib/format";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type MenuItem = {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  category?: string;
  location?: string;
  price: number | string;
  imageUrl?: string;
  image?: string;
  photoUrl?: string;
  vendorName?: string;
};

type MenuResponse = {
  success: boolean;
  message?: string;
  data?: MenuItem;
};

type OrderResponse = {
  success: boolean;
  message?: string;
  data?: {
    id?: string;
  };
};

function getTodayInputValue() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${today.getFullYear()}-${month}-${day}`;
}

export default function MenuItemPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  const { data: session, isPending } = authClient.useSession();

  const [item, setItem] = useState<MenuItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [createdOrderId, setCreatedOrderId] = useState("");

  const role = session?.user.role;
  const isCustomer = role === "customer";
  const today = getTodayInputValue();

  useEffect(() => {
    if (!id) return;

    const controller = new AbortController();

    const loadItem = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/api/menu/${id}`, {
          signal: controller.signal,
        });

        const result = (await response.json()) as MenuResponse;

        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Menu item could not be loaded."
          );
        }

        setItem(result.data);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading this pizza."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadItem();

    return () => controller.abort();
  }, [id]);

  const handlePlaceOrder = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setOrderError("");
    setSuccessMessage("");
    setCreatedOrderId("");

    const address = deliveryAddress.trim();
    const quantityNumber = Number(quantity);

    if (address.length < 5 || address.length > 300) {
      setOrderError(
        "Delivery address must be between 5 and 300 characters."
      );
      return;
    }

    if (!deliveryDate) {
      setOrderError("Please choose a preferred delivery date.");
      return;
    }

    if (deliveryDate < today) {
      setOrderError("Delivery date cannot be in the past.");
      return;
    }

    if (
      !Number.isInteger(quantityNumber) ||
      quantityNumber < 1 ||
      quantityNumber > 99
    ) {
      setOrderError("Quantity must be a whole number between 1 and 99.");
      return;
    }

    if (message.trim().length > 500) {
      setOrderError("Message cannot exceed 500 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const tokenResponse = await authClient.token();

      if (tokenResponse.error || !tokenResponse.data?.token) {
        throw new Error(
          tokenResponse.error?.message ||
            "Authentication token could not be retrieved."
        );
      }

      const response = await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenResponse.data.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          menuItemId: id,
          deliveryAddress: address,
          deliveryDate,
          quantity: quantityNumber,
          message: message.trim(),
        }),
      });

      const result = (await response.json()) as OrderResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Could not place your order."
        );
      }

      setSuccessMessage(
        result.message || "Order placed successfully."
      );
      setCreatedOrderId(result.data?.id || "");
    } catch (error: unknown) {
      setOrderError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const image = item
    ? item.imageUrl || item.image || item.photoUrl
    : undefined;

  const displayError = id ? error : "Menu item not found.";

  const quantityNumber = Number(quantity);
  const estimatedTotal =
    item && Number.isFinite(quantityNumber)
      ? Number(item.price) * quantityNumber
      : NaN;

  return (
    <main className="min-h-screen bg-[#15110e] text-white">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#15110e]/90 backdrop-blur-xl">
        <nav className="mx-auto flex min-h-[76px] max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-10">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Pizza<span className="text-orange-500">Hub</span>
          </Link>

          <div className="flex flex-wrap items-center gap-5 text-sm font-medium">
            <Link
              href="/menu"
              className="text-orange-400"
            >
              Menu
            </Link>

            {!isPending && !session && (
              <Link
                href="/login"
                className="rounded-full bg-orange-500 px-5 py-2.5 font-bold text-white transition hover:bg-orange-600"
              >
                Sign in
              </Link>
            )}

            {session && (
              <Link
                href={getDashboardPath(role)}
                className="rounded-full bg-orange-500 px-5 py-2.5 font-bold text-white transition hover:bg-orange-600"
              >
                Dashboard
              </Link>
            )}

            {session && isCustomer && (
              <Link
                href="/dashboard/orders"
                className="rounded-full border border-white/15 px-5 py-2.5 font-bold transition hover:border-orange-400 hover:text-orange-400"
              >
                My orders
              </Link>
            )}
          </div>
        </nav>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10 lg:py-16">
        <Link
          href="/menu"
          className="text-sm font-semibold text-stone-400 transition hover:text-orange-400"
        >
          ← Back to menu
        </Link>

        {/* Loading */}
        {loading && id && (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="h-[420px] animate-pulse rounded-3xl bg-white/[0.05]" />

            <div className="space-y-4">
              <div className="h-4 w-24 animate-pulse rounded bg-white/[0.05]" />
              <div className="h-10 w-2/3 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-4 w-full animate-pulse rounded bg-white/[0.04]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-white/[0.04]" />
              <div className="h-32 animate-pulse rounded-2xl bg-white/[0.04]" />
            </div>
          </div>
        )}

        {/* Error */}
        {displayError && (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.08] px-6 py-14 text-center"
          >
            <div className="text-4xl">🍕</div>

            <h1 className="mt-4 text-2xl font-bold">
              This pizza is unavailable
            </h1>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-300">
              {displayError}
            </p>

            <Link
              href="/menu"
              className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Browse the menu
            </Link>
          </div>
        )}

        {/* Item and order form */}
        {!loading && !displayError && item && (
          <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
            <section>
              <div className="relative flex h-[300px] items-center justify-center overflow-hidden rounded-3xl bg-[#332419] sm:h-[430px]">
                {image ? (
                  <img
                    src={image}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-9xl">🍕</span>
                )}

                {item.category && (
                  <span className="absolute left-5 top-5 rounded-full bg-[#15110e]/90 px-4 py-2 text-xs font-semibold text-orange-300 backdrop-blur">
                    {item.category}
                  </span>
                )}
              </div>

              <div className="mt-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h1 className="text-3xl font-black sm:text-4xl">
                      {item.name}
                    </h1>

                    {item.vendorName && (
                      <p className="mt-2 text-sm text-stone-400">
                        By {item.vendorName}
                      </p>
                    )}
                  </div>

                  <p className="text-3xl font-black text-orange-400">
                    {formatPrice(item.price)}
                  </p>
                </div>

                <p className="mt-5 max-w-2xl text-sm leading-7 text-stone-400">
                  {item.description ||
                    "A delicious creation waiting to be discovered."}
                </p>

                {item.location && (
                  <p className="mt-4 text-sm text-stone-500">
                    📍 {item.location}
                  </p>
                )}
              </div>
            </section>

            <aside className="rounded-2xl border border-white/[0.08] bg-[#201a15] p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                Place your order
              </p>

              <h2 className="mt-3 text-2xl font-black">
                Delivery details
              </h2>

              <p className="mt-2 text-sm leading-6 text-stone-400">
                Tell us where and when you would like your pizza
                delivered.
              </p>

              {successMessage ? (
                <div
                  role="status"
                  className="mt-7 rounded-xl border border-green-400/20 bg-green-400/10 p-5 text-sm text-green-300"
                >
                  <p className="font-bold">
                    Your order was placed!
                  </p>
                  <p className="mt-2 leading-6">{successMessage}</p>

                  <div className="mt-5 flex flex-wrap gap-3">
                    {createdOrderId && (
                      <Link
                        href={`/dashboard/orders/${createdOrderId}`}
                        className="rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600"
                      >
                        View order details →
                      </Link>
                    )}

                    <Link
                      href="/dashboard/orders"
                      className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-bold transition hover:border-orange-400 hover:text-orange-400"
                    >
                      My orders
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {isPending && (
                    <p className="mt-7 text-sm text-stone-500">
                      Checking your account...
                    </p>
                  )}

                  {!isPending && !session && (
                    <div className="mt-7 rounded-xl border border-orange-400/20 bg-orange-400/[0.07] p-5">
                      <p className="text-sm leading-6 text-stone-300">
                        Sign in with a customer account to place this
                        order.
                      </p>

                      <Link
                        href="/login"
                        className="mt-4 inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600"
                      >
                        Sign in to order →
                      </Link>
                    </div>
                  )}

                  {!isPending && session && !isCustomer && (
                    <div className="mt-7 rounded-xl border border-red-400/20 bg-red-400/10 p-5 text-sm leading-6 text-red-300">
                      Only customer accounts can place pizza orders.
                      Vendors and admins cannot order as customers.
                    </div>
                  )}

                  {!isPending && session && isCustomer && (
                    <form
                      onSubmit={handlePlaceOrder}
                      className="mt-7 space-y-5"
                    >
                      <div>
                        <label
                          htmlFor="deliveryAddress"
                          className="mb-2 block text-sm font-semibold"
                        >
                          Delivery address *
                        </label>

                        <textarea
                          id="deliveryAddress"
                          value={deliveryAddress}
                          onChange={(event) =>
                            setDeliveryAddress(event.target.value)
                          }
                          required
                          minLength={5}
                          maxLength={300}
                          rows={3}
                          placeholder="House, road, area, city..."
                          className="w-full resize-y rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500"
                        />
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="deliveryDate"
                            className="mb-2 block text-sm font-semibold"
                          >
                            Delivery date *
                          </label>

                          <input
                            id="deliveryDate"
                            type="date"
                            value={deliveryDate}
                            min={today}
                            onChange={(event) =>
                              setDeliveryDate(event.target.value)
                            }
                            required
                            className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="quantity"
                            className="mb-2 block text-sm font-semibold"
                          >
                            Quantity *
                          </label>

                          <input
                            id="quantity"
                            type="number"
                            min="1"
                            max="99"
                            step="1"
                            value={quantity}
                            onChange={(event) =>
                              setQuantity(event.target.value)
                            }
                            required
                            className="w-full rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition focus:border-orange-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="message"
                          className="mb-2 block text-sm font-semibold"
                        >
                          Message (optional)
                        </label>

                        <textarea
                          id="message"
                          value={message}
                          onChange={(event) =>
                            setMessage(event.target.value)
                          }
                          maxLength={500}
                          rows={3}
                          placeholder="Any special instructions..."
                          className="w-full resize-y rounded-xl border border-white/10 bg-[#15110e] px-4 py-3 text-sm outline-none transition placeholder:text-stone-600 focus:border-orange-500"
                        />

                        <p className="mt-2 text-right text-xs text-stone-500">
                          {message.length}/500 characters
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/10 pt-5">
                        <div>
                          <p className="text-xs text-stone-500">
                            Estimated total
                          </p>
                          <p className="mt-1 text-xl font-black text-orange-400">
                            {formatPrice(estimatedTotal)}
                          </p>
                        </div>

                        <p className="text-xs text-stone-500">
                          Final total is confirmed by the server.
                        </p>
                      </div>

                      {orderError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
                        >
                          {orderError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-xl bg-orange-500 px-6 py-4 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting
                          ? "Placing your order..."
                          : "Place order →"}
                      </button>
                    </form>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

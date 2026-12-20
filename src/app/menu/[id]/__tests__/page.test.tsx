import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MenuItemPage from "@/app/menu/[id]/page";
import { API_URL } from "@/lib/api-config";
import { formatPrice } from "@/lib/format";

const authMocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  token: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: authMocks.useSession,
    token: authMocks.token,
  },
}));

const navigation = vi.hoisted(() => ({
  params: { id: "pizza-1" } as { id?: string },
}));

vi.mock("next/navigation", () => ({
  useParams: () => navigation.params,
}));

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

const MENU_ITEM = {
  _id: "pizza-1",
  name: "Margherita",
  description: "Classic cheese and basil.",
  category: "Classic",
  location: "Sylhet",
  price: 850,
  imageUrl: "https://images.example/margherita.jpg",
  vendorName: "Pizza Palace",
};

const CUSTOMER: SessionUser = {
  id: "customer-1",
  name: "Ayesha Rahman",
  email: "ayesha@example.com",
  role: "customer",
};

const MENU_ITEM_URL = `${API_URL}/api/menu/pizza-1`;
const ORDERS_URL = `${API_URL}/api/orders`;

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function itemResponse(): Response {
  return jsonResponse({ success: true, data: MENU_ITEM });
}

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

function apiFetch(
  handler: (
    url: string,
    init?: RequestInit
  ) => Response | Promise<Response>
) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handler(String(input), init))
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function getOrderPanel(): HTMLElement {
  const panel = screen
    .getByRole("heading", { level: 2, name: "Delivery details" })
    .closest("aside");
  expect(panel).not.toBeNull();
  return panel as HTMLElement;
}

function getOrderForm(): HTMLFormElement {
  const form = screen
    .getByRole("button", { name: "Place order →" })
    .closest("form");
  expect(form).not.toBeNull();
  return form as HTMLFormElement;
}

async function fillValidOrderDetails(
  user: ReturnType<typeof userEvent.setup>
) {
  await user.type(
    screen.getByLabelText(/Delivery address/),
    "House 12, Road 5, Sylhet"
  );
  fireEvent.change(screen.getByLabelText(/Delivery date/), {
    target: { value: "2026-06-20" },
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
  navigation.params = { id: "pizza-1" };
  setSession(null);
  authMocks.token.mockResolvedValue({
    data: { token: "customer-jwt" },
    error: null,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("MenuItemPage", () => {
  it("shows a loading state, then renders item details and a sign-in prompt for guests", async () => {
    const pendingItem = deferred<Response>();
    const fetchMock = apiFetch((url) => {
      if (url === MENU_ITEM_URL) return pendingItem.promise;
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);

    expect(
      screen.getByRole("link", { name: "← Back to menu" })
    ).toHaveAttribute("href", "/menu");
    expect(
      screen.queryByRole("heading", { level: 1, name: "Margherita" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Place your order")).not.toBeInTheDocument();

    await act(async () => {
      pendingItem.resolve(itemResponse());
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Margherita" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Margherita" })
    ).toHaveAttribute("src", "https://images.example/margherita.jpg");
    expect(screen.getByText("By Pizza Palace")).toBeInTheDocument();
    expect(screen.getByText(formatPrice(850))).toBeInTheDocument();
    expect(
      screen.getByText("Classic cheese and basil.")
    ).toBeInTheDocument();
    expect(screen.getByText(/Sylhet/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Sign in" })
    ).toHaveAttribute("href", "/login");
    expect(
      screen.getByText(
        "Sign in with a customer account to place this order."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Sign in to order →" })
    ).toHaveAttribute("href", "/login");
    expect(
      screen.queryByRole("button", { name: "Place order →" })
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Delivery address/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authMocks.token).not.toHaveBeenCalled();
  });

  it.each(["vendor", "admin"] as const)(
    "blocks %s accounts from placing customer orders",
    async (role) => {
      setSession({
        id: `${role}-1`,
        name: role === "vendor" ? "Vendor User" : "Admin User",
        email: `${role}@example.com`,
        role,
      });
      const fetchMock = apiFetch((url) => {
        if (url === MENU_ITEM_URL) return itemResponse();
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<MenuItemPage />);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Margherita",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Only customer accounts can place pizza orders/)
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Dashboard" })
      ).toHaveAttribute("href", `/dashboard/${role}`);
      expect(
        screen.queryByRole("link", { name: "My orders" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Place order →" })
      ).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(authMocks.token).not.toHaveBeenCalled();
    }
  );

  it("shows an unavailable state when the menu item request fails", async () => {
    apiFetch((url) => {
      if (url === MENU_ITEM_URL) {
        return jsonResponse(
          {
            success: false,
            message: "This pizza is no longer available.",
          },
          404
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 1,
        name: "This pizza is unavailable",
      })
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("This pizza is no longer available.")
    ).toBeInTheDocument();
    expect(
      within(alert).getByRole("link", { name: "Browse the menu" })
    ).toHaveAttribute("href", "/menu");
    expect(
      screen.queryByRole("heading", { level: 1, name: "Margherita" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Place order →" })
    ).not.toBeInTheDocument();
    expect(authMocks.token).not.toHaveBeenCalled();
  });

  it("renders the accessible customer order form and updates estimated total and message count", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    const fetchMock = apiFetch((url) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Margherita",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Dashboard" })
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.getByRole("link", { name: "My orders" })
    ).toHaveAttribute("href", "/dashboard/orders");

    const addressInput = screen.getByLabelText(/Delivery address/);
    expect(addressInput).toBeRequired();
    expect(addressInput).toHaveAttribute("minlength", "5");
    expect(addressInput).toHaveAttribute("maxlength", "300");

    const dateInput = screen.getByLabelText(/Delivery date/);
    expect(dateInput).toBeRequired();
    expect(dateInput).toHaveAttribute("type", "date");
    expect(dateInput).toHaveAttribute("min", "2026-06-15");

    const quantityInput = screen.getByLabelText(/Quantity/);
    expect(quantityInput).toBeRequired();
    expect(quantityInput).toHaveAttribute("min", "1");
    expect(quantityInput).toHaveAttribute("max", "99");
    expect(quantityInput).toHaveAttribute("step", "1");
    expect(quantityInput).toHaveValue(1);

    const messageInput = screen.getByLabelText("Message (optional)");
    expect(messageInput).toHaveAttribute("maxlength", "500");

    const orderPanel = getOrderPanel();
    expect(
      screen.getByRole("button", { name: "Place order →" })
    ).toBeEnabled();
    expect(within(orderPanel).getByText("Estimated total")).toBeInTheDocument();
    expect(
      within(orderPanel).getByText(formatPrice(850))
    ).toBeInTheDocument();
    expect(
      within(orderPanel).getByText("0/500 characters")
    ).toBeInTheDocument();

    await user.clear(quantityInput);
    await user.type(quantityInput, "3");
    expect(quantityInput).toHaveValue(3);
    expect(
      within(orderPanel).getByText(formatPrice(2550))
    ).toBeInTheDocument();

    await user.type(messageInput, "Extra cheese");
    expect(
      within(orderPanel).getByText("12/500 characters")
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authMocks.token).not.toHaveBeenCalled();
  });

  it("validates delivery address and delivery date before requesting a token", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    const fetchMock = apiFetch((url) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const form = getOrderForm();
    const addressInput = screen.getByLabelText(/Delivery address/);
    const dateInput = screen.getByLabelText(/Delivery date/);

    await user.type(addressInput, "     ");
    fireEvent.change(dateInput, { target: { value: "2026-06-20" } });
    await user.click(
      screen.getByRole("button", { name: "Place order →" })
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Delivery address must be between 5 and 300 characters."
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(addressInput);
    await user.type(addressInput, "House 12, Road 5, Sylhet");
    fireEvent.change(dateInput, { target: { value: "" } });
    fireEvent.submit(form);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please choose a preferred delivery date."
      )
    );

    fireEvent.change(dateInput, { target: { value: "2026-06-14" } });
    fireEvent.submit(form);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Delivery date cannot be in the past."
      )
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("validates quantity bounds and message length before requesting a token", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    const fetchMock = apiFetch((url) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });
    await fillValidOrderDetails(user);

    const form = getOrderForm();
    const quantityInput = screen.getByLabelText(/Quantity/);
    const messageInput = screen.getByLabelText("Message (optional)");

    for (const invalidQuantity of ["0", "1.5", "100"]) {
      fireEvent.change(quantityInput, {
        target: { value: invalidQuantity },
      });
      fireEvent.submit(form);

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Quantity must be a whole number between 1 and 99."
        )
      );
    }

    fireEvent.change(quantityInput, { target: { value: "2" } });
    fireEvent.change(messageInput, {
      target: { value: "a".repeat(501) },
    });
    fireEvent.submit(form);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Message cannot exceed 500 characters."
      )
    );
    expect(authMocks.token).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("places an order with trimmed details and shows confirmation links", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    const pendingOrder = deferred<Response>();
    const fetchMock = apiFetch((url, init) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      if (url === ORDERS_URL && init?.method === "POST") {
        return pendingOrder.promise;
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });

    const addressInput = screen.getByLabelText(/Delivery address/);
    const dateInput = screen.getByLabelText(/Delivery date/);
    const quantityInput = screen.getByLabelText(/Quantity/);
    const messageInput = screen.getByLabelText("Message (optional)");

    await user.type(addressInput, "  House 12, Road 5, Sylhet  ");
    fireEvent.change(dateInput, { target: { value: "2026-06-20" } });
    await user.clear(quantityInput);
    await user.type(quantityInput, "3");
    await user.type(messageInput, "  Extra cheese please  ");

    await user.click(
      screen.getByRole("button", { name: "Place order →" })
    );

    expect(
      screen.getByRole("button", { name: "Placing your order..." })
    ).toBeDisabled();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(authMocks.token).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenNthCalledWith(2, ORDERS_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer customer-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        menuItemId: "pizza-1",
        deliveryAddress: "House 12, Road 5, Sylhet",
        deliveryDate: "2026-06-20",
        quantity: 3,
        message: "Extra cheese please",
      }),
    });

    await act(async () => {
      pendingOrder.resolve(
        jsonResponse({
          success: true,
          message: "Order received successfully.",
          data: { id: "order-abc123" },
        })
      );
    });

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Your order was placed!");
    expect(status).toHaveTextContent("Order received successfully.");
    expect(
      within(status).getByRole("link", {
        name: "View order details →",
      })
    ).toHaveAttribute("href", "/dashboard/orders/order-abc123");
    expect(
      within(status).getByRole("link", { name: "My orders" })
    ).toHaveAttribute("href", "/dashboard/orders");
    expect(screen.queryByLabelText(/Delivery address/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    {
      status: 401,
      message: "Session expired. Please sign in again.",
    },
    {
      status: 403,
      message: "Only customer accounts can place orders.",
    },
  ])(
    "shows the authorization error for HTTP $status and re-enables the form",
    async ({ status, message }) => {
      const user = userEvent.setup();
      setSession(CUSTOMER);
      apiFetch((url, init) => {
        if (url === MENU_ITEM_URL) return itemResponse();
        if (url === ORDERS_URL && init?.method === "POST") {
          return jsonResponse({ success: false, message }, status);
        }
        throw new Error(`Unexpected request: ${url}`);
      });

      render(<MenuItemPage />);
      await screen.findByRole("heading", {
        level: 1,
        name: "Margherita",
      });
      await fillValidOrderDetails(user);
      await user.click(
        screen.getByRole("button", { name: "Place order →" })
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(
        screen.getByRole("button", { name: "Place order →" })
      ).toBeEnabled();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Delivery address/)).toBeInTheDocument();
    }
  );

  it("shows a server error and re-enables the order form when creation fails", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    apiFetch((url, init) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      if (url === ORDERS_URL && init?.method === "POST") {
        return jsonResponse(
          { success: false, message: "Order service unavailable." },
          500
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });
    await fillValidOrderDetails(user);
    await user.click(
      screen.getByRole("button", { name: "Place order →" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Order service unavailable."
    );
    expect(
      screen.getByRole("button", { name: "Place order →" })
    ).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows an error without calling the orders API when the auth token is unavailable", async () => {
    const user = userEvent.setup();
    setSession(CUSTOMER);
    authMocks.token.mockResolvedValue({
      data: null,
      error: { message: "Session has expired." },
    });
    const fetchMock = apiFetch((url) => {
      if (url === MENU_ITEM_URL) return itemResponse();
      throw new Error(`Unexpected request: ${url}`);
    });

    render(<MenuItemPage />);
    await screen.findByRole("heading", { level: 1, name: "Margherita" });
    await fillValidOrderDetails(user);
    await user.click(
      screen.getByRole("button", { name: "Place order →" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Session has expired."
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Place order →" })
    ).toBeEnabled();
  });
});

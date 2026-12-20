import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MenuPage from "@/app/menu/page";
import { API_URL } from "@/lib/api-config";
import { formatPrice } from "@/lib/format";

const authMocks = vi.hoisted(() => ({
  useSession: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: authMocks.useSession,
  },
}));

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

const CATEGORIES = ["Classic", "BBQ"];

const MENU_ITEMS = [
  {
    _id: "pizza-1",
    name: "Margherita",
    description: "Classic cheese and basil.",
    category: "Classic",
    location: "Sylhet",
    price: 850,
    imageUrl: "https://images.example/margherita.jpg",
  },
  {
    id: "pizza-2",
    name: "BBQ Chicken",
    description: "Smoky chicken and red onions.",
    category: "BBQ",
    location: "Dhaka",
    price: 1250,
  },
];

const BASE_MENU_RESPONSE = {
  success: true,
  results: MENU_ITEMS.length,
  data: MENU_ITEMS,
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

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

function setSession(user: SessionUser | null, isPending = false) {
  authMocks.useSession.mockReturnValue({
    data: user ? { user } : null,
    isPending,
    isRefetching: false,
    refetch: vi.fn(),
  });
}

function stubMenuApi(
  menuQueue: Array<Response | Promise<Response>>,
  categoryResponse: Response = jsonResponse({
    success: true,
    data: CATEGORIES,
  })
) {
  const menuRequests: string[] = [];

  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);

    if (url === `${API_URL}/api/categories`) {
      return Promise.resolve(categoryResponse);
    }

    if (url.startsWith(`${API_URL}/api/menu`)) {
      menuRequests.push(url);
      const nextResponse = menuQueue.shift();

      if (!nextResponse) {
        return Promise.reject(
          new Error(`Unexpected menu request: ${url}`)
        );
      }

      return Promise.resolve(nextResponse);
    }

    return Promise.reject(
      new Error(`Unexpected request: ${url}`)
    );
  });

  vi.stubGlobal("fetch", fetchMock);

  return { fetchMock, menuRequests };
}

function getMenuItemCard(name: string): HTMLElement {
  const card = screen
    .getByRole("heading", { level: 3, name })
    .closest("article");
  expect(card).not.toBeNull();
  return card as HTMLElement;
}

beforeEach(() => {
  setSession(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MenuPage", () => {
  it("shows the loading state and renders menu cards, categories, and links after loading", async () => {
    const pendingMenu = deferred<Response>();
    const { menuRequests } = stubMenuApi([pendingMenu.promise]);

    render(<MenuPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Explore our menu/,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Sign in" })
    ).toHaveAttribute("href", "/login");
    expect(screen.queryByText(/\d+ items? found/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Margherita" })
    ).not.toBeInTheDocument();

    await waitFor(() => expect(menuRequests).toHaveLength(1));
    expect(menuRequests[0]).toBe(`${API_URL}/api/menu`);

    await act(async () => {
      pendingMenu.resolve(jsonResponse(BASE_MENU_RESPONSE));
    });

    expect(
      await screen.findByRole("heading", { level: 3, name: "Margherita" })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("option", { name: "Classic" })
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "BBQ" })).toBeInTheDocument();
    expect(screen.getByText("2 items found")).toBeInTheDocument();

    const margheritaCard = getMenuItemCard("Margherita");
    expect(within(margheritaCard).getByText("Classic")).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText("Classic cheese and basil.")
    ).toBeInTheDocument();
    expect(within(margheritaCard).getByText(/Sylhet/)).toBeInTheDocument();
    expect(
      within(margheritaCard).getByText(formatPrice(850))
    ).toBeInTheDocument();
    expect(
      within(margheritaCard).getByRole("img", { name: "Margherita" })
    ).toHaveAttribute(
      "src",
      "https://images.example/margherita.jpg"
    );
    expect(
      within(margheritaCard).getByRole("link", {
        name: "View & order →",
      })
    ).toHaveAttribute("href", "/menu/pizza-1");

    const bbqCard = getMenuItemCard("BBQ Chicken");
    expect(within(bbqCard).getByText("BBQ")).toBeInTheDocument();
    expect(
      within(bbqCard).getByText(formatPrice(1250))
    ).toBeInTheDocument();
    expect(
      within(bbqCard).getByRole("link", {
        name: "View & order →",
      })
    ).toHaveAttribute("href", "/menu/pizza-2");
  });

  it("applies search, category, location, and sort filters as query parameters", async () => {
    const user = userEvent.setup();
    const filteredItem = {
      _id: "pizza-3",
      name: "Spicy Pepperoni",
      description: "Pepperoni with chili flakes.",
      category: "Classic",
      location: "Sylhet",
      price: 950,
    };

    const { menuRequests } = stubMenuApi([
      jsonResponse(BASE_MENU_RESPONSE),
      jsonResponse({
        success: true,
        results: 1,
        data: [filteredItem],
      }),
    ]);

    render(<MenuPage />);

    await screen.findByRole("heading", {
      level: 3,
      name: "Margherita",
    });
    await screen.findByRole("option", { name: "Classic" });

    const searchInput = screen.getByLabelText("Search pizza");
    const categorySelect = screen.getByLabelText("Category");
    const locationInput = screen.getByLabelText("Location");
    const sortSelect = screen.getByLabelText("Sort by price");

    await user.type(searchInput, "  pepperoni  ");
    await user.selectOptions(categorySelect, "Classic");
    await user.type(locationInput, "  Sylhet  ");
    await user.selectOptions(sortSelect, "price-asc");

    expect(menuRequests).toHaveLength(1);

    await user.click(
      screen.getByRole("button", { name: "Apply filters →" })
    );

    await waitFor(() => expect(menuRequests).toHaveLength(2));
    expect(menuRequests[1]).toBe(
      `${API_URL}/api/menu?search=pepperoni&category=Classic&location=Sylhet&sort=price-asc`
    );

    expect(
      await screen.findByRole("heading", {
        level: 3,
        name: "Spicy Pepperoni",
      })
    ).toBeInTheDocument();
    expect(await screen.findByText("1 item found")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", {
          level: 3,
          name: "Margherita",
        })
      ).not.toBeInTheDocument()
    );
  });

  it("clears applied filters, resets controls, and refetches the default menu", async () => {
    const user = userEvent.setup();
    const filteredItem = {
      _id: "pizza-3",
      name: "Spicy Pepperoni",
      category: "Classic",
      location: "Sylhet",
      price: 950,
    };

    const { menuRequests } = stubMenuApi([
      jsonResponse(BASE_MENU_RESPONSE),
      jsonResponse({
        success: true,
        results: 1,
        data: [filteredItem],
      }),
      jsonResponse(BASE_MENU_RESPONSE),
    ]);

    render(<MenuPage />);

    await screen.findByRole("heading", {
      level: 3,
      name: "Margherita",
    });
    await screen.findByRole("option", { name: "Classic" });

    const searchInput = screen.getByLabelText("Search pizza");
    const categorySelect = screen.getByLabelText("Category");
    const locationInput = screen.getByLabelText("Location");
    const sortSelect = screen.getByLabelText("Sort by price");

    await user.type(searchInput, "pepperoni");
    await user.selectOptions(categorySelect, "Classic");
    await user.type(locationInput, "Sylhet");
    await user.selectOptions(sortSelect, "price-asc");
    await user.click(
      screen.getByRole("button", { name: "Apply filters →" })
    );

    await waitFor(() => expect(menuRequests).toHaveLength(2));
    await screen.findByRole("heading", {
      level: 3,
      name: "Spicy Pepperoni",
    });

    await user.click(
      screen.getByRole("button", { name: "Clear filters" })
    );

    await waitFor(() => expect(menuRequests).toHaveLength(3));
    expect(menuRequests[2]).toBe(`${API_URL}/api/menu`);
    expect(searchInput).toHaveValue("");
    expect(categorySelect).toHaveValue("");
    expect(locationInput).toHaveValue("");
    expect(sortSelect).toHaveValue("newest");

    expect(
      await screen.findByRole("heading", {
        level: 3,
        name: "Margherita",
      })
    ).toBeInTheDocument();
    expect(await screen.findByText("2 items found")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", {
          level: 3,
          name: "Spicy Pepperoni",
        })
      ).not.toBeInTheDocument()
    );
  });

  it("shows the empty state for a filtered request and clears all filters", async () => {
    const user = userEvent.setup();
    const { menuRequests } = stubMenuApi([
      jsonResponse(BASE_MENU_RESPONSE),
      jsonResponse({ success: true, results: 0, data: [] }),
      jsonResponse(BASE_MENU_RESPONSE),
    ]);

    render(<MenuPage />);

    await screen.findByRole("heading", {
      level: 3,
      name: "Margherita",
    });

    const searchInput = screen.getByLabelText("Search pizza");
    await user.type(searchInput, "does-not-exist");
    await user.click(
      screen.getByRole("button", { name: "Apply filters →" })
    );

    await waitFor(() => expect(menuRequests).toHaveLength(2));
    expect(
      await screen.findByRole("heading", {
        level: 3,
        name: "No pizzas found",
      })
    ).toBeInTheDocument();
    expect(await screen.findByText("0 items found")).toBeInTheDocument();
    expect(
      screen.getByText(
        /There are currently no approved menu items matching your selection/
      )
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Clear all filters" })
    );

    await waitFor(() => expect(menuRequests).toHaveLength(3));
    expect(menuRequests[2]).toBe(`${API_URL}/api/menu`);
    expect(searchInput).toHaveValue("");
    expect(
      await screen.findByRole("heading", {
        level: 3,
        name: "Margherita",
      })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", {
          level: 3,
          name: "No pizzas found",
        })
      ).not.toBeInTheDocument()
    );
  });

  it("shows an API error state and retries the menu request", async () => {
    const user = userEvent.setup();
    const { menuRequests } = stubMenuApi([
      jsonResponse(
        { success: false, message: "Menu service failed." },
        500
      ),
      jsonResponse(BASE_MENU_RESPONSE),
    ]);

    render(<MenuPage />);

    expect(
      await screen.findByText("Failed to load menu items.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Margherita" })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(menuRequests).toHaveLength(2));
    expect(menuRequests[1]).toBe(`${API_URL}/api/menu`);
    expect(
      await screen.findByRole("heading", { level: 3, name: "Margherita" })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText("Failed to load menu items.")
      ).not.toBeInTheDocument()
    );
  });

  it("shows an error when the menu response payload is invalid", async () => {
    stubMenuApi([
      jsonResponse({ success: false, message: "Malformed payload" }),
    ]);

    render(<MenuPage />);

    expect(
      await screen.findByText("Invalid menu response from server.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
  });

  it("keeps menu items available when the categories request fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    stubMenuApi(
      [jsonResponse(BASE_MENU_RESPONSE)],
      jsonResponse({ success: false }, 500)
    );

    render(<MenuPage />);

    expect(
      await screen.findByRole("heading", { level: 3, name: "Margherita" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "All categories" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Classic" })
    ).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith(
      "Category loading error:",
      expect.any(Error)
    );
  });

  it("shows dashboard navigation for signed-in customers", async () => {
    setSession({
      id: "customer-1",
      name: "Ayesha Rahman",
      email: "ayesha@example.com",
      role: "customer",
    });
    stubMenuApi([jsonResponse(BASE_MENU_RESPONSE)]);

    render(<MenuPage />);

    expect(
      await screen.findByRole("link", { name: "Dashboard" })
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.queryByRole("link", { name: "Sign in" })
    ).not.toBeInTheDocument();
  });
});

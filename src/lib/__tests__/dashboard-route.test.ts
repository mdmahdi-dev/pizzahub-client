import { describe, expect, it } from "vitest";
import { getDashboardPath } from "@/lib/dashboard-route";

describe("getDashboardPath", () => {
  it("routes admins to the admin dashboard", () => {
    expect(getDashboardPath("admin")).toBe("/dashboard/admin");
  });

  it("routes vendors to the vendor dashboard", () => {
    expect(getDashboardPath("vendor")).toBe("/dashboard/vendor");
  });

  it("routes customers to the customer dashboard", () => {
    expect(getDashboardPath("customer")).toBe("/dashboard");
  });

  it("normalizes case and surrounding whitespace", () => {
    expect(getDashboardPath("  ADMIN ")).toBe("/dashboard/admin");
    expect(getDashboardPath(" Vendor ")).toBe("/dashboard/vendor");
  });

  it("falls back to the customer dashboard for missing or unknown roles", () => {
    expect(getDashboardPath()).toBe("/dashboard");
    expect(getDashboardPath(null)).toBe("/dashboard");
    expect(getDashboardPath("")).toBe("/dashboard");
    expect(getDashboardPath("moderator")).toBe("/dashboard");
  });
});

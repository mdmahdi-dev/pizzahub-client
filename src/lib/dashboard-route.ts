export function getDashboardPath(role?: string | null) {
  const normalizedRole = role?.trim().toLowerCase();

  if (normalizedRole === "vendor") {
    return "/dashboard/vendor";
  }

  if (normalizedRole === "admin") {
    return "/dashboard/admin/menu";
  }

  return "/dashboard";
}


export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.USE_CUSTOM_DNS === "true"
  ) {
    const dns = await import("node:dns");

    dns.setServers(["1.1.1.1", "8.8.8.8"]);

    console.log("[PizzaHub] Custom DNS configured.");
  }
}

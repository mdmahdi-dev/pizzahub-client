function resolveApiUrl(): string {
  const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (!configuredApiUrl) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is missing. Set it to the PizzaHub backend API base URL (for example, https://api.example.com)."
    );
  }

  let parsedApiUrl: URL;

  try {
    parsedApiUrl = new URL(configuredApiUrl);
  } catch {
    throw new Error(
      "NEXT_PUBLIC_API_URL must be a valid absolute URL (for example, https://api.example.com)."
    );
  }

  if (parsedApiUrl.protocol !== "http:" && parsedApiUrl.protocol !== "https:") {
    throw new Error(
      "NEXT_PUBLIC_API_URL must use the http or https protocol."
    );
  }

  return configuredApiUrl.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  return resolveApiUrl();
}

/**
 * Normalized PizzaHub backend base URL without trailing slashes.
 * Throws clearly at startup when NEXT_PUBLIC_API_URL is not configured.
 */
export const API_URL = resolveApiUrl();

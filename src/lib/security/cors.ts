export function getAllowedAppOrigin(): string | null {
  const raw = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/**
 * Strict CORS headers for API routes: never returns wildcard "*",
 * only reflects Access-Control-Allow-Origin on an exact match with NEXT_PUBLIC_APP_URL.
 */
export function buildStrictCorsHeaders(
  requestOrigin: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
  };

  if (!requestOrigin) {
    return headers;
  }

  const allowedOrigin = getAllowedAppOrigin();
  if (allowedOrigin && requestOrigin === allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  return headers;
}

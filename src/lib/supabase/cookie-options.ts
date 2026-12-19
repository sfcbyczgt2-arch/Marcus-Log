import type { CookieOptions } from "@supabase/ssr";

function isSecureCookieEnv(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://")
  );
}

/**
 * Hardened defaults for custom server-only cookies (non-Supabase).
 */
export const STRICT_SERVER_COOKIE_DEFAULTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  get secure(): boolean {
    return isSecureCookieEnv();
  },
};

/**
 * Hardens cookie attributes for `@supabase/ssr` auth cookies (`Secure`, `SameSite=Lax`, `path=/`).
 *
 * NOTE: `httpOnly` is intentionally NOT forced to `true` on Supabase browser-shared `sb-*` cookies,
 * because `createBrowserClient` in `LoginForm.tsx` and `SecurityPanel.tsx` requires cookie access
 * for client-side WebAuthn Passkeys and TOTP MFA flows.
 */
export function hardenSupabaseCookieOptions(
  options?: CookieOptions
): CookieOptions {
  return {
    ...options,
    path: options?.path ?? "/",
    sameSite: options?.sameSite === "strict" ? "strict" : "lax",
    secure: isSecureCookieEnv(),
  };
}

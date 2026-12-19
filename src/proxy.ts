import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedUser, isPasskeyAmr } from "@/lib/auth/allowlist";
import { hardenSupabaseCookieOptions } from "@/lib/supabase/cookie-options";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import type { Database } from "@/types/database";

const PUBLIC_EXACT_PATHS = new Set([
  "/login",
  "/login/mfa",
  "/auth/signout",
  "/api/health",
  "/manifest.webmanifest",
  "/manifest.json",
  "/sw.js",
  "/favicon.ico",
]);

function isStaticOrPublicAsset(pathname: string): boolean {
  if (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico"
  ) {
    return true;
  }
  return false;
}

function isMachineAuthApiRoute(pathname: string): boolean {
  return pathname.startsWith("/api/cron/") || pathname.startsWith("/api/webhooks/");
}

function toCookieOptions(
  cookie: ReturnType<NextResponse["cookies"]["getAll"]>[number]
) {
  return hardenSupabaseCookieOptions({
    ...cookie,
    expires:
      typeof cookie.expires === "number"
        ? new Date(cookie.expires)
        : cookie.expires,
  });
}

function redirectWithCookies(
  target: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(target);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie.name, cookie.value, toCookieOptions(cookie));
  });
  redirectResponse.headers.set("Cache-Control", "private, no-store");
  return redirectResponse;
}

function jsonWithCookies(
  body: Record<string, unknown>,
  status: number,
  sourceResponse: NextResponse
): NextResponse {
  const res = NextResponse.json(body, { status });
  sourceResponse.cookies.getAll().forEach((cookie) => {
    res.cookies.set(cookie.name, cookie.value, toCookieOptions(cookie));
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (isStaticOrPublicAsset(pathname)) {
    return NextResponse.next();
  }

  // Machine-authenticated routes enforce timing-safe bearer auth + circuit breaker on line 1
  if (isMachineAuthApiRoute(pathname)) {
    const res = NextResponse.next({ request });
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    if (pathname === "/api/health") {
      return NextResponse.json(
        { status: "degraded", database: "degraded", timestamp: new Date().toISOString() },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { status: "degraded", error: "Service unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (pathname === "/login") {
      supabaseResponse.headers.set("Cache-Control", "private, no-store");
      return supabaseResponse;
    }

    const unavailableUrl = request.nextUrl.clone();
    unavailableUrl.pathname = "/login";
    unavailableUrl.search = "?error=unavailable";
    return redirectWithCookies(unavailableUrl, supabaseResponse);
  }

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(
              name,
              value,
              hardenSupabaseCookieOptions(options)
            )
          );
        },
      },
    }
  );

  // Cryptographically verify user & session against Supabase Auth server (SECURITY.md §1)
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  const isApiRoute = pathname.startsWith("/api/");

  // 1. Unauthenticated requests
  if (userError || !user) {
    if (
      pathname === "/login" ||
      pathname === "/api/health" ||
      pathname === "/auth/signout"
    ) {
      return supabaseResponse;
    }

    if (isApiRoute) {
      return jsonWithCookies({ error: "Unauthorized" }, 401, supabaseResponse);
    }

    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  // 2. Single-User Allowlist check
  if (!isAllowedUser({ id: user.id, email: user.email })) {
    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "auth_allowlist_failed",
      severity: "warn",
      source: "proxy",
      metadata: { path: pathname },
    });
    await supabase.auth.signOut({ scope: "local" });

    if (isApiRoute) {
      return jsonWithCookies({ error: "Forbidden" }, 403, supabaseResponse);
    }

    if (pathname === "/login" && searchParams.get("error") === "forbidden") {
      return supabaseResponse;
    }

    const forbiddenUrl = request.nextUrl.clone();
    forbiddenUrl.pathname = "/login";
    forbiddenUrl.search = "?error=forbidden";
    return redirectWithCookies(forbiddenUrl, supabaseResponse);
  }

  // 3. Enforce AAL2 / TOTP when user signed in via password and has TOTP enrolled,
  // while letting Passkey (WebAuthn) sessions proceed directly.
  const [{ data: claimsData }, { data: aalData }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  const amr = claimsData?.claims?.amr ?? aalData?.currentAuthenticationMethods;
  const needsMfa =
    aalData?.nextLevel === "aal2" &&
    aalData?.currentLevel !== "aal2" &&
    !isPasskeyAmr(amr);

  if (needsMfa) {
    if (pathname === "/login/mfa" || pathname === "/auth/signout") {
      supabaseResponse.headers.set("Cache-Control", "private, no-store");
      return supabaseResponse;
    }

    if (isApiRoute && pathname !== "/api/health") {
      return jsonWithCookies(
        { error: "MFA verification required" },
        403,
        supabaseResponse
      );
    }

    if (!PUBLIC_EXACT_PATHS.has(pathname) || pathname === "/login") {
      const mfaUrl = request.nextUrl.clone();
      mfaUrl.pathname = "/login/mfa";
      mfaUrl.search = "";
      return redirectWithCookies(mfaUrl, supabaseResponse);
    }
  }

  // 4. Already authenticated & verified users visiting /login or /login/mfa -> /heute
  if (!needsMfa && (pathname === "/login" || pathname === "/login/mfa")) {
    const appUrl = request.nextUrl.clone();
    appUrl.pathname = "/heute";
    appUrl.search = "";
    return redirectWithCookies(appUrl, supabaseResponse);
  }

  if (pathname !== "/api/health") {
    supabaseResponse.headers.set("Cache-Control", "private, no-store");
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw\\.js|manifest\\.webmanifest|manifest\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

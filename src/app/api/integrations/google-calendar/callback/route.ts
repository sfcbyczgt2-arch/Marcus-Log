import { NextResponse, type NextRequest } from "next/server";
import { AuthError, requireAuthorizedApiUser } from "@/lib/auth/session";
import { buildAad, decryptSecret, encryptSecret } from "@/lib/crypto";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { logServerError } from "@/lib/security/errors";
import { timingSafeSecretEqual } from "@/lib/security/timing-safe";
import { STRICT_SERVER_COOKIE_DEFAULTS } from "@/lib/supabase/cookie-options";
import type { GoogleCalendarSecretPayload } from "@/lib/calendar/free-busy";

export const dynamic = "force-dynamic";

const OAUTH_COOKIE_NAME = "ml_gcal_oauth";

interface OauthStateCookie {
  userId: string;
  state: string;
  codeVerifier: string;
  exp: number;
}

export async function GET(request: NextRequest) {
  let supabase: Awaited<ReturnType<typeof requireAuthorizedApiUser>>["supabase"];
  let user: Awaited<ReturnType<typeof requireAuthorizedApiUser>>["user"];
  try {
    ({ supabase, user } = await requireAuthorizedApiUser());
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: status === 403 ? "Forbidden" : "Unauthorized" },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin).replace(
    /\/+$/,
    ""
  );
  const redirectWithClear = (query: string) => {
    const res = NextResponse.redirect(
      `${appUrl}/einstellungen?tab=integrationen&${query}`,
      { status: 302 }
    );
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set(OAUTH_COOKIE_NAME, "", {
      ...STRICT_SERVER_COOKIE_DEFAULTS,
      maxAge: 0,
    });
    return res;
  };

  const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) {
    return redirectWithClear("cal_error=oauth_not_configured");
  }

  const code = request.nextUrl.searchParams.get("code") ?? "";
  const queryState = request.nextUrl.searchParams.get("state") ?? "";
  const encryptedCookie = request.cookies.get(OAUTH_COOKIE_NAME)?.value ?? "";

  if (!code || !queryState || !encryptedCookie) {
    return redirectWithClear("cal_error=invalid_callback");
  }

  let cookiePayload: OauthStateCookie;
  try {
    cookiePayload = JSON.parse(
      decryptSecret(
        encryptedCookie,
        buildAad(user.id, "oauth_cookie", "google_calendar")
      )
    ) as OauthStateCookie;
  } catch {
    return redirectWithClear("cal_error=invalid_state");
  }

  if (
    cookiePayload.userId !== user.id ||
    !Number.isFinite(cookiePayload.exp) ||
    cookiePayload.exp < Date.now() ||
    !timingSafeSecretEqual(queryState, cookiePayload.state)
  ) {
    return redirectWithClear("cal_error=invalid_state");
  }

  try {
    const redirectUri = `${appUrl}/api/integrations/google-calendar/callback`;
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      code_verifier: cookiePayload.codeVerifier,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!tokenRes.ok) {
      logServerError("google_oauth_token_exchange", { status: tokenRes.status });
      return redirectWithClear("cal_error=exchange_failed");
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };

    if (!tokenData.refresh_token) {
      return redirectWithClear("cal_error=missing_refresh_token");
    }

    const expiresInMs = Math.max(60, Number(tokenData.expires_in ?? 3600)) * 1000;
    const secretPayload: GoogleCalendarSecretPayload = {
      provider: "google_calendar",
      refreshToken: tokenData.refresh_token,
      accessToken: tokenData.access_token,
      expiresAtMs: Date.now() + expiresInMs - 60_000,
    };

    const encryptedPayload = encryptSecret(
      JSON.stringify(secretPayload),
      buildAad(user.id, "encrypted_integrations", "encrypted_payload")
    );

    const { error: upsertErr } = await supabase
      .from("encrypted_integrations")
      .upsert(
        {
          user_id: user.id,
          provider: "google_calendar",
          encrypted_payload: encryptedPayload,
          status: "connected",
          last_synced_at: new Date().toISOString(),
          error_summary: null,
        },
        { onConflict: "user_id,provider" }
      );

    if (upsertErr) {
      logServerError("google_oauth_upsert", upsertErr);
      return redirectWithClear("cal_error=save_failed");
    }

    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "integration_or_secret_changed",
      severity: "info",
      source: "google_calendar_oauth",
      metadata: { provider: "google_calendar", action: "connected" },
    });

    return redirectWithClear("cal_connected=1");
  } catch (err) {
    logServerError("google_oauth_callback", err);
    return redirectWithClear("cal_error=exchange_failed");
  }
}

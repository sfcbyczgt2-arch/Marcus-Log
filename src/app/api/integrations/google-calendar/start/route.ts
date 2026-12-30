import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AuthError, requireAuthorizedApiUser } from "@/lib/auth/session";
import { buildAad, encryptSecret } from "@/lib/crypto";
import { STRICT_SERVER_COOKIE_DEFAULTS } from "@/lib/supabase/cookie-options";

export const dynamic = "force-dynamic";

const OAUTH_COOKIE_NAME = "ml_gcal_oauth";

export async function GET(request: NextRequest) {
  let user: Awaited<ReturnType<typeof requireAuthorizedApiUser>>["user"];
  try {
    ({ user } = await requireAuthorizedApiUser());
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: status === 403 ? "Forbidden" : "Unauthorized" },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin).replace(
    /\/+$/,
    ""
  );

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${appUrl}/einstellungen?tab=integrationen&cal_error=oauth_not_configured`,
      { status: 302 }
    );
  }

  const state = randomBytes(24).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier, "utf8")
    .digest("base64url");

  const cookiePayload = encryptSecret(
    JSON.stringify({
      userId: user.id,
      state,
      codeVerifier,
      exp: Date.now() + 10 * 60 * 1000,
    }),
    buildAad(user.id, "oauth_cookie", "google_calendar")
  );

  const redirectUri = `${appUrl}/api/integrations/google-calendar/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set(
    "scope",
    "https://www.googleapis.com/auth/calendar.readonly"
  );
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  const response = NextResponse.redirect(authUrl.toString(), { status: 302 });
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(OAUTH_COOKIE_NAME, cookiePayload, {
    ...STRICT_SERVER_COOKIE_DEFAULTS,
    maxAge: 600,
  });
  return response;
}

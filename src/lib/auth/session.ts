import "server-only";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isAllowedUser, isPasskeyAmr } from "@/lib/auth/allowlist";
import { ensureUserSeeded } from "@/lib/seed/ensure-user-seeded";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";

export class AuthError extends Error {
  readonly status: 401 | 403;
  constructor(message: string, status: 401 | 403) {
    super(message);
    this.status = status;
  }
}

export interface AuthorizedContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User;
}

/**
 * Defense-in-depth guard for Server Components & Server Actions.
 * Verifies user via Supabase Auth server, checks Single-User Allowlist,
 * enforces TOTP AAL2 for non-passkey logins, and auto-seeds on first login.
 */
export async function requireAuthorizedUser(options?: {
  skipAutoSeed?: boolean;
}): Promise<AuthorizedContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  if (!isAllowedUser({ id: user.id, email: user.email })) {
    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "auth_allowlist_failed",
      severity: "warn",
      source: "session_guard",
    });
    redirect("/login?error=forbidden");
  }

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
    redirect("/login/mfa");
  }

  if (!options?.skipAutoSeed) {
    await ensureUserSeeded(supabase, user.id);
  }

  return { supabase, user };
}

/**
 * Non-redirecting guard for API route handlers.
 */
export async function requireAuthorizedApiUser(): Promise<AuthorizedContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthError("Nicht angemeldet.", 401);
  }

  if (!isAllowedUser({ id: user.id, email: user.email })) {
    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "auth_allowlist_failed",
      severity: "warn",
      source: "session_guard",
    });
    throw new AuthError("Zugriff verweigert (Allowlist).", 403);
  }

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
    throw new AuthError("TOTP-Bestätigung erforderlich.", 403);
  }

  return { supabase, user };
}

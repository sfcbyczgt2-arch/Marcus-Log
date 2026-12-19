/**
 * Shared error sanitization helpers (safe for server, CLI scripts, and client components).
 * Never exposes raw Postgres, Supabase, or stack trace details to users or logs.
 */

export type AuthErrorContext = "login" | "mfa" | "passkey" | "totp";

const AUTH_FALLBACKS: Record<AuthErrorContext, string> = {
  login:
    "Anmeldung fehlgeschlagen. Bitte prüfe deine Eingaben oder versuche es erneut.",
  mfa: "Bestätigung fehlgeschlagen. Bitte prüfe den 6-stelligen Code.",
  passkey: "Passkey-Vorgang konnte nicht abgeschlossen werden.",
  totp: "TOTP-Vorgang fehlgeschlagen. Bitte prüfe den 6-stelligen Code.",
};

export function extractErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const rec = err as { code?: unknown; status?: unknown };
  if (typeof rec.code === "string" || typeof rec.code === "number") {
    return String(rec.code).slice(0, 64);
  }
  if (typeof rec.status === "number" || typeof rec.status === "string") {
    return String(rec.status).slice(0, 64);
  }
  return null;
}

export function logServerError(context: string, err: unknown): void {
  const payload = {
    level: "error",
    context,
    code: extractErrorCode(err),
    name: err instanceof Error ? err.name : "UnknownError",
  };
  console.error(JSON.stringify(payload));
}

export function toSafeClientError(
  err: unknown,
  fallbackMessage: string,
  context?: string
): string {
  if (typeof window === "undefined") {
    logServerError(context ?? "app_error", err);
  }
  return fallbackMessage;
}

export function mapSafeSupabaseAuthError(
  err: unknown,
  context: AuthErrorContext
): string {
  const code = (extractErrorCode(err) ?? "").toLowerCase();
  const rawMessage =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  const probe = `${code} ${rawMessage}`.toLowerCase();

  if (probe.includes("passkey_disabled")) {
    return "Passkeys sind im Supabase Dashboard unter Authentication → Passkeys noch nicht aktiviert.";
  }
  if (probe.includes("webauthn_credential_not_found")) {
    return "Für dieses Gerät ist noch kein Passkey registriert. Melde dich einmalig über den E-Mail-Fallback an und hinterlege deinen Passkey in den Einstellungen.";
  }
  if (
    probe.includes("ceremony_aborted") ||
    probe.includes("notallowederror") ||
    probe.includes("abort")
  ) {
    return "Die Passkey-Abfrage wurde abgebrochen. Du kannst es erneut versuchen oder den TOTP-Fallback nutzen.";
  }
  if (
    probe.includes("invalid_credentials") ||
    probe.includes("invalid login credentials")
  ) {
    return "E-Mail-Adresse oder Passwort stimmt nicht.";
  }
  if (
    probe.includes("mfa_verification_failed") ||
    probe.includes("invalid totp")
  ) {
    return "Der 6-stellige TOTP-Code ist ungültig oder abgelaufen.";
  }
  if (
    probe.includes("over_request_rate_limit") ||
    probe.includes("too_many_requests") ||
    code === "429"
  ) {
    return "Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.";
  }

  return AUTH_FALLBACKS[context];
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function mapAuthError(codeOrMsg: string): string {
  const lower = codeOrMsg.toLowerCase();
  if (lower.includes("passkey_disabled")) {
    return "Passkey-Anmeldung ist in diesem Supabase-Projekt noch nicht aktiviert. Nutze bitte vorübergehend den E-Mail-/Passwort-Login oder aktiviere Passkeys im Supabase Dashboard.";
  }
  if (lower.includes("webauthn_credential_not_found")) {
    return "Für dieses Gerät ist noch kein Passkey registriert. Melde dich einmalig über den E-Mail-Fallback an und hinterlege deinen Passkey in den Einstellungen.";
  }
  if (
    lower.includes("ceremony_aborted") ||
    lower.includes("notallowederror") ||
    lower.includes("abort")
  ) {
    return "Die Passkey-Abfrage wurde abgebrochen. Du kannst es erneut versuchen oder den TOTP-Fallback nutzen.";
  }
  if (lower.includes("invalid login credentials")) {
    return "E-Mail-Adresse oder Passwort stimmt nicht.";
  }
  return `Anmeldung fehlgeschlagen: ${codeOrMsg}`;
}

export function LoginForm({
  initialError,
  passkeysEnabled = true,
}: {
  initialError?: string;
  passkeysEnabled?: boolean;
}) {
  const router = useRouter();
  const [supabase] = React.useState(() => createClient());

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPasswordFallback, setShowPasswordFallback] = React.useState(false);
  const [isPasskeyLoading, setIsPasskeyLoading] = React.useState(false);
  const [isPasswordLoading, setIsPasswordLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(() => {
    if (initialError === "forbidden") {
      return "Zugriff verweigert: Dieses Journal ist exklusiv für Marcus' autorisiertes Konto freigeschaltet.";
    }
    return null;
  });

  const conditionalAbortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (!passkeysEnabled) return;
    let active = true;

    async function initConditionalUi() {
      if (
        typeof window === "undefined" ||
        typeof PublicKeyCredential === "undefined" ||
        typeof PublicKeyCredential.isConditionalMediationAvailable !== "function"
      ) {
        return;
      }

      try {
        const available =
          await PublicKeyCredential.isConditionalMediationAvailable();
        if (!available || !active) return;

        const controller = new AbortController();
        conditionalAbortRef.current = controller;

        const { data, error } = await supabase.auth.signInWithPasskey({
          options: {
            mediation: "conditional",
            signal: controller.signal,
          },
        });

        if (!active || controller.signal.aborted) return;

        if (!error && data?.session) {
          router.replace("/heute");
          router.refresh();
        }
      } catch {
        // Conditional UI stays silent if cancelled or unsupported
      }
    }

    initConditionalUi();

    return () => {
      active = false;
      conditionalAbortRef.current?.abort();
    };
  }, [passkeysEnabled, router, supabase]);

  async function handlePasskeySignIn() {
    if (!passkeysEnabled) {
      setErrorMessage(
        "Passkeys sind in diesem Supabase-Projekt noch nicht aktiviert (Authentication -> Passkeys). Nutze solange den E-Mail-/Passwort-Login."
      );
      setShowPasswordFallback(true);
      return;
    }

    setErrorMessage(null);
    setIsPasskeyLoading(true);
    conditionalAbortRef.current?.abort();

    try {
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error) {
        setErrorMessage(
          mapAuthError((error as { code?: string }).code ?? error.message)
        );
        return;
      }

      if (data?.session) {
        router.replace("/heute");
        router.refresh();
      }
    } catch (err) {
      setErrorMessage(
        mapAuthError(err instanceof Error ? err.message : "Unbekannter Fehler")
      );
    } finally {
      setIsPasskeyLoading(false);
    }
  }

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setIsPasswordLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.session) {
        setErrorMessage(
          mapAuthError(error?.message ?? "Anmeldung nicht möglich.")
        );
        return;
      }

      const { data: aalData } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

      if (
        aalData?.nextLevel === "aal2" &&
        aalData?.currentLevel !== "aal2"
      ) {
        router.replace("/login/mfa");
        router.refresh();
        return;
      }

      router.replace("/heute");
      router.refresh();
    } catch (err) {
      setErrorMessage(
        mapAuthError(err instanceof Error ? err.message : "Unbekannter Fehler")
      );
    } finally {
      setIsPasswordLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-veto/30 bg-veto/8 p-3.5 text-sm text-veto"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="space-y-3">
        <Button
          type="button"
          size="lg"
          onClick={handlePasskeySignIn}
          disabled={isPasskeyLoading || isPasswordLoading}
          className="w-full justify-center gap-2.5 text-sm font-semibold"
        >
          <Fingerprint className="h-4 w-4" />
          {isPasskeyLoading ? "Passkey wird geprüft …" : "Mit Passkey anmelden"}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Face ID / Touch ID (iPhone &amp; iPad), Windows Hello oder Cross-Device
          QR-Code am PC.
        </p>
      </div>

      <div className="border-t border-border pt-4">
        <button
          type="button"
          onClick={() => setShowPasswordFallback((prev) => !prev)}
          aria-expanded={showPasswordFallback}
          className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            E-Mail &amp; Passwort (TOTP-Fallback)
          </span>
          {showPasswordFallback ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        <div
          className={
            showPasswordFallback ? "mt-3 space-y-3.5" : "sr-only"
          }
        >
          <form onSubmit={handlePasswordSignIn} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">E-Mail-Adresse</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username webauthn"
                placeholder="marcuspleissner@googlemail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required={showPasswordFallback}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Passwort</Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={showPasswordFallback}
              />
            </div>

            <Button
              type="submit"
              variant="secondary"
              disabled={isPasswordLoading || isPasskeyLoading}
              className="w-full"
            >
              <Lock className="h-3.5 w-3.5" />
              {isPasswordLoading ? "Wird angemeldet …" : "Anmelden"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

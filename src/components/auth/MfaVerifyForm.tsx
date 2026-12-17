"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldAlert, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function MfaVerifyForm() {
  const router = useRouter();
  const [supabase] = React.useState(() => createClient());
  const [code, setCode] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isVerifying, setIsVerifying] = React.useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setIsVerifying(true);

    try {
      const { data: factors, error: listErr } =
        await supabase.auth.mfa.listFactors();

      if (listErr) {
        setErrorMsg(`MFA-Faktoren konnten nicht geladen werden: ${listErr.message}`);
        return;
      }

      const totpFactor = factors?.totp?.find((f) => f.status === "verified");
      if (!totpFactor) {
        router.replace("/heute");
        router.refresh();
        return;
      }

      const { data: challenge, error: challengeErr } =
        await supabase.auth.mfa.challenge({ factorId: totpFactor.id });

      if (challengeErr || !challenge) {
        setErrorMsg(
          `Challenge fehlgeschlagen: ${challengeErr?.message ?? "Unbekannt"}`
        );
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challenge.id,
        code: code.trim(),
      });

      if (verifyErr) {
        setErrorMsg("Der 6-stellige Authenticator-Code ist ungültig oder abgelaufen.");
        return;
      }

      router.replace("/heute");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Prüfung fehlgeschlagen.");
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-veto/30 bg-veto/8 p-3.5 text-sm text-veto"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="totp-code">6-stelliger Authenticator-Code</Label>
          <Input
            id="totp-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="text-center font-mono text-lg tracking-[0.35em] tabular-nums"
            required
          />
        </div>

        <Button
          type="submit"
          disabled={isVerifying || code.length !== 6}
          className="w-full"
        >
          <ShieldCheck className="h-4 w-4" />
          {isVerifying ? "Code wird geprüft …" : "Anmeldung bestätigen"}
        </Button>
      </form>

      <form action="/auth/signout" method="post" className="pt-2">
        <Button type="submit" variant="ghost" size="sm" className="w-full">
          <LogOut className="h-3.5 w-3.5" />
          Abmelden und zurück zum Login
        </Button>
      </form>
    </div>
  );
}

"use client";

import * as React from "react";
import QRCode from "qrcode";
import {
  Check,
  Edit3,
  Fingerprint,
  KeyRound,
  LogOut,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PasskeyItem {
  id: string;
  friendly_name?: string;
  created_at: string;
  last_used_at?: string;
}

interface TotpFactorItem {
  id: string;
  friendly_name?: string;
  status: string;
  created_at: string;
}

export function SecurityPanel({ userEmail }: { userEmail: string }) {
  const [supabase] = React.useState(() => createClient());

  const [passkeys, setPasskeys] = React.useState<PasskeyItem[]>([]);
  const [passkeyStatus, setPasskeyStatus] = React.useState<string | null>(null);
  const [passkeyError, setPasskeyError] = React.useState<string | null>(null);
  const [isPasskeyBusy, setIsPasskeyBusy] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState("");

  const [totpFactors, setTotpFactors] = React.useState<TotpFactorItem[]>([]);
  const [enrollData, setEnrollData] = React.useState<{
    factorId: string;
    secret: string;
    qrDataUrl: string;
  } | null>(null);
  const [totpCode, setTotpCode] = React.useState("");
  const [totpStatus, setTotpStatus] = React.useState<string | null>(null);
  const [totpError, setTotpError] = React.useState<string | null>(null);
  const [isTotpBusy, setIsTotpBusy] = React.useState(false);

  const loadSecurityFactors = React.useCallback(async () => {
    try {
      const { data: pkData, error: pkErr } = await supabase.auth.passkey.list();
      if (pkErr) {
        const code = (pkErr as { code?: string }).code ?? pkErr.message;
        if (String(code).includes("passkey_disabled")) {
          setPasskeyError(
            "Passkeys sind im Supabase Dashboard unter Authentication -> Passkeys noch nicht aktiviert."
          );
        } else {
          setPasskeyError(pkErr.message);
        }
      } else {
        setPasskeys(pkData ?? []);
        setPasskeyError(null);
      }
    } catch {
      setPasskeyError("Passkeys konnten nicht geladen werden.");
    }

    try {
      const { data: mfaData, error: mfaErr } =
        await supabase.auth.mfa.listFactors();
      if (!mfaErr && mfaData) {
        const allTotp = mfaData.all.filter((f) => f.factor_type === "totp");
        setTotpFactors(allTotp);
      }
    } catch {
      // Ignore silent list error
    }
  }, [supabase]);

  React.useEffect(() => {
    let cancelled = false;

    async function init() {
      const [pkRes, mfaRes] = await Promise.allSettled([
        supabase.auth.passkey.list(),
        supabase.auth.mfa.listFactors(),
      ]);

      if (cancelled) return;

      if (pkRes.status === "fulfilled") {
        const { data: pkData, error: pkErr } = pkRes.value;
        if (pkErr) {
          const code = (pkErr as { code?: string }).code ?? pkErr.message;
          setPasskeyError(
            String(code).includes("passkey_disabled")
              ? "Passkeys sind im Supabase Dashboard unter Authentication -> Passkeys noch nicht aktiviert."
              : pkErr.message
          );
        } else {
          setPasskeys(pkData ?? []);
          setPasskeyError(null);
        }
      } else {
        setPasskeyError("Passkeys konnten nicht geladen werden.");
      }

      if (mfaRes.status === "fulfilled" && !mfaRes.value.error && mfaRes.value.data) {
        setTotpFactors(
          mfaRes.value.data.all.filter((f) => f.factor_type === "totp")
        );
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function handleRegisterPasskey() {
    setPasskeyError(null);
    setPasskeyStatus(null);
    setIsPasskeyBusy(true);
    try {
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) {
        const code = (error as { code?: string }).code ?? error.message;
        if (String(code).includes("passkey_disabled")) {
          setPasskeyError(
            "Bitte aktiviere Passkeys zunächst im Supabase Dashboard (Authentication -> Passkeys)."
          );
        } else {
          setPasskeyError(`Passkey-Registrierung fehlgeschlagen: ${error.message}`);
        }
        return;
      }
      setPasskeyStatus(
        `Neuer Passkey gespeichert (${data?.friendly_name ?? "Gerät"}).`
      );
      await loadSecurityFactors();
    } catch (err) {
      setPasskeyError(
        err instanceof Error
          ? err.message
          : "Passkey-Registrierung abgebrochen."
      );
    } finally {
      setIsPasskeyBusy(false);
    }
  }

  async function handleRenamePasskey(passkeyId: string) {
    if (!editingName.trim()) return;
    setIsPasskeyBusy(true);
    setPasskeyError(null);
    try {
      const { error } = await supabase.auth.passkey.update({
        passkeyId,
        friendlyName: editingName.trim().slice(0, 120),
      });
      if (error) {
        setPasskeyError(error.message);
      } else {
        setEditingId(null);
        setEditingName("");
        setPasskeyStatus("Passkey-Name aktualisiert.");
        await loadSecurityFactors();
      }
    } finally {
      setIsPasskeyBusy(false);
    }
  }

  async function handleDeletePasskey(passkeyId: string) {
    setIsPasskeyBusy(true);
    setPasskeyError(null);
    try {
      const { error } = await supabase.auth.passkey.delete({ passkeyId });
      if (error) {
        setPasskeyError(error.message);
      } else {
        setPasskeyStatus("Passkey entfernt.");
        await loadSecurityFactors();
      }
    } finally {
      setIsPasskeyBusy(false);
    }
  }

  async function handleStartTotpEnroll() {
    setTotpError(null);
    setTotpStatus(null);
    setIsTotpBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Marcus Log TOTP (${new Date().toLocaleDateString("de-DE")})`,
      });

      if (error || !data || data.type !== "totp") {
        setTotpError(error?.message ?? "TOTP konnte nicht gestartet werden.");
        return;
      }

      const qrDataUrl = await QRCode.toDataURL(data.totp.uri, {
        width: 220,
        margin: 1,
      });

      setEnrollData({
        factorId: data.id,
        secret: data.totp.secret,
        qrDataUrl,
      });
    } catch (err) {
      setTotpError(
        err instanceof Error ? err.message : "TOTP-Setup fehlgeschlagen."
      );
    } finally {
      setIsTotpBusy(false);
    }
  }

  async function handleVerifyTotpEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollData) return;
    setTotpError(null);
    setIsTotpBusy(true);

    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.factorId,
        code: totpCode.trim(),
      });

      if (error) {
        setTotpError("Ungültiger 6-stelliger Code. Bitte erneut prüfen.");
        return;
      }

      setEnrollData(null);
      setTotpCode("");
      setTotpStatus("TOTP-Fallback erfolgreich aktiviert (AAL2 bereit).");
      await loadSecurityFactors();
    } finally {
      setIsTotpBusy(false);
    }
  }

  async function handleUnenrollTotp(factorId: string) {
    setIsTotpBusy(true);
    setTotpError(null);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) {
        setTotpError(error.message);
      } else {
        setTotpStatus("TOTP-Faktor entfernt.");
        await loadSecurityFactors();
      }
    } finally {
      setIsTotpBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Passkeys */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Fingerprint className="h-4 w-4 text-health" />
                Passkeys (WebAuthn)
              </CardTitle>
              <Badge variant="health">{passkeys.length} aktiv</Badge>
            </div>
            <CardDescription>
              Face ID / Touch ID (iPhone &amp; iPad), Windows Hello oder
              Cross-Device QR-Passkey am Firmen-PC.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {passkeyError && (
              <div className="flex items-start gap-2 rounded-xl border border-caution/30 bg-caution/10 p-3 text-xs text-caution">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{passkeyError}</span>
              </div>
            )}
            {passkeyStatus && (
              <div className="flex items-center gap-2 rounded-xl border border-health/30 bg-health/10 p-3 text-xs text-health">
                <Check className="h-4 w-4 shrink-0" />
                <span>{passkeyStatus}</span>
              </div>
            )}

            <div className="space-y-2">
              {passkeys.length === 0 ? (
                <p className="rounded-xl border border-border bg-background/60 p-3 text-xs text-muted-foreground">
                  Noch kein Passkey für dieses Konto registriert.
                </p>
              ) : (
                passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3"
                  >
                    {editingId === pk.id ? (
                      <div className="flex flex-1 items-center gap-2">
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          placeholder="Gerätename (z. B. iPhone 16 Pro)"
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleRenamePasskey(pk.id)}
                          disabled={isPasskeyBusy}
                        >
                          Speichern
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <div className="text-sm font-medium">
                            {pk.friendly_name || "Unbenannter Passkey"}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            Erstellt:{" "}
                            {new Date(pk.created_at).toLocaleDateString("de-DE")}
                            {pk.last_used_at &&
                              ` · Zuletzt: ${new Date(pk.last_used_at).toLocaleDateString("de-DE")}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Passkey umbenennen"
                            onClick={() => {
                              setEditingId(pk.id);
                              setEditingName(pk.friendly_name ?? "");
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Passkey löschen"
                            onClick={() => handleDeletePasskey(pk.id)}
                            disabled={isPasskeyBusy}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-veto" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            <Button
              type="button"
              onClick={handleRegisterPasskey}
              disabled={isPasskeyBusy}
            >
              <Plus className="h-4 w-4" />
              Passkey für dieses Gerät hinzufügen
            </Button>
          </CardContent>
        </Card>

        {/* TOTP Fallback */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-endurance" />
                TOTP-MFA (Fallback)
              </CardTitle>
              <Badge variant="endurance">
                {totpFactors.filter((f) => f.status === "verified").length}{" "}
                verifiziert
              </Badge>
            </div>
            <CardDescription>
              Robuster Zweitfaktor per Authenticator-App für Firmen-PCs ohne
              Bluetooth/USB-Passkey-Freigabe.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {totpError && (
              <div className="flex items-start gap-2 rounded-xl border border-veto/30 bg-veto/10 p-3 text-xs text-veto">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{totpError}</span>
              </div>
            )}
            {totpStatus && (
              <div className="flex items-center gap-2 rounded-xl border border-health/30 bg-health/10 p-3 text-xs text-health">
                <Check className="h-4 w-4 shrink-0" />
                <span>{totpStatus}</span>
              </div>
            )}

            {totpFactors.length > 0 && (
              <div className="space-y-2">
                {totpFactors.map((factor) => (
                  <div
                    key={factor.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-background/60 p-3"
                  >
                    <div>
                      <div className="text-sm font-medium">
                        {factor.friendly_name || "Authenticator App"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Status:{" "}
                        {factor.status === "verified"
                          ? "Aktiv (verifiziert)"
                          : "Unbestätigt"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="TOTP-Faktor entfernen"
                      onClick={() => handleUnenrollTotp(factor.id)}
                      disabled={isTotpBusy}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-veto" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {enrollData ? (
              <form
                onSubmit={handleVerifyTotpEnroll}
                className="space-y-3 rounded-xl border border-border bg-background/70 p-4"
              >
                <div className="flex flex-col items-center gap-3 sm:flex-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={enrollData.qrDataUrl}
                    alt="TOTP QR-Code"
                    className="h-36 w-36 rounded-xl border border-border bg-white p-2"
                  />
                  <div className="space-y-2 text-xs text-muted-foreground">
                    <p>
                      Scanne den QR-Code in Apple Passwörter, 1Password oder
                      Google Authenticator und bestätige mit dem 6-stelligen
                      Code.
                    </p>
                    <p className="font-mono text-[11px] break-all text-foreground">
                      Secret: {enrollData.secret}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="enroll-totp-code">6-stelliger Code</Label>
                    <Input
                      id="enroll-totp-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="123456"
                      className="font-mono tracking-widest"
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isTotpBusy || totpCode.length !== 6}
                  >
                    Bestätigen
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setEnrollData(null)}
                  >
                    Abbrechen
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={handleStartTotpEnroll}
                disabled={isTotpBusy}
              >
                <Plus className="h-4 w-4" />
                TOTP-Authenticator einrichten
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Allowlist & Session */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-health" />
                Single-User-Allowlist &amp; Aktive Sitzung
              </CardTitle>
              <CardDescription>
                Angemeldet als <strong>{userEmail}</strong> · Jeder andere
                Account wird serverseitig mit 403 Forbidden abgewiesen.
              </CardDescription>
            </div>
            <form action="/auth/signout" method="post">
              <Button type="submit" variant="secondary">
                <LogOut className="h-4 w-4" />
                Abmelden
              </Button>
            </form>
          </div>
        </CardHeader>
      </Card>
    </div>
  );
}

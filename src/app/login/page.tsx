import type { Metadata } from "next";
import { BrandMark } from "@/components/shell/BrandMark";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { LoginForm } from "@/components/auth/LoginForm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Anmelden",
};

export const dynamic = "force-dynamic";

async function checkPasskeysEnabled(): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return false;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { passkeys_enabled?: boolean };
    return Boolean(json.passkeys_enabled);
  } catch {
    return false;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [params, passkeysEnabled] = await Promise.all([
    searchParams,
    checkPasskeysEnabled(),
  ]);

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle compact />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandMark />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Ruhiges Athleten-, Küchen- &amp; Gesundheits-Journal. Geschützter
            Einzelbenutzer-Zugang.
          </p>
        </div>

        <Card className="border-border/90">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Willkommen zurück, Marcus</CardTitle>
            <CardDescription>
              Melde dich per Passkey auf iPhone, iPad oder PC an.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm
              initialError={params.error}
              passkeysEnabled={passkeysEnabled}
            />
          </CardContent>
        </Card>

        <p className="text-center text-[11px] tracking-wide text-muted-foreground/80">
          Single-User-Allowlist aktiv · Keine öffentliche Registrierung
        </p>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import { Bike, Dumbbell, FileUp, HeartPulse, QrCode } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { MARCUS_USER_SETTINGS_SEED } from "@/lib/seed/marcus-seed-data";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review & Coach",
};

export default async function ReviewPage() {
  const { supabase, user } = await requireAuthorizedUser();

  const { data: settings } = await supabase
    .from("user_settings")
    .select("coach_start_context")
    .eq("user_id", user.id)
    .maybeSingle();

  const startContext =
    settings?.coach_start_context ??
    MARCUS_USER_SETTINGS_SEED.coach_start_context;

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Sonntags-Assistent &amp; 3er-Beratergremium
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Review &amp; Coach
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Side-by-Side-Arbeitsbereich für Papier-OCR, Daten-Check und
          verbindlichen 4-Schritte-Gremiumsbeschluss (ab Meilenstein 4).
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Paper OCR & Sunday Data Check */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileUp className="h-4 w-4 text-caution" />
                  Papier-Scan &amp; QR-Prüfung
                </CardTitle>
                <Badge variant="caution">Side-by-Side in M4</Badge>
              </div>
              <CardDescription>
                Foto des ausgefüllten DIN-A4-Blatts hochladen (Kamera oder Drag
                &amp; Drop). QR-Code ordnet `week_id` und `plan_id` exakt zu;
                Unleserlichkeiten (`low`/`medium` Confidence) werden links mit
                Zoom-Ausschnitt markiert.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/60 px-6 py-10 text-center">
                <QrCode className="h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">
                  Papierplan-Dropzone bereit ab Meilenstein 4
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Privater Bucket `paper-scans` bereits mit per-User-RLS
                  eingerichtet.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Initialer Start-Kontext (§5.5)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              {startContext}
            </CardContent>
          </Card>
        </div>

        {/* Right: 3-Coach Council Cards */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Dumbbell className="h-4 w-4 text-strength" />
                    Mark Lauren · Biomechanik &amp; Kraft
                  </CardTitle>
                  <Badge variant="strength">3s Exzentrik</Badge>
                </div>
                <CardDescription>
                  Direkt, klar, lösungsorientiert: Muskelschutz, Klimmzüge auf
                  Position 1, Rumpfstabilität, Ausgleich radspezifischer
                  Verkürzungen und realistische Alltagsdisziplin.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Bike className="h-4 w-4 text-endurance" />
                    Tadej Pogačar / Pogačar-Schule · Ausdauer
                  </CardTitle>
                  <Badge variant="endurance">Polarisierung</Badge>
                </div>
                <CardDescription>
                  Datengetrieben &amp; präzise: Warm-up &lt; 95 W, Z2-Disziplin
                  (&lt; 122 bpm), gezielter Sweet Spot, Kadenz, Watt/Puls-Effizienz
                  und Outdoor-/Tacx-Steuerung.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HeartPulse className="h-4 w-4 text-health" />
                    Dr. Tobias Weigl · Medizin, Ernährung &amp; Schlaf
                  </CardTitle>
                  <Badge variant="health">Veto-Recht</Badge>
                </div>
                <CardDescription>
                  Ruhig, empathisch, evidenzbasiert: Entzündungshemmende Landküche,
                  Blutzuckerstabilität, Schlafarchitektur (≥ 7,5 Std.) sowie
                  verbindliches Medizinisches Veto bei Infekt oder ZNS-Überlast.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

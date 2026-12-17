import { requireAuthorizedUser } from "@/lib/auth/session";
import { AppShell, type ShellNordsternSummary } from "@/components/shell/AppShell";
import { MARCUS_USER_SETTINGS_SEED } from "@/lib/seed/marcus-seed-data";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user } = await requireAuthorizedUser();

  const { data: settings } = await supabase
    .from("user_settings")
    .select(
      "display_name, baseline_weight_kg, target_weight_kg, baseline_ffm_kg, min_ffm_kg, current_ftp_w, target_ftp_w"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  const nordstern: ShellNordsternSummary = {
    displayName:
      settings?.display_name ?? MARCUS_USER_SETTINGS_SEED.display_name ?? "Marcus",
    baselineWeightKg:
      settings?.baseline_weight_kg !== undefined
        ? settings.baseline_weight_kg
        : (MARCUS_USER_SETTINGS_SEED.baseline_weight_kg ?? null),
    targetWeightKg:
      settings?.target_weight_kg ??
      MARCUS_USER_SETTINGS_SEED.target_weight_kg ??
      78.5,
    baselineFfmKg:
      settings?.baseline_ffm_kg !== undefined
        ? settings.baseline_ffm_kg
        : (MARCUS_USER_SETTINGS_SEED.baseline_ffm_kg ?? null),
    minFfmKg: settings?.min_ffm_kg ?? MARCUS_USER_SETTINGS_SEED.min_ffm_kg ?? 66.5,
    currentFtpW:
      settings?.current_ftp_w ?? MARCUS_USER_SETTINGS_SEED.current_ftp_w ?? 174,
    targetFtpW:
      settings?.target_ftp_w ?? MARCUS_USER_SETTINGS_SEED.target_ftp_w ?? 200,
  };

  return (
    <AppShell nordstern={nordstern} userEmail={user.email ?? ""}>
      {children}
    </AppShell>
  );
}

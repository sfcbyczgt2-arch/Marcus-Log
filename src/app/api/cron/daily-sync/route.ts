import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/security/cron-auth";
import { syncIntervalsIcuForUser } from "@/lib/integrations/intervals-icu";
import { logServerError } from "@/lib/security/errors";

export const dynamic = "force-dynamic";

const CRON_SOURCE = "cron:daily-sync";

export async function GET(request: NextRequest) {
  const auth = await verifyCronRequest(request, CRON_SOURCE);
  if (!auth.ok) return auth.response;

  const { data: rows, error } = await auth.admin
    .from("encrypted_integrations")
    .select("user_id")
    .eq("provider", "intervals_icu")
    .eq("status", "connected");

  if (error) {
    logServerError("cron_daily_sync_load_users", error);
    return NextResponse.json(
      { ok: false, error: "Sync failed." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  let syncedUsers = 0;
  let syncedWorkouts = 0;
  let syncedWellnessDays = 0;

  for (const row of rows ?? []) {
    const result = await syncIntervalsIcuForUser(auth.admin, row.user_id, {
      lookbackDays: 7,
    });
    if (result.ok) {
      syncedUsers += 1;
      syncedWorkouts += result.syncedWorkouts;
      syncedWellnessDays += result.syncedWellnessDays;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      syncedUsers,
      syncedWorkouts,
      syncedWellnessDays,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

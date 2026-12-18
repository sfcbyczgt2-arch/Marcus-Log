"use server";

import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { toSafeClientError } from "@/lib/security/errors";
import { dailyContextInputSchema, type DayMode } from "@/lib/validation/schemas";

export interface UpsertDailyModeResult {
  ok: boolean;
  dayMode?: DayMode;
  error?: string;
}

export async function upsertDailyMode(input: {
  date: string;
  day_mode: DayMode;
}): Promise<UpsertDailyModeResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = dailyContextInputSchema.safeParse(input);
  if (!parsed.success) {
    const hasUnknownKey = parsed.error.issues.some(
      (issue) => issue.code === "unrecognized_keys"
    );
    return {
      ok: false,
      error: hasUnknownKey
        ? "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt."
        : parsed.error.issues[0]?.message ?? "Ungültige Eingabe.",
    };
  }

  const { error } = await supabase.from("daily_context").upsert(
    {
      user_id: user.id,
      date: parsed.data.date,
      day_mode: parsed.data.day_mode,
    },
    { onConflict: "user_id,date" }
  );

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Tagesmodus konnte nicht gespeichert werden. Bitte versuche es erneut.",
        "upsertDailyMode"
      ),
    };
  }

  revalidatePath("/heute");
  return { ok: true, dayMode: parsed.data.day_mode };
}

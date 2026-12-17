import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "degraded",
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  let databaseReachable = false;

  try {
    if (secretKey) {
      const admin = createSupabaseClient<Database>(supabaseUrl, secretKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error } = await admin
        .from("user_settings")
        .select("user_id", { head: true, count: "exact" });
      databaseReachable = !error;
    } else {
      const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
        headers: { apikey: publishableKey },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      databaseReachable = res.ok;
    }
  } catch {
    databaseReachable = false;
  }

  return NextResponse.json(
    {
      status: databaseReachable ? "ok" : "degraded",
      database: databaseReachable ? "reachable" : "degraded",
      timestamp: new Date().toISOString(),
    },
    {
      status: databaseReachable ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

import { NextResponse, type NextRequest } from "next/server";
import { buildStrictCorsHeaders } from "@/lib/security/cors";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
    ...buildStrictCorsHeaders(request.headers.get("origin")),
  };

  if (!supabaseUrl || !publishableKey) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "degraded",
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers,
      }
    );
  }

  let databaseReachable = false;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    databaseReachable = res.ok;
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
      headers,
    }
  );
}

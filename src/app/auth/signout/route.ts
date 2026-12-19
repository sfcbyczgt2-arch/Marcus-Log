import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const scopeParam = request.nextUrl.searchParams.get("scope");
  const scope: "global" | "local" =
    scopeParam === "global" ? "global" : "local";

  const supabase = await createClient();
  await supabase.auth.signOut({ scope });

  const loginUrl = new URL("/login", request.url);
  const response = NextResponse.redirect(loginUrl, { status: 303 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

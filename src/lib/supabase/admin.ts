import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type IsolatedAdminPurpose = "cron" | "webhook" | "ai_usage_log";

/**
 * Isolated Supabase admin client (bypasses RLS!).
 *
 * SECURITY.md §2: Usage in regular app routes, Server Components, or Server Actions is FORBIDDEN.
 * Permitted exclusively inside isolated background jobs (Vercel Cron, verified Webhook handlers)
 * or strictly append-only AI usage logging inside `src/lib/ai/gemini-gateway.ts`.
 */
export function createIsolatedAdminClient(purpose: IsolatedAdminPurpose) {
  if (
    purpose !== "cron" &&
    purpose !== "webhook" &&
    purpose !== "ai_usage_log"
  ) {
    throw new Error(
      "Admin-Client ist ausschließlich für isolierte Cron-, Webhook- oder AI-Usage-Log-Jobs freigegeben."
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Server-Konfiguration für den isolierten Admin-Client ist unvollständig."
    );
  }

  return createSupabaseClient<Database>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

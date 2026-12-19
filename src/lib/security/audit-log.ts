import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/types/database";
import { logServerError } from "@/lib/security/errors";

export const SECURITY_AUDIT_EVENT_TYPES = [
  "auth_allowlist_failed",
  "machine_auth_rejected",
  "integration_or_secret_changed",
  "ai_usage_spike",
  "circuit_breaker_tripped",
  "hygiene_cleanup_executed",
] as const;

export type SecurityAuditEventType = (typeof SECURITY_AUDIT_EVENT_TYPES)[number];
export type SecurityAuditSeverity = "info" | "warn" | "critical";

const SENSITIVE_KEY_PATTERN =
  /token|secret|key|password|authorization|cookie|email|jwt|cipher/i;
const MAX_STRING_LEN = 120;

export function sanitizeAuditMetadata(
  meta?: Record<string, unknown>
): Record<string, string | number | boolean | null> {
  if (!meta) return {};
  const cleaned: Record<string, string | number | boolean | null> = {};

  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (value === null) {
      cleaned[key] = null;
    } else if (typeof value === "string") {
      cleaned[key] = value.slice(0, MAX_STRING_LEN);
    } else if (typeof value === "number") {
      cleaned[key] = Number.isFinite(value) ? value : null;
    } else if (typeof value === "boolean") {
      cleaned[key] = value;
    }
  }

  return cleaned;
}

export async function recordSecurityAuditEvent(params: {
  supabase: SupabaseClient<Database>;
  userId: string | null;
  eventType: SecurityAuditEventType;
  severity?: SecurityAuditSeverity;
  source: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const safeMetadata = sanitizeAuditMetadata(params.metadata);
    const safeSource = params.source.trim().slice(0, 64) || "unknown";

    const { error } = await params.supabase.from("security_audit_logs").insert({
      user_id: params.userId,
      event_type: params.eventType,
      severity: params.severity ?? "warn",
      source: safeSource,
      metadata_json: safeMetadata as NonNullable<Json>,
    });

    if (error) {
      logServerError("security_audit_logs_insert", error);
    }
  } catch (err) {
    logServerError("security_audit_logs_insert", err);
  }
}

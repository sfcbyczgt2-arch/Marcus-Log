import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/security/cron-auth";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { logServerError } from "@/lib/security/errors";

export const dynamic = "force-dynamic";

const HYGIENE_SOURCE = "cron:security-hygiene";
const CLEANUP_BUCKETS = ["paper-scans", "canteen-uploads"] as const;
const MAX_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const MIN_RETENTION_DAYS = 30;
const DEFAULT_RETENTION_DAYS = 90;

function parseRetentionDays(): number {
  const parsed = Number.parseInt(process.env.AUDIT_LOG_RETENTION_DAYS ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < MIN_RETENTION_DAYS) {
    return DEFAULT_RETENTION_DAYS;
  }
  return parsed;
}

function isOlderThan(timestamp: string | null | undefined, cutoffMs: number): boolean {
  if (!timestamp) return false;
  const ms = new Date(timestamp).getTime();
  return Number.isFinite(ms) && ms < cutoffMs;
}

export async function GET(request: NextRequest) {
  const auth = await verifyCronRequest(request, HYGIENE_SOURCE);
  if (!auth.ok) return auth.response;

  const cutoffMs = Date.now() - MAX_UPLOAD_AGE_MS;
  let deletedUploads = 0;

  for (const bucket of CLEANUP_BUCKETS) {
    const expiredPaths: string[] = [];

    const { data: rootEntries, error: rootErr } = await auth.admin.storage
      .from(bucket)
      .list("", { limit: 200 });

    if (rootErr) {
      logServerError(`hygiene_list_${bucket}`, rootErr);
      continue;
    }

    for (const entry of rootEntries ?? []) {
      if (entry.id === null) {
        const { data: childEntries, error: childErr } = await auth.admin.storage
          .from(bucket)
          .list(entry.name, { limit: 200 });

        if (childErr) {
          logServerError(`hygiene_list_${bucket}_folder`, childErr);
          continue;
        }

        for (const child of childEntries ?? []) {
          if (
            child.id !== null &&
            isOlderThan(child.created_at ?? child.updated_at, cutoffMs)
          ) {
            expiredPaths.push(`${entry.name}/${child.name}`);
          }
        }
      } else if (isOlderThan(entry.created_at ?? entry.updated_at, cutoffMs)) {
        expiredPaths.push(entry.name);
      }
    }

    if (expiredPaths.length > 0) {
      const { error: removeErr } = await auth.admin.storage
        .from(bucket)
        .remove(expiredPaths);

      if (removeErr) {
        logServerError(`hygiene_remove_${bucket}`, removeErr);
      } else {
        deletedUploads += expiredPaths.length;
      }
    }
  }

  const retentionDays = parseRetentionDays();
  const { data: purgedCount, error: rpcError } = await auth.admin.rpc(
    "purge_expired_security_audit_logs",
    { p_retention_days: retentionDays }
  );

  if (rpcError) {
    logServerError("hygiene_purge_audit_logs", rpcError);
    return NextResponse.json(
      { ok: false, error: "Hygiene cleanup failed." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const purgedAuditLogs = Number(purgedCount ?? 0);

  await recordSecurityAuditEvent({
    supabase: auth.admin,
    userId: null,
    eventType: "hygiene_cleanup_executed",
    severity: "info",
    source: HYGIENE_SOURCE,
    metadata: {
      deletedUploads,
      purgedAuditLogs,
      retentionDays,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      deletedUploads,
      purgedAuditLogs,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

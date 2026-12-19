import "server-only";
import { sanitizeAuditMetadata } from "@/lib/security/audit-log";
import { logServerError } from "@/lib/security/errors";

export type SecurityAlertCategory =
  | "circuit_breaker_auth"
  | "circuit_breaker_ai_budget";

const DEFAULT_ALERT_COOLDOWN_MS = 60 * 60 * 1000;
const lastAlertAt = new Map<string, number>();

export function isSafeAlertWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;

  const host = url.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0"
  ) {
    return false;
  }

  // Block private, loopback, and cloud-metadata IPv4 literals
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Exception-only security alerting with per-source cooldown deduplication.
 * Always emits structured critical JSON to server logs (no secrets/PII),
 * and optionally POSTs to SECURITY_ALERT_WEBHOOK_URL after SSRF validation.
 */
export async function sendSecurityExceptionAlert(params: {
  category: SecurityAlertCategory;
  source: string;
  summary: string;
  metadata?: Record<string, unknown>;
  cooldownMs?: number;
  nowMs?: number;
}): Promise<{ alerted: boolean; deduplicated: boolean }> {
  const nowMs = params.nowMs ?? Date.now();
  const cooldownMs = params.cooldownMs ?? DEFAULT_ALERT_COOLDOWN_MS;
  const dedupeKey = `${params.category}:${params.source}`;

  const prev = lastAlertAt.get(dedupeKey);
  if (prev !== undefined && nowMs - prev < cooldownMs) {
    return { alerted: false, deduplicated: true };
  }

  lastAlertAt.set(dedupeKey, nowMs);
  const safeMetadata = sanitizeAuditMetadata(params.metadata);

  const payload = {
    level: "critical" as const,
    alert: "SECURITY_EXCEPTION_ALERT" as const,
    category: params.category,
    source: params.source.slice(0, 64),
    summary: params.summary.slice(0, 240),
    metadata: safeMetadata,
    timestamp: new Date(nowMs).toISOString(),
  };

  console.error(JSON.stringify(payload));

  const webhookUrl = (process.env.SECURITY_ALERT_WEBHOOK_URL ?? "").trim();
  if (webhookUrl && isSafeAlertWebhookUrl(webhookUrl)) {
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
    } catch (err) {
      logServerError("security_alert_webhook", err);
    }
  }

  return { alerted: true, deduplicated: false };
}

export function resetAlertDedupeForTests(): void {
  lastAlertAt.clear();
}

import "server-only";

export interface RateLimitInput {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

const MAX_STORE_BUCKETS = 1000;
const buckets = new Map<string, number[]>();

function pruneExpired(nowMs: number, maxWindowMs: number): void {
  const cutoff = nowMs - maxWindowMs;
  for (const [key, timestamps] of buckets.entries()) {
    const valid = timestamps.filter((ts) => ts > cutoff);
    if (valid.length === 0) {
      buckets.delete(key);
    } else if (valid.length !== timestamps.length) {
      buckets.set(key, valid);
    }
  }
}

/**
 * Sliding-window in-memory rate limiter for Cron, Webhook, and Gemini endpoints.
 * Automatically prunes expired entries to bound memory usage.
 */
export function checkRateLimit(input: RateLimitInput): RateLimitResult {
  const nowMs = input.nowMs ?? Date.now();
  const windowMs = Math.max(1, input.windowMs);
  const limit = Math.max(0, input.limit);
  const cutoff = nowMs - windowMs;

  if (buckets.size >= MAX_STORE_BUCKETS) {
    pruneExpired(nowMs, windowMs);
  }

  const existing = (buckets.get(input.key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= limit) {
    const oldest = existing[0] ?? nowMs;
    const resetAtMs = oldest + windowMs;
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    buckets.set(input.key, existing);
    return {
      allowed: false,
      remaining: 0,
      resetAtMs,
      retryAfterSec,
    };
  }

  existing.push(nowMs);
  buckets.set(input.key, existing);

  const oldest = existing[0] ?? nowMs;
  const resetAtMs = oldest + windowMs;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.length),
    resetAtMs,
    retryAfterSec: 0,
  };
}

export function resetRateLimitStoreForTests(): void {
  buckets.clear();
}

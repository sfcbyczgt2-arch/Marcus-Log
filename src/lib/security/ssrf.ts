import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const ALLOWED_ICS_DOMAINS = [
  "icloud.com",
  "calendar.google.com",
  "googleusercontent.com",
  "outlook.office365.com",
  "outlook.live.com",
] as const;

export function normalizeCalendarFeedUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^webcal:\/\//i.test(trimmed)) {
    return "https://" + trimmed.slice("webcal://".length);
  }
  return trimmed;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = nums;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // multicast & reserved 224.0.0.0/4, 240.0.0.0/4
  return false;
}

/**
 * Returns true if the IP address is private, loopback, link-local, multicast,
 * reserved, IPv4-mapped private IPv6, or unparseable (fail-closed).
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(cleaned);

  if (version === 4) {
    return isPrivateOrReservedIpv4(cleaned);
  }

  if (version === 6) {
    // Unwrap IPv4-mapped IPv6 dotted form ::ffff:a.b.c.d
    const v4DottedMatch = cleaned.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (v4DottedMatch) {
      return isPrivateOrReservedIpv4(v4DottedMatch[1]);
    }
    // Unwrap IPv4-mapped IPv6 hex form ::ffff:7f00:1
    const v4HexMatch = cleaned.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (v4HexMatch) {
      const hi = Number.parseInt(v4HexMatch[1], 16);
      const lo = Number.parseInt(v4HexMatch[2], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIpv4(dotted);
    }

    if (cleaned === "::" || cleaned === "::1") return true;
    const firstHextetMatch = cleaned.match(/^([0-9a-f]{1,4}):/);
    if (!firstHextetMatch) {
      // Pure compressed form without leading non-zero hextet (e.g. ::2)
      return true;
    }
    const firstHextet = Number.parseInt(firstHextetMatch[1], 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA (incl. fd00::/8)
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }

  // Unparseable IP -> fail-closed
  return true;
}

/**
 * Validates an external URL against HTTPS-only, default port 443, no embedded
 * credentials, no IP literals, and a strict domain allowlist.
 */
export function validateExternalHttpsUrl(
  rawUrl: string,
  allowedDomains: readonly string[]
): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("SSRF_INVALID_URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("SSRF_INVALID_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("SSRF_PROTOCOL_BLOCKED");
  }

  if (parsed.username || parsed.password) {
    throw new Error("SSRF_CREDENTIALS_BLOCKED");
  }

  if (parsed.port !== "" && parsed.port !== "443") {
    throw new Error("SSRF_PORT_BLOCKED");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host.endsWith(".") || host === "localhost" || host.endsWith(".local")) {
    throw new Error("SSRF_HOST_BLOCKED");
  }

  // Block raw IP literals (IPv4 or bracketed IPv6)
  const strippedHost = host.replace(/^\[|\]$/g, "");
  if (isIP(strippedHost) !== 0) {
    throw new Error("SSRF_IP_LITERAL_BLOCKED");
  }

  const isAllowed = allowedDomains.some((domain) => {
    const normalized = domain.toLowerCase();
    return host === normalized || host.endsWith(`.${normalized}`);
  });

  if (!isAllowed) {
    throw new Error("SSRF_DOMAIN_NOT_ALLOWED");
  }

  return parsed;
}

export interface SafeFetchTextOptions {
  allowedDomains: readonly string[];
  maxBytes?: number;
  timeoutMs?: number;
  headers?: Record<string, string>;
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string }>>;
}

/**
 * SSRF-hardened GET fetcher:
 * 1. Validates URL protocol, port, credentials, and domain allowlist.
 * 2. Resolves DNS and blocks any private, loopback, link-local, or reserved IP.
 * 3. Refuses HTTP redirects (`redirect: "error"`).
 * 4. Enforces timeout and streaming byte cap (default 1 MB).
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchTextOptions
): Promise<string> {
  const url = validateExternalHttpsUrl(rawUrl, options.allowedDomains);
  const maxBytes = options.maxBytes ?? 1_048_576;
  const timeoutMs = options.timeoutMs ?? 8000;

  const resolver =
    options.dnsLookup ??
    ((hostname: string) => lookup(hostname, { all: true, verbatim: true }));

  const records = await resolver(url.hostname);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("SSRF_DNS_EMPTY");
  }

  if (records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error("SSRF_BLOCKED_IP");
  }

  const response = await fetch(url.toString(), {
    method: "GET",
    redirect: "error",
    headers: options.headers,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`UPSTREAM_HTTP_${response.status}`);
  }

  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new Error("RESPONSE_TOO_LARGE");
    }
  }

  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new Error("RESPONSE_TOO_LARGE");
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("RESPONSE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8").decode(combined);
}

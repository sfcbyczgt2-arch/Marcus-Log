import "server-only";
import { lookup } from "node:dns/promises";
import https from "node:https";
import { isIP } from "node:net";

export const ALLOWED_ICS_DOMAINS = [
  "icloud.com",
  "calendar.google.com",
  "outlook.office365.com",
  "outlook.live.com",
] as const;

interface CanonicalHostPolicy {
  readonly host: string;
  readonly domainGroup: (typeof ALLOWED_ICS_DOMAINS)[number];
  readonly allowedPathPrefixes: readonly string[];
}

function buildCanonicalIcsHostPolicies(): ReadonlyMap<
  string,
  CanonicalHostPolicy
> {
  const map = new Map<string, CanonicalHostPolicy>();

  map.set("calendar.google.com", {
    host: "calendar.google.com",
    domainGroup: "calendar.google.com",
    allowedPathPrefixes: ["/calendar/ical/"],
  });

  map.set("outlook.office365.com", {
    host: "outlook.office365.com",
    domainGroup: "outlook.office365.com",
    allowedPathPrefixes: ["/owa/calendar/"],
  });

  map.set("outlook.live.com", {
    host: "outlook.live.com",
    domainGroup: "outlook.live.com",
    allowedPathPrefixes: ["/owa/calendar/"],
  });

  const icloudPrefixes = ["/published/"] as const;
  for (let shard = 1; shard <= 999; shard++) {
    const labels =
      shard < 10 ? [String(shard), `0${shard}`] : [String(shard)];
    for (const label of labels) {
      for (const service of ["caldav", "calendars"] as const) {
        const canonicalHost = `p${label}-${service}.icloud.com`;
        map.set(canonicalHost, {
          host: canonicalHost,
          domainGroup: "icloud.com",
          allowedPathPrefixes: icloudPrefixes,
        });
      }
    }
  }

  return map;
}

const CANONICAL_ICS_HOST_POLICIES = buildCanonicalIcsHostPolicies();

const SAFE_PATH_SEGMENT_RE = /^[A-Za-z0-9._@+~:=,-]+$/;
const FORBIDDEN_RAW_PATH_RE = /\\|%2e|%2f|%5c|%00|[\u0000-\u001f\u007f]/i;

export interface ValidatedExternalHttpsTarget {
  readonly canonicalHost: string;
  readonly allowedPrefix: string;
  readonly canonicalPath: string;
  readonly canonicalUrl: string;
}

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
    const v4HexMatch = cleaned.match(
      /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
    );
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
 * Validates an external calendar feed URL against:
 * 1. HTTPS-only, default port 443, no embedded credentials, no query/fragment, no IP literals.
 * 2. Strict canonical host lookup Map (returns server-owned constant hostname, never raw user host).
 * 3. Provider-specific calendar path prefix + segment-level traversal/character sanitization.
 */
export function validateExternalHttpsUrl(
  rawUrl: string,
  allowedDomains: readonly string[] = ALLOWED_ICS_DOMAINS
): ValidatedExternalHttpsTarget {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    throw new Error("SSRF_INVALID_URL");
  }

  // Reject raw traversal / double-slash / encoded dot/slash sequences BEFORE
  // WHATWG `new URL()` silently normalizes `..` or `%2e%2e` segments.
  const schemeEnd = trimmed.indexOf("://");
  if (schemeEnd > 0) {
    const afterAuthorityIdx = trimmed.indexOf("/", schemeEnd + 3);
    if (afterAuthorityIdx !== -1) {
      const rawPathBeforeParse = trimmed.slice(afterAuthorityIdx);
      if (
        FORBIDDEN_RAW_PATH_RE.test(rawPathBeforeParse) ||
        rawPathBeforeParse.includes("..") ||
        rawPathBeforeParse.includes("//") ||
        /(^|\/)\.(?:\/|$)/.test(rawPathBeforeParse)
      ) {
        throw new Error("SSRF_PATH_BLOCKED");
      }
    }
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

  if (parsed.search !== "") {
    throw new Error("SSRF_QUERY_BLOCKED");
  }

  if (parsed.hash !== "") {
    throw new Error("SSRF_FRAGMENT_BLOCKED");
  }

  const rawHost = parsed.hostname.toLowerCase();
  if (
    !rawHost ||
    rawHost.endsWith(".") ||
    rawHost === "localhost" ||
    rawHost.endsWith(".local")
  ) {
    throw new Error("SSRF_HOST_BLOCKED");
  }

  // Block raw IP literals (IPv4 or bracketed IPv6)
  const strippedHost = rawHost.replace(/^\[|\]$/g, "");
  if (isIP(strippedHost) !== 0) {
    throw new Error("SSRF_IP_LITERAL_BLOCKED");
  }

  const policy = CANONICAL_ICS_HOST_POLICIES.get(rawHost);
  if (!policy) {
    throw new Error("SSRF_DOMAIN_NOT_ALLOWED");
  }

  const allowedSet = new Set(allowedDomains.map((d) => d.toLowerCase()));
  if (
    !allowedSet.has(policy.host) &&
    !allowedSet.has(policy.domainGroup)
  ) {
    throw new Error("SSRF_DOMAIN_NOT_ALLOWED");
  }

  const rawPathname = parsed.pathname;
  if (
    !rawPathname ||
    rawPathname.length > 512 ||
    FORBIDDEN_RAW_PATH_RE.test(rawPathname) ||
    rawPathname.includes("//")
  ) {
    throw new Error("SSRF_PATH_BLOCKED");
  }

  const allowedPrefix = policy.allowedPathPrefixes.find((prefix) =>
    rawPathname.startsWith(prefix)
  );
  if (!allowedPrefix) {
    throw new Error("SSRF_PATH_PREFIX_BLOCKED");
  }

  const suffix = rawPathname.slice(allowedPrefix.length);
  if (!suffix) {
    throw new Error("SSRF_PATH_BLOCKED");
  }

  const rawSegments = suffix.split("/");
  if (rawSegments.length === 0 || rawSegments.length > 10) {
    throw new Error("SSRF_PATH_BLOCKED");
  }

  const encodedSegments: string[] = [];
  for (const segment of rawSegments) {
    if (!segment || segment.length > 256) {
      throw new Error("SSRF_PATH_BLOCKED");
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new Error("SSRF_PATH_BLOCKED");
    }

    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("..") ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      !SAFE_PATH_SEGMENT_RE.test(decoded)
    ) {
      throw new Error("SSRF_PATH_BLOCKED");
    }

    encodedSegments.push(encodeURIComponent(decoded));
  }

  const canonicalPath = `${allowedPrefix}${encodedSegments.join("/")}`;
  const canonicalUrl = `https://${policy.host}${canonicalPath}`;

  return {
    canonicalHost: policy.host,
    allowedPrefix,
    canonicalPath,
    canonicalUrl,
  };
}

export interface PinnedHttpsGetParams {
  readonly canonicalHost: string;
  readonly canonicalPath: string;
  readonly pinnedIp: string;
  readonly pinnedFamily: 4 | 6;
  readonly timeoutMs: number;
  readonly maxBytes: number;
  readonly headers?: Record<string, string>;
}

export interface SafeFetchTextOptions {
  allowedDomains?: readonly string[];
  maxBytes?: number;
  timeoutMs?: number;
  headers?: Record<string, string>;
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string }>>;
  httpsGetImpl?: (params: PinnedHttpsGetParams) => Promise<string>;
}

/**
 * Executes an HTTPS GET directly against a pre-verified public IP address
 * (custom `lookup` callback) while enforcing TLS SNI + certificate validation
 * against `canonicalHost`. Prevents TOCTOU DNS-rebinding and HTTP redirects.
 */
function executePinnedHttpsGet(params: PinnedHttpsGetParams): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const finishSuccess = (body: string) => {
      if (settled) return;
      settled = true;
      resolve(body);
    };

    const req = https.request(
      {
        protocol: "https:",
        hostname: params.canonicalHost,
        port: 443,
        path: params.canonicalPath,
        method: "GET",
        servername: params.canonicalHost,
        rejectUnauthorized: true,
        headers: {
          Host: params.canonicalHost,
          "Cache-Control": "no-store",
          Accept: "text/calendar, text/plain;q=0.9",
          ...(params.headers ?? {}),
        },
        lookup: (_hostname, lookupOpts, callback) => {
          if (
            typeof lookupOpts === "object" &&
            lookupOpts !== null &&
            "all" in lookupOpts &&
            lookupOpts.all
          ) {
            callback(null, [
              { address: params.pinnedIp, family: params.pinnedFamily },
            ]);
            return;
          }
          callback(null, params.pinnedIp, params.pinnedFamily);
        },
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          finishError(new Error("SSRF_REDIRECT_BLOCKED"));
          return;
        }
        if (statusCode < 200 || statusCode >= 300) {
          res.resume();
          finishError(new Error(`UPSTREAM_HTTP_${statusCode}`));
          return;
        }

        const rawContentLength = res.headers["content-length"];
        if (typeof rawContentLength === "string") {
          const declaredLength = Number.parseInt(rawContentLength, 10);
          if (
            Number.isFinite(declaredLength) &&
            declaredLength > params.maxBytes
          ) {
            res.destroy();
            finishError(new Error("RESPONSE_TOO_LARGE"));
            return;
          }
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on("data", (chunk: Buffer | string) => {
          const buf = Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk, "utf8");
          totalBytes += buf.byteLength;
          if (totalBytes > params.maxBytes) {
            res.destroy();
            finishError(new Error("RESPONSE_TOO_LARGE"));
            return;
          }
          chunks.push(buf);
        });

        res.on("end", () => {
          if (settled) return;
          finishSuccess(Buffer.concat(chunks, totalBytes).toString("utf8"));
        });

        res.on("error", (err) => {
          finishError(err);
        });
      }
    );

    req.setTimeout(params.timeoutMs, () => {
      req.destroy(new Error("REQUEST_TIMEOUT"));
    });

    req.on("error", (err) => {
      finishError(err);
    });

    req.end();
  });
}

/**
 * SSRF-hardened GET fetcher (zero TOCTOU DNS rebinding):
 * 1. Validates URL against canonical host Map & strict provider path prefixes.
 * 2. Resolves DNS once and blocks any private, loopback, link-local, or reserved IP.
 * 3. Pins the HTTPS socket directly to the verified IP with TLS SNI & cert check.
 * 4. Refuses HTTP 3xx redirects and enforces timeout + streaming byte cap (1 MB).
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchTextOptions = {}
): Promise<string> {
  const target = validateExternalHttpsUrl(
    rawUrl,
    options.allowedDomains ?? ALLOWED_ICS_DOMAINS
  );
  const maxBytes = options.maxBytes ?? 1_048_576;
  const timeoutMs = options.timeoutMs ?? 8000;

  const resolver =
    options.dnsLookup ??
    ((hostname: string) => lookup(hostname, { all: true, verbatim: true }));

  const records = await resolver(target.canonicalHost);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("SSRF_DNS_EMPTY");
  }

  if (records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error("SSRF_BLOCKED_IP");
  }

  const pinnedIp = records[0].address.trim().replace(/^\[|\]$/g, "");
  const ipVersion = isIP(pinnedIp);
  if (ipVersion !== 4 && ipVersion !== 6) {
    throw new Error("SSRF_BLOCKED_IP");
  }

  const transport = options.httpsGetImpl ?? executePinnedHttpsGet;
  return transport({
    canonicalHost: target.canonicalHost,
    canonicalPath: target.canonicalPath,
    pinnedIp,
    pinnedFamily: ipVersion,
    timeoutMs,
    maxBytes,
    headers: options.headers,
  });
}

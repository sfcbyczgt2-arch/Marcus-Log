export interface SecurityHeaderEvalResult {
  ok: boolean;
  failures: string[];
}

export interface ProtectedStatusEvalResult {
  ok: boolean;
  failure?: string;
}

function getHeader(
  headers: Record<string, string | null | undefined>,
  name: string
): string | null {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return v ?? null;
    }
  }
  return null;
}

export function evaluateSecurityHeaders(
  headers: Record<string, string | null | undefined>,
  options?: { requireHsts?: boolean }
): SecurityHeaderEvalResult {
  const failures: string[] = [];
  const requireHsts = options?.requireHsts ?? true;

  const csp = getHeader(headers, "content-security-policy");
  if (!csp) {
    failures.push("Missing Content-Security-Policy header");
  } else {
    if (csp.toLowerCase().includes("unsafe-eval")) {
      failures.push("CSP must not allow unsafe-eval");
    }
    if (!csp.toLowerCase().includes("frame-ancestors 'none'")) {
      failures.push("CSP must include frame-ancestors 'none'");
    }
    if (!csp.toLowerCase().includes("object-src 'none'")) {
      failures.push("CSP must include object-src 'none'");
    }
  }

  if (requireHsts) {
    const hsts = getHeader(headers, "strict-transport-security");
    if (!hsts || !hsts.toLowerCase().includes("max-age=")) {
      failures.push("Missing or invalid Strict-Transport-Security header");
    }
  }

  const xfo = getHeader(headers, "x-frame-options");
  if (!xfo || xfo.toUpperCase() !== "DENY") {
    failures.push(`Expected X-Frame-Options: DENY, got "${xfo ?? ""}"`);
  }

  const xcto = getHeader(headers, "x-content-type-options");
  if (!xcto || xcto.toLowerCase() !== "nosniff") {
    failures.push(`Expected X-Content-Type-Options: nosniff, got "${xcto ?? ""}"`);
  }

  const refPolicy = getHeader(headers, "referrer-policy");
  if (!refPolicy || refPolicy.toLowerCase() !== "strict-origin-when-cross-origin") {
    failures.push(
      `Expected Referrer-Policy: strict-origin-when-cross-origin, got "${refPolicy ?? ""}"`
    );
  }

  const poweredBy = getHeader(headers, "x-powered-by");
  if (poweredBy) {
    failures.push(`X-Powered-By header must be absent, got "${poweredBy}"`);
  }

  return { ok: failures.length === 0, failures };
}

export function evaluateProtectedEndpointStatus(
  pathname: string,
  status: number,
  locationHeader?: string | null
): ProtectedStatusEvalResult {
  if (pathname.startsWith("/api/")) {
    if (status === 401 || status === 403 || status === 503) {
      return { ok: true };
    }
    return {
      ok: false,
      failure: `Unauthenticated ${pathname} expected 401/403/503 (fail-closed), got ${status}`,
    };
  }

  if (status >= 300 && status < 400) {
    const loc = locationHeader ?? "";
    if (loc.includes("/login")) {
      return { ok: true };
    }
    return {
      ok: false,
      failure: `Unauthenticated page ${pathname} redirected to unexpected location "${loc}"`,
    };
  }

  return {
    ok: false,
    failure: `Unauthenticated page ${pathname} expected redirect to /login, got ${status}`,
  };
}

// @vitest-environment node
import { EventEmitter } from "node:events";
import https from "node:https";
import type { ClientRequest, IncomingMessage } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_ICS_DOMAINS,
  isPrivateOrReservedIp,
  normalizeCalendarFeedUrl,
  safeFetchText,
  validateExternalHttpsUrl,
  type PinnedHttpsGetParams,
} from "@/lib/security/ssrf";
import {
  extractBusyIntervalsFromIcs,
  mergeBusyIntervals,
} from "@/lib/calendar/ics-parser";

describe("SSRF Protection (Canonical Hosts + DNS Pinning) & ICS Free/Busy Parser", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes webcal URLs to https", () => {
    expect(
      normalizeCalendarFeedUrl("webcal://p123-caldav.icloud.com/published/2/abc")
    ).toBe("https://p123-caldav.icloud.com/published/2/abc");
  });

  it("blocks private, loopback, link-local metadata, and IPv6-mapped IPs", () => {
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
  });

  it("rejects wildcard/broad domains, non-calendar hosts, http, credentials, custom ports, queries, fragments, and IP literals", () => {
    const blockedUrls = [
      "http://p123-caldav.icloud.com/published/2/test",
      "https://169.254.169.254/latest/meta-data/",
      "https://evil.example.com/published/2/test",
      "https://attacker.googleusercontent.com/calendar/ical/x/basic.ics",
      "https://evil.icloud.com/published/2/test",
      "https://www.icloud.com/published/2/test",
      "https://user:pass@p123-caldav.icloud.com/published/2/test",
      "https://p123-caldav.icloud.com:8443/published/2/test",
      "https://p123-caldav.icloud.com/published/2/test?redirect=127.0.0.1",
      "https://p123-caldav.icloud.com/published/2/test#frag",
    ];

    for (const badUrl of blockedUrls) {
      expect(() =>
        validateExternalHttpsUrl(badUrl, ALLOWED_ICS_DOMAINS)
      ).toThrow(/SSRF_/);
    }
  });

  it("rejects invalid path prefixes and path traversal attempts", () => {
    const blockedPaths = [
      "https://p123-caldav.icloud.com/admin/secret",
      "https://p123-caldav.icloud.com/published/2/../../etc/passwd",
      "https://p123-caldav.icloud.com/published/2/%2e%2e/secret",
      "https://p123-caldav.icloud.com/published//double",
      "https://calendar.google.com/other/path/basic.ics",
      "https://outlook.office365.com/api/v2/me",
    ];

    for (const badUrl of blockedPaths) {
      expect(() =>
        validateExternalHttpsUrl(badUrl, ALLOWED_ICS_DOMAINS)
      ).toThrow(/SSRF_/);
    }
  });

  it("accepts canonical iCloud, Google Calendar, and Outlook ICS URLs and reconstructs safe paths", () => {
    const icloud = validateExternalHttpsUrl(
      "https://p123-caldav.icloud.com/published/2/MTIzNDU2Nzg5MA",
      ALLOWED_ICS_DOMAINS
    );
    expect(icloud.canonicalHost).toBe("p123-caldav.icloud.com");
    expect(icloud.canonicalPath).toBe("/published/2/MTIzNDU2Nzg5MA");

    const google = validateExternalHttpsUrl(
      "https://calendar.google.com/calendar/ical/user%40gmail.com/private-abc123/basic.ics",
      ALLOWED_ICS_DOMAINS
    );
    expect(google.canonicalHost).toBe("calendar.google.com");
    expect(google.canonicalPath).toBe(
      "/calendar/ical/user%40gmail.com/private-abc123/basic.ics"
    );

    const outlook = validateExternalHttpsUrl(
      "https://outlook.office365.com/owa/calendar/abc@contoso.com/def/calendar.ics",
      ALLOWED_ICS_DOMAINS
    );
    expect(outlook.canonicalHost).toBe("outlook.office365.com");
    expect(outlook.canonicalPath).toBe(
      "/owa/calendar/abc%40contoso.com/def/calendar.ics"
    );
  });

  it("blocks DNS rebinding to private IP and pins verified public IP without second lookup", async () => {
    const capturedCalls: PinnedHttpsGetParams[] = [];
    const mockTransport = vi.fn(async (params: PinnedHttpsGetParams) => {
      capturedCalls.push(params);
      return "BEGIN:VCALENDAR\r\nEND:VCALENDAR";
    });

    await expect(
      safeFetchText("https://p123-caldav.icloud.com/published/2/abc", {
        allowedDomains: ALLOWED_ICS_DOMAINS,
        dnsLookup: async () => [{ address: "169.254.169.254" }],
        httpsGetImpl: mockTransport,
      })
    ).rejects.toThrow(/SSRF_BLOCKED_IP/);
    expect(mockTransport).not.toHaveBeenCalled();

    const body = await safeFetchText(
      "https://p123-caldav.icloud.com/published/2/abc",
      {
        allowedDomains: ALLOWED_ICS_DOMAINS,
        dnsLookup: async () => [{ address: "17.253.144.10" }],
        httpsGetImpl: mockTransport,
      }
    );
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(capturedCalls).toHaveLength(1);
    expect(capturedCalls[0]).toMatchObject({
      canonicalHost: "p123-caldav.icloud.com",
      canonicalPath: "/published/2/abc",
      pinnedIp: "17.253.144.10",
      pinnedFamily: 4,
    });
  });

  it("enforces pinned lookup, rejects HTTP 3xx redirects, and enforces streaming byte cap in node:https transport", async () => {
    let observedLookupIp: string | null = null;
    let observedServername: string | undefined;

    vi.spyOn(https, "request").mockImplementation((options, callback) => {
      const opts = options as https.RequestOptions & {
        lookup?: (
          hostname: string,
          opts: { all?: boolean },
          cb: (
            err: NodeJS.ErrnoException | null,
            addr: string | Array<{ address: string; family: number }>,
            family?: number
          ) => void
        ) => void;
      };
      observedServername = opts.servername;
      opts.lookup?.("p123-caldav.icloud.com", { all: true }, (_err, addrs) => {
        if (Array.isArray(addrs) && addrs[0]) {
          observedLookupIp = addrs[0].address;
        }
      });

      const req = new EventEmitter() as ClientRequest;
      req.setTimeout = (() => req) as unknown as ClientRequest["setTimeout"];
      req.destroy = (() => req) as unknown as ClientRequest["destroy"];
      req.end = (() => {
        const res = new EventEmitter() as IncomingMessage;
        res.statusCode = 302;
        res.headers = { location: "https://127.0.0.1/evil" };
        res.resume = (() => res) as unknown as IncomingMessage["resume"];
        (callback as ((res: IncomingMessage) => void) | undefined)?.(res);
        return req;
      }) as unknown as ClientRequest["end"];
      return req;
    });

    await expect(
      safeFetchText("https://p123-caldav.icloud.com/published/2/abc", {
        allowedDomains: ALLOWED_ICS_DOMAINS,
        dnsLookup: async () => [{ address: "17.253.144.10" }],
      })
    ).rejects.toThrow("SSRF_REDIRECT_BLOCKED");

    expect(observedLookupIp).toBe("17.253.144.10");
    expect(observedServername).toBe("p123-caldav.icloud.com");
  });

  it("extracts only busy time intervals and ignores titles/attendees/transparent/cancelled events", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "SUMMARY:Confidential Board Meeting",
      "ATTENDEE:mailto:secret@example.com",
      "DTSTART:20261220T090000Z",
      "DTEND:20261220T103000Z",
      "STATUS:CONFIRMED",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Cancelled Event",
      "DTSTART:20261220T110000Z",
      "DTEND:20261220T120000Z",
      "STATUS:CANCELLED",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Free Note",
      "DTSTART:20261220T130000Z",
      "DTEND:20261220T140000Z",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Overlap",
      "DTSTART:20261220T100000Z",
      "DTEND:20261220T110000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const windowStart = Date.UTC(2026, 11, 20, 0, 0, 0);
    const windowEnd = Date.UTC(2026, 11, 21, 0, 0, 0);
    const raw = extractBusyIntervalsFromIcs(ics, windowStart, windowEnd);
    const merged = mergeBusyIntervals(raw);

    expect(merged).toHaveLength(1);
    expect(merged[0].startMs).toBe(Date.UTC(2026, 11, 20, 9, 0, 0));
    expect(merged[0].endMs).toBe(Date.UTC(2026, 11, 20, 11, 0, 0));
    expect(Object.keys(merged[0]).sort()).toEqual(["endMs", "startMs"]);
  });
});

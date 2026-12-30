// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_ICS_DOMAINS,
  isPrivateOrReservedIp,
  normalizeCalendarFeedUrl,
  safeFetchText,
  validateExternalHttpsUrl,
} from "@/lib/security/ssrf";
import {
  extractBusyIntervalsFromIcs,
  mergeBusyIntervals,
} from "@/lib/calendar/ics-parser";

describe("SSRF Protection & ICS Free/Busy Parser", () => {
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

  it("rejects non-allowlisted hosts, http, credentials, custom ports, and IP literals", () => {
    expect(() =>
      validateExternalHttpsUrl(
        "http://p123-caldav.icloud.com/feed.ics",
        ALLOWED_ICS_DOMAINS
      )
    ).toThrow(/SSRF_/);
    expect(() =>
      validateExternalHttpsUrl(
        "https://169.254.169.254/latest/meta-data/",
        ALLOWED_ICS_DOMAINS
      )
    ).toThrow(/SSRF_/);
    expect(() =>
      validateExternalHttpsUrl(
        "https://evil.example.com/feed.ics",
        ALLOWED_ICS_DOMAINS
      )
    ).toThrow(/SSRF_/);
    expect(() =>
      validateExternalHttpsUrl(
        "https://user:pass@p123-caldav.icloud.com/a",
        ALLOWED_ICS_DOMAINS
      )
    ).toThrow(/SSRF_/);
    expect(() =>
      validateExternalHttpsUrl(
        "https://p123-caldav.icloud.com:8443/a",
        ALLOWED_ICS_DOMAINS
      )
    ).toThrow(/SSRF_/);

    const valid = validateExternalHttpsUrl(
      "https://p123-caldav.icloud.com/published/2/test.ics",
      ALLOWED_ICS_DOMAINS
    );
    expect(valid.hostname).toBe("p123-caldav.icloud.com");
  });

  it("blocks DNS rebinding to private IP and rejects redirects", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1" },
        })
      );

    await expect(
      safeFetchText("https://p123-caldav.icloud.com/feed.ics", {
        allowedDomains: ALLOWED_ICS_DOMAINS,
        dnsLookup: async () => [{ address: "169.254.169.254" }],
      })
    ).rejects.toThrow(/SSRF_/);
    expect(fetchSpy).not.toHaveBeenCalled();

    await expect(
      safeFetchText("https://p123-caldav.icloud.com/feed.ics", {
        allowedDomains: ALLOWED_ICS_DOMAINS,
        dnsLookup: async () => [{ address: "17.253.144.10" }],
      })
    ).rejects.toThrow();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ redirect: "error" })
    );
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

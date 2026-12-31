import QRCode from "qrcode";
import { qrPayloadSchema, type QrPayload } from "@/lib/validation/schemas";

export function buildPlanQrPayload(params: {
  weekId: string;
  planId: string;
  sprint: number;
}): QrPayload {
  return qrPayloadSchema.parse({
    v: 1,
    week_id: params.weekId,
    plan_id: params.planId,
    sprint: params.sprint,
  });
}

/**
 * Strictly parses and validates QR JSON from a scanned DIN-A4 sheet.
 * Rejects malformed JSON, unknown keys, wrong version, or non-UUID plan_id.
 */
export function parsePlanQrPayload(raw: string):
  | { ok: true; payload: QrPayload }
  | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) {
    return { ok: false, error: "QR-Code ist leer oder ungültig groß." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "QR-Code enthält kein gültiges JSON." };
  }

  const validated = qrPayloadSchema.safeParse(parsed);
  if (!validated.success) {
    return {
      ok: false,
      error: "QR-Code entspricht nicht dem Marcus-Log-Schema.",
    };
  }

  return { ok: true, payload: validated.data };
}

/**
 * Generates a PNG data URL for the 22x22 mm DIN-A4 header QR code.
 */
export async function generatePlanQrDataUrl(payload: QrPayload): Promise<string> {
  const validated = qrPayloadSchema.parse(payload);
  return QRCode.toDataURL(JSON.stringify(validated), {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 180,
    color: {
      dark: "#111827",
      light: "#FFFFFF",
    },
  });
}

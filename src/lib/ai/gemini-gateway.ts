import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "@/types/database";
import { checkAiBudgetCircuitBreaker } from "@/lib/security/circuit-breaker";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { logServerError } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createIsolatedAdminClient } from "@/lib/supabase/admin";
import type { AllowedUploadMime } from "@/lib/security/upload";

export type GeminiModelId = "gemini-2.5-flash" | "gemini-2.5-pro";

const GEMINI_ENDPOINT_BY_MODEL: Record<GeminiModelId, string> = {
  "gemini-2.5-flash":
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
  "gemini-2.5-pro":
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent",
};

/**
 * Conservative EUR pricing estimates per 1M tokens (used for the <= 5 EUR/month hard guardrail).
 */
const COST_EUR_PER_1M_TOKENS: Record<
  GeminiModelId,
  { input: number; output: number }
> = {
  "gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "gemini-2.5-pro": { input: 1.5, output: 10.0 },
};

const AI_USAGE_SPIKE_EUR_THRESHOLD = 0.25;
const GEMINI_REQUEST_TIMEOUT_MS = 25_000;
const MAX_PROMPT_TEXT_CHARS = 24_000;

export function estimateGeminiCostEur(
  model: GeminiModelId,
  promptTokens: number,
  outputTokens: number
): number {
  const rate = COST_EUR_PER_1M_TOKENS[model];
  const safePrompt = Math.max(0, Math.floor(promptTokens));
  const safeOutput = Math.max(0, Math.floor(outputTokens));
  const cost =
    (safePrompt / 1_000_000) * rate.input +
    (safeOutput / 1_000_000) * rate.output;
  return Number(cost.toFixed(6));
}

/**
 * Wraps external / user-provided / OCR / PDF text in explicit XML-like delimiters
 * and neutralizes any embedded closing tags to defend against prompt injection (SECURITY.md §6).
 */
export function wrapUntrustedData(label: string, rawText: string): string {
  const safeLabel = label.replace(/[^a-z0-9_-]/gi, "_").slice(0, 40) || "input";
  const bounded = rawText.slice(0, MAX_PROMPT_TEXT_CHARS);
  const neutralized = bounded.replace(
    /<\s*\/?\s*untrusted_data[^>]*>/gi,
    "[entferntes_tag]"
  );
  return `<untrusted_data label="${safeLabel}">\n${neutralized}\n</untrusted_data>`;
}

/**
 * Extracts JSON text from a model response, tolerating a single surrounding markdown code fence.
 */
export function extractJsonPayload(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

export interface GeminiUsageRecord {
  userId: string;
  model: GeminiModelId;
  feature: string;
  promptTokens: number;
  outputTokens: number;
  estimatedCostEur: number;
}

export interface GeminiInlineMedia {
  mimeType: AllowedUploadMime;
  base64Data: string;
}

export interface GeminiStructuredRequest<TSchema extends z.ZodTypeAny> {
  supabase: SupabaseClient<Database>;
  userId: string;
  feature: string;
  model: GeminiModelId;
  systemInstruction: string;
  userPrompt: string;
  media?: GeminiInlineMedia;
  schema: TSchema;
  maxOutputTokens?: number;
  temperature?: number;
  rateLimitPerHour?: number;
  fetchImpl?: typeof fetch;
  apiKeyOverride?: string;
  usageLogger?: (record: GeminiUsageRecord) => Promise<void>;
}

export type GeminiStructuredResult<TOutput> =
  | {
      ok: true;
      data: TOutput;
      usage: {
        promptTokens: number;
        outputTokens: number;
        estimatedCostEur: number;
        model: GeminiModelId;
      };
    }
  | {
      ok: false;
      status: 400 | 429 | 502 | 503;
      code:
        | "AI_NOT_CONFIGURED"
        | "AI_BUDGET_PAUSED"
        | "AI_RATE_LIMITED"
        | "AI_UPSTREAM_ERROR"
        | "AI_INVALID_OUTPUT";
      message: string;
    };

async function persistAiUsageLog(record: GeminiUsageRecord): Promise<void> {
  try {
    const admin = createIsolatedAdminClient("ai_usage_log");
    const { error } = await admin.from("ai_usage_logs").insert({
      user_id: record.userId,
      model: record.model,
      feature: record.feature,
      prompt_tokens: record.promptTokens,
      output_tokens: record.outputTokens,
      estimated_cost_eur: record.estimatedCostEur,
    });
    if (error) {
      logServerError("ai_usage_log_insert", error);
    }
  } catch (err) {
    // Do not break the user-facing response if the admin secret key is unavailable locally.
    logServerError("ai_usage_log_client", err);
  }
}

/**
 * Central Gemini Security Gateway (SECURITY.md §6 & §7, MILESTONES.md M3):
 * 1. Per-user sliding-window rate limit
 * 2. Hard AI Budget Circuit Breaker (`checkAiBudgetCircuitBreaker`) -> 503 Service Paused
 * 3. Hardcoded allowlisted Gemini endpoint + `x-goog-api-key` header (no key in URL)
 * 4. Strict Zod validation of parsed JSON (no direct unvalidated DB writes)
 * 5. Token/cost logging to `ai_usage_logs` + spike audit event
 */
export async function callGeminiStructured<TSchema extends z.ZodTypeAny>(
  params: GeminiStructuredRequest<TSchema>
): Promise<GeminiStructuredResult<z.infer<TSchema>>> {
  const maxOutputTokens = Math.max(
    256,
    Math.min(8192, Math.floor(params.maxOutputTokens ?? 4096))
  );

  // 1. Rate limit per user & feature
  const rateResult = checkRateLimit({
    key: `gemini:${params.userId}:${params.feature}`,
    limit: params.rateLimitPerHour ?? 30,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateResult.allowed) {
    return {
      ok: false,
      status: 429,
      code: "AI_RATE_LIMITED",
      message: `Zu viele KI-Anfragen in kurzer Zeit. Bitte in ca. ${Math.ceil(rateResult.retryAfterSec / 60)} Min. erneut versuchen.`,
    };
  }

  // 2. Hard AI Budget Circuit Breaker (MUST run before every Gemini call)
  const budget = await checkAiBudgetCircuitBreaker({
    supabase: params.supabase,
    userId: params.userId,
    requestedMaxTokens: maxOutputTokens + 1500,
  });
  if (!budget.allowed) {
    return {
      ok: false,
      status: 503,
      code: "AI_BUDGET_PAUSED",
      message:
        budget.message ??
        "KI-Funktionen sind zum Schutz des Monatsbudgets vorübergehend pausiert (503 Service Paused). Alle übrigen Journal-Funktionen laufen uneingeschränkt weiter.",
    };
  }

  // 3. API Key check (fail-closed without leaking secrets)
  const apiKey = params.apiKeyOverride ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    return {
      ok: false,
      status: 503,
      code: "AI_NOT_CONFIGURED",
      message:
        "GEMINI_API_KEY ist serverseitig noch nicht hinterlegt. Die übrigen Küchen-Funktionen (Favoriten, Einkaufsliste, Journal) funktionieren uneingeschränkt.",
    };
  }

  const endpoint = GEMINI_ENDPOINT_BY_MODEL[params.model];
  const parts: Array<
    | { text: string }
    | { inline_data: { mime_type: AllowedUploadMime; data: string } }
  > = [{ text: params.userPrompt }];

  if (params.media) {
    parts.push({
      inline_data: {
        mime_type: params.media.mimeType,
        data: params.media.base64Data,
      },
    });
  }

  const requestBody = {
    system_instruction: {
      parts: [{ text: params.systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts,
      },
    ],
    generationConfig: {
      temperature: params.temperature ?? 0.2,
      maxOutputTokens,
      responseMimeType: "application/json",
    },
  };

  const fetchFn = params.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
      redirect: "error",
    });
  } catch (err) {
    logServerError(`gemini_fetch_${params.feature}`, err);
    return {
      ok: false,
      status: 502,
      code: "AI_UPSTREAM_ERROR",
      message: "Der KI-Dienst konnte nicht rechtzeitig erreicht werden.",
    };
  }

  if (!response.ok) {
    logServerError(`gemini_http_${params.feature}`, `status_${response.status}`);
    if (response.status === 429) {
      return {
        ok: false,
        status: 429,
        code: "AI_RATE_LIMITED",
        message: "Der KI-Dienst ist momentan ausgelastet. Bitte gleich erneut versuchen.",
      };
    }
    return {
      ok: false,
      status: 502,
      code: "AI_UPSTREAM_ERROR",
      message: "Der KI-Dienst hat die Anfrage abgelehnt.",
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      status: 502,
      code: "AI_INVALID_OUTPUT",
      message: "Die Antwort des KI-Dienstes war kein gültiges JSON.",
    };
  }

  const envelope = payload as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const promptTokens = Number(envelope.usageMetadata?.promptTokenCount ?? 0);
  const outputTokens = Number(
    envelope.usageMetadata?.candidatesTokenCount ?? 0
  );
  const estimatedCostEur = estimateGeminiCostEur(
    params.model,
    promptTokens,
    outputTokens
  );

  const usageLogger = params.usageLogger ?? persistAiUsageLog;
  await usageLogger({
    userId: params.userId,
    model: params.model,
    feature: params.feature,
    promptTokens: Number.isFinite(promptTokens) ? Math.max(0, Math.floor(promptTokens)) : 0,
    outputTokens: Number.isFinite(outputTokens) ? Math.max(0, Math.floor(outputTokens)) : 0,
    estimatedCostEur,
  });

  if (estimatedCostEur >= AI_USAGE_SPIKE_EUR_THRESHOLD) {
    await recordSecurityAuditEvent({
      supabase: params.supabase,
      userId: params.userId,
      eventType: "ai_usage_spike",
      severity: "warn",
      source: `gemini:${params.feature}`,
      metadata: {
        model: params.model,
        promptTokens,
        outputTokens,
        estimatedCostEur,
      },
    });
  }

  const rawText =
    envelope.candidates?.[0]?.content?.parts
      ?.map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("") ?? "";

  if (!rawText.trim()) {
    return {
      ok: false,
      status: 502,
      code: "AI_INVALID_OUTPUT",
      message: "Der KI-Dienst hat keine auswertbare Antwort geliefert.",
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonPayload(rawText));
  } catch {
    return {
      ok: false,
      status: 502,
      code: "AI_INVALID_OUTPUT",
      message: "Die strukturierte KI-Antwort konnte nicht gelesen werden.",
    };
  }

  const validated = params.schema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      ok: false,
      status: 502,
      code: "AI_INVALID_OUTPUT",
      message:
        "Die KI-Antwort entsprach nicht dem strengen Sicherheitsschema und wurde verworfen.",
    };
  }

  return {
    ok: true,
    data: validated.data,
    usage: {
      promptTokens: Number.isFinite(promptTokens) ? Math.max(0, Math.floor(promptTokens)) : 0,
      outputTokens: Number.isFinite(outputTokens) ? Math.max(0, Math.floor(outputTokens)) : 0,
      estimatedCostEur,
      model: params.model,
    },
  };
}

import { OpenRouterMessage, ModelCallResult, ModelType } from "./types";
import {
  DEFAULT_REASONING_MODEL,
  getModelTimeout,
  supportsReasoning,
  WEB_RESEARCH_MODELS,
} from "./models";
import { sleep } from "./utils";
import {
  getCachedWebSearch,
  setCachedWebSearch,
  getCachedLLMResponse,
  setCachedLLMResponse,
} from "./oracle/cache";
import { getConfig as getOracleConfig, getRetryConfig } from "./oracle/config";
import {
  logJsonExtractionError,
  createLogContext,
  type LLMParseContext,
} from "./oracle/llm-error-logger";
import {
  attemptJsonFixes,
  extractPartialData,
  recoverProbability,
  recoverAndNormalizeProbabilities,
} from "./oracle/llm-recovery";
import { createScopedLogger } from "./oracle/terminal-ui";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const OPENROUTER_DEBUG = process.env.DEBUG_OPENROUTER === "true" || process.env.DEBUG === "true";
const openRouterLogger = createScopedLogger({ scope: "OPENROUTER", debug: OPENROUTER_DEBUG });
const WEB_MODEL_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_WEB_RESEARCH_FALLBACK_MODELS = [
  "perplexity/sonar-pro-search",
  "perplexity/sonar-deep-research",
  "openai/o3-deep-research",
];
const DEFAULT_JSON_NORMALIZER_MODELS = [
  DEFAULT_REASONING_MODEL,
  "anthropic/claude-sonnet-4.6",
  "openai/gpt-5.2",
];
const modelsWithoutNativeStructuredOutput = new Set<string>();
const webResearchModelCooldowns = new Map<string, number>();

interface OpenRouterErrorMetadata {
  raw?: string;
  provider_name?: string;
  is_byok?: boolean;
}

interface OpenRouterErrorPayload {
  message?: string;
  code?: number;
  metadata?: OpenRouterErrorMetadata;
}

interface OpenRouterApiResponse {
  error?: OpenRouterErrorPayload;
  choices?: Array<{
    message?: {
      content?: string;
      reasoning?: string;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  model?: string;
}

interface ProviderRawErrorShape {
  error?: {
    message?: string;
    type?: string;
    code?: number;
  };
}

export class OpenRouterApiError extends Error {
  statusCode: number;
  providerName?: string;
  providerMessage?: string;
  providerRaw?: string;
  errorCode?: number;
  isStructuredOutputIncompatibility: boolean;

  constructor(params: {
    message: string;
    statusCode: number;
    providerName?: string;
    providerMessage?: string;
    providerRaw?: string;
    errorCode?: number;
    isStructuredOutputIncompatibility?: boolean;
  }) {
    super(params.message);
    this.name = "OpenRouterApiError";
    this.statusCode = params.statusCode;
    this.providerName = params.providerName;
    this.providerMessage = params.providerMessage;
    this.providerRaw = params.providerRaw;
    this.errorCode = params.errorCode;
    this.isStructuredOutputIncompatibility = params.isStructuredOutputIncompatibility ?? false;
  }
}

class WebResearchFormatError extends Error {
  model: string;
  requiredFields: string[];
  responsePreview: string;

  constructor(params: { model: string; requiredFields: string[]; responsePreview: string; message: string }) {
    super(params.message);
    this.name = "WebResearchFormatError";
    this.model = params.model;
    this.requiredFields = params.requiredFields;
    this.responsePreview = params.responsePreview;
  }
}

// ============================================================
// Enhanced Retry Configuration
// ============================================================

interface RetryContext {
  layer?: number;
  step?: string;
  operation?: string;
}

function getRetryDelayWithJitter(attempt: number): number {
  const { baseDelayMs, maxDelayMs } = getRetryConfig();
  const exponentialDelay = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
  const jitter = Math.random() * 500; // Up to 500ms jitter
  return exponentialDelay + jitter;
}

function safeJsonParse<T>(value: string): T | null {
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function parseProviderRawError(raw?: string): { rawMessage?: string; parsed?: ProviderRawErrorShape } {
  if (!raw || typeof raw !== "string") {
    return {};
  }

  const parsed = safeJsonParse<ProviderRawErrorShape>(raw);
  if (!parsed) {
    return { rawMessage: raw };
  }

  return {
    parsed,
    rawMessage: parsed.error?.message || raw,
  };
}

function collapseErrorText(parts: Array<string | undefined>): string {
  return parts
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p && p.length > 0))
    .join(" | ");
}

function isRetryableError(error: unknown, statusCode?: number): boolean {
  // Retryable status codes
  if (statusCode && [429, 500, 502, 503, 504].includes(statusCode)) {
    return true;
  }

  if (error instanceof OpenRouterApiError) {
    if ([429, 500, 502, 503, 504].includes(error.statusCode)) {
      return true;
    }
  }

  // Retryable network errors
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    const retryablePatterns = ["econnrefused", "etimedout", "enotfound", "eai_again", "abort", "timeout"];
    return retryablePatterns.some((pattern) => message.includes(pattern));
  }

  return false;
}

function getConfig() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY environment variable is not set");
  return {
    apiKey,
    siteUrl: process.env.SITE_URL || "http://localhost:3000",
    siteName: process.env.SITE_NAME || "ORACLE",
  };
}

type ModelProvider = "openai" | "google" | "anthropic" | "other";
type OutputMode = "json" | "text";

function inferProvider(modelId: string): ModelProvider {
  if (modelId.startsWith("openai/")) return "openai";
  if (modelId.startsWith("google/")) return "google";
  if (modelId.startsWith("anthropic/")) return "anthropic";
  return "other";
}

function getProviderJsonInstruction(provider: ModelProvider): string {
  if (provider === "openai") {
    return [
      "JSON mode active (OpenAI).",
      "Return exactly one valid JSON object.",
      "No markdown fences, no prose, no comments.",
    ].join(" ");
  }

  if (provider === "google") {
    return [
      "JSON mode active (Gemini).",
      "Return exactly one JSON object with double-quoted keys and valid JSON syntax.",
      "Do not wrap output in markdown fences or explanatory text.",
    ].join(" ");
  }

  if (provider === "anthropic") {
    return [
      "JSON mode active (Claude).",
      "Start immediately with '{' and end with '}'.",
      "Return only JSON with no preface, no markdown, and no trailing explanation.",
    ].join(" ");
  }

  return [
    "JSON mode active.",
    "Return exactly one valid JSON object only.",
    "No markdown fences or explanation text.",
  ].join(" ");
}

function buildJsonSchema(requiredFields: string[]): Record<string, unknown> {
  const properties = Object.fromEntries(
    requiredFields.map((field) => [field, { type: ["string", "number", "boolean", "object", "array", "null"] }])
  );
  return {
    type: "object",
    properties,
    required: requiredFields,
    additionalProperties: true,
  };
}

function isUnsupportedStructuredOutputError(message: string): boolean {
  const lowered = message.toLowerCase();
  return (
    lowered.includes("response_format") ||
    lowered.includes("structured_outputs") ||
    lowered.includes("json_schema") ||
    lowered.includes("unsupported parameter")
  );
}

function buildOpenRouterApiError(
  statusCode: number,
  responseBody: OpenRouterApiResponse | null,
  responseText: string
): OpenRouterApiError {
  const baseMessage = responseBody?.error?.message || `API error: ${statusCode}`;
  const metadata = responseBody?.error?.metadata;
  const providerRaw = metadata?.raw;
  const providerName = metadata?.provider_name;
  const providerRawParsed = parseProviderRawError(providerRaw);
  const providerMessage = providerRawParsed.rawMessage;
  const combinedMessage = collapseErrorText([baseMessage, providerMessage, providerRaw]);

  return new OpenRouterApiError({
    message: combinedMessage || baseMessage,
    statusCode,
    providerName,
    providerMessage,
    providerRaw,
    errorCode: responseBody?.error?.code,
    isStructuredOutputIncompatibility: isUnsupportedStructuredOutputError(
      collapseErrorText([baseMessage, providerMessage, providerRaw])
    ),
  });
}

function parseEnvModelList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

function getJsonNormalizerModelCandidates(): string[] {
  const configured = parseEnvModelList(process.env.ORACLE_JSON_NORMALIZER_MODELS);
  const single = process.env.ORACLE_WEB_RESEARCH_STRUCTURER_MODEL
    ? [process.env.ORACLE_WEB_RESEARCH_STRUCTURER_MODEL]
    : [];
  const ordered = [...configured, ...single, ...DEFAULT_JSON_NORMALIZER_MODELS];
  const seen = new Set<string>();
  return ordered.filter((m) => {
    if (!m || seen.has(m)) return false;
    seen.add(m);
    return true;
  });
}

function hasRequiredFields(
  parsed: Record<string, unknown> | null,
  requiredFields: string[]
): parsed is Record<string, unknown> {
  if (!parsed) return false;
  if (requiredFields.length === 0) return true;
  return requiredFields.every((field) => Object.prototype.hasOwnProperty.call(parsed, field));
}

function extractSchemaSnippet(prompt: string): string {
  const anchor = "Respond with this exact JSON structure:";
  const anchorIdx = prompt.indexOf(anchor);
  if (anchorIdx === -1) return "";
  const afterAnchor = prompt.slice(anchorIdx + anchor.length);
  const startIdx = afterAnchor.indexOf("{");
  if (startIdx === -1) return "";
  let depth = 0;
  let endIdx = -1;
  for (let i = startIdx; i < afterAnchor.length; i++) {
    const ch = afterAnchor[i];
    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) return "";
  return afterAnchor.slice(startIdx, endIdx + 1).trim();
}

async function normalizeWebResearchResultToJson(params: {
  requestedModel: string;
  sourceModel: string;
  originalPrompt: string;
  rawContent: string;
  requiredFields: string[];
}): Promise<ModelCallResult | null> {
  const normalizerCandidates = getJsonNormalizerModelCandidates();
  const schemaSnippet = extractSchemaSnippet(params.originalPrompt);
  const trimmedRawContent =
    params.rawContent.length > 16000 ? `${params.rawContent.slice(0, 16000)}\n...[truncated]` : params.rawContent;

  const systemPrompt = [
    "You are a strict JSON schema normalizer for downstream pipeline execution.",
    "Your job is to convert a web-research narrative into exactly one valid JSON object.",
    "Never output markdown, backticks, prose, analysis, or comments.",
    "If data is missing, emit empty arrays or nulls while preserving required top-level fields.",
  ].join(" ");

  const userPrompt = [
    `<required_top_level_fields>${JSON.stringify(params.requiredFields)}</required_top_level_fields>`,
    schemaSnippet ? `<schema_hint>${schemaSnippet}</schema_hint>` : "",
    `<original_task_prompt>\n${params.originalPrompt}\n</original_task_prompt>`,
    `<web_model_response>\n${trimmedRawContent}\n</web_model_response>`,
    "Return exactly one JSON object only.",
  ]
    .filter(Boolean)
    .join("\n\n");

  let lastError: unknown = null;

  for (let idx = 0; idx < normalizerCandidates.length; idx++) {
    const normalizerModel = normalizerCandidates[idx];
    try {
      if (idx > 0) {
        openRouterLogger.warn("normalizeWebResearchResultToJson", "Trying fallback JSON normalizer model", {
          requestedModel: params.requestedModel,
          sourceModel: params.sourceModel,
          previousFailure: lastError instanceof Error ? lastError.message : String(lastError),
          fallbackModel: normalizerModel,
          attempt: idx + 1,
          totalCandidates: normalizerCandidates.length,
        });
      }

      const normalized = await callReasoningModel(
        normalizerModel,
        systemPrompt,
        userPrompt,
        {
          temperature: 0,
          maxTokens: 6000,
          reasoning: false,
          outputMode: "json",
          jsonRequiredFields: params.requiredFields,
        }
      );

      const parsed = extractJson<Record<string, unknown>>(normalized.content, { silent: true });
      if (!hasRequiredFields(parsed, params.requiredFields)) {
        throw new WebResearchFormatError({
          model: normalizerModel,
          requiredFields: params.requiredFields,
          responsePreview: normalized.content.slice(0, 400),
          message:
            params.requiredFields.length > 0
              ? `JSON normalizer output missing required fields: ${params.requiredFields.join(", ")}`
              : "JSON normalizer output is not parseable JSON",
        });
      }

      return {
        ...normalized,
        content: JSON.stringify(parsed),
      };
    } catch (error) {
      lastError = error;
      openRouterLogger.error("normalizeWebResearchResultToJson", "JSON normalization attempt failed", {
        requestedModel: params.requestedModel,
        sourceModel: params.sourceModel,
        normalizerModel,
        attempt: idx + 1,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return null;
}

function isModelInCooldown(modelId: string): boolean {
  const cooldownUntil = webResearchModelCooldowns.get(modelId);
  if (!cooldownUntil) return false;
  if (Date.now() >= cooldownUntil) {
    webResearchModelCooldowns.delete(modelId);
    return false;
  }
  return true;
}

function markModelInCooldown(modelId: string): void {
  webResearchModelCooldowns.set(modelId, Date.now() + WEB_MODEL_FAILURE_COOLDOWN_MS);
}

function clearModelCooldown(modelId: string): void {
  webResearchModelCooldowns.delete(modelId);
}

function getWebResearchModelCandidates(primaryModel: string): string[] {
  const envFallbacks = parseEnvModelList(process.env.ORACLE_WEB_RESEARCH_FALLBACK_MODELS);
  const catalogFallbacks = WEB_RESEARCH_MODELS.map((m) => m.id);
  const ordered = [
    primaryModel,
    ...envFallbacks,
    ...DEFAULT_WEB_RESEARCH_FALLBACK_MODELS,
    ...catalogFallbacks,
  ];

  const seen = new Set<string>();
  const deduped = ordered.filter((m) => {
    if (!m || seen.has(m)) return false;
    seen.add(m);
    return true;
  });

  const healthy = deduped.filter((m) => !isModelInCooldown(m));
  const cooling = deduped.filter((m) => isModelInCooldown(m));

  return healthy.length > 0 ? [...healthy, ...cooling] : deduped;
}

function shouldTryNextWebResearchModel(error: unknown): boolean {
  if (error instanceof WebResearchFormatError) {
    return true;
  }

  if (error instanceof OpenRouterApiError) {
    if (
      [400, 401, 402, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504].includes(error.statusCode)
    ) {
      return true;
    }
  }
  return isRetryableError(error);
}

export function buildMessages(
  modelType: ModelType,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  outputMode: OutputMode = "text"
): OpenRouterMessage[] {
  const provider = inferProvider(model);
  const jsonGuardrail = outputMode === "json" ? getProviderJsonInstruction(provider) : null;

  if (modelType === "web_research") {
    const guardedPrompt = jsonGuardrail
      ? `<json_mode>${jsonGuardrail}</json_mode>\n\n${userPrompt}`
      : userPrompt;
    return [{ role: "user", content: guardedPrompt }];
  }

  const guardedSystemPrompt = jsonGuardrail
    ? `${systemPrompt}\n\n<json_mode>${jsonGuardrail}</json_mode>`
    : systemPrompt;

  return [
    { role: "system", content: guardedSystemPrompt },
    { role: "user", content: userPrompt },
  ];
}

export interface CallModelParams {
  model: string;
  messages: OpenRouterMessage[];
  temperature?: number;
  maxTokens?: number;
  reasoning?: boolean;
  priority?: number;
  outputMode?: OutputMode;
  jsonRequiredFields?: string[];
  disableNativeStructuredOutput?: boolean;
}

export async function callModel(params: CallModelParams): Promise<ModelCallResult> {
  const {
    model,
    messages,
    temperature = 0.7,
    maxTokens = 10000,
    reasoning = false,
    outputMode = "text",
    jsonRequiredFields = [],
    disableNativeStructuredOutput: forceDisableNativeStructuredOutput = false,
  } = params;

  const config = getConfig();
  const oracleConfig = getOracleConfig();
  const timeout = getModelTimeout(model);
  const { maxRetries } = getRetryConfig();
  let disableNativeStructuredOutput =
    forceDisableNativeStructuredOutput || modelsWithoutNativeStructuredOutput.has(model);

  // Check LLM cache for deterministic calls (temperature = 0)
  if (oracleConfig.enableLLMCache && temperature === 0 && messages.length >= 1) {
    const cacheKey = {
      model,
      systemPrompt: messages.find((m) => m.role === "system")?.content || "",
      userPrompt: messages.find((m) => m.role === "user")?.content || "",
      temperature,
    };
    const cached = getCachedLLMResponse<ModelCallResult>(cacheKey);
    if (cached) {
      openRouterLogger.debug("callModel", "Cache HIT for LLM call", { model });
      return cached;
    }
  }

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const startTime = Date.now();

      const requestBody: Record<string, unknown> = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      };

      if (reasoning && supportsReasoning(model)) {
        // OpenRouter expects reasoning as an object with effort level
        requestBody.reasoning = { effort: "high" };
      }

      if (outputMode === "json" && !disableNativeStructuredOutput) {
        requestBody.structured_outputs = true;
        if (jsonRequiredFields.length > 0) {
          requestBody.response_format = {
            type: "json_schema",
            json_schema: {
              name: "oracle_response",
              strict: false,
              schema: buildJsonSchema(jsonRequiredFields),
            },
          };
        } else {
          requestBody.response_format = { type: "json_object" };
        }
        if (process.env.ORACLE_DISABLE_RESPONSE_HEALING !== "true") {
          requestBody.plugins = [{ id: "response-healing" }];
        }
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "HTTP-Referer": config.siteUrl || "",
          "X-Title": config.siteName || "",
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;
      const responseText = await response.text();
      const body = safeJsonParse<OpenRouterApiResponse>(responseText);

      if (!response.ok) {
        const apiError = buildOpenRouterApiError(response.status, body, responseText);

        if (
          outputMode === "json" &&
          !disableNativeStructuredOutput &&
          apiError.isStructuredOutputIncompatibility
        ) {
          disableNativeStructuredOutput = true;
          modelsWithoutNativeStructuredOutput.add(model);
          openRouterLogger.warn(
            "callModel",
            "Model rejected structured output params; retrying with prompt-only JSON guardrails",
            {
              model,
              status: response.status,
              provider: apiError.providerName,
              providerMessage: apiError.providerMessage,
            }
          );
          continue;
        }

        if (isRetryableError(apiError, response.status)) {
          const delay = getRetryDelayWithJitter(attempt);
          openRouterLogger.warn("callModel", "Retry scheduled after API status failure", {
            attempt: attempt + 1,
            maxRetries,
            delayMs: Math.round(delay),
            status: response.status,
            model,
            provider: apiError.providerName,
            providerMessage: apiError.providerMessage,
          });
          await sleep(delay);
          continue;
        }
        throw apiError;
      }

      const choice = body?.choices?.[0];
      if (!choice?.message?.content) throw new Error("Invalid response format: missing message content");

      const result: ModelCallResult = {
        content: choice.message.content ?? "",
        reasoning: choice.message.reasoning ?? undefined,
        usage: {
          promptTokens: body?.usage?.prompt_tokens || 0,
          completionTokens: body?.usage?.completion_tokens || 0,
          totalTokens: body?.usage?.total_tokens || 0,
        },
        model: body?.model || model,
        latencyMs,
      };

      // Cache deterministic responses
      if (oracleConfig.enableLLMCache && temperature === 0 && messages.length >= 1) {
        const cacheKey = {
          model,
          systemPrompt: messages.find((m) => m.role === "system")?.content || "",
          userPrompt: messages.find((m) => m.role === "user")?.content || "",
          temperature,
        };
        setCachedLLMResponse(cacheKey, result);
      }

      return result;
    } catch (error) {
      if (attempt < maxRetries - 1 && isRetryableError(error)) {
        const delay = getRetryDelayWithJitter(attempt);
        openRouterLogger.warn("callModel", "Retry scheduled after transport/model error", {
          attempt: attempt + 1,
          maxRetries,
          delayMs: Math.round(delay),
          model,
          error: error instanceof Error ? error.message : "Unknown",
        });
        await sleep(delay);
        continue;
      }
      throw error;
    }
  }

  throw new Error("Failed after maximum retries");
}

export async function callWebResearchModel(
  model: string,
  prompt: string,
  options: {
    temperature?: number;
    maxTokens?: number;
    outputMode?: OutputMode;
    jsonRequiredFields?: string[];
  } = {}
): Promise<ModelCallResult> {
  const {
    temperature = 0.2,
    maxTokens = 10000,
    outputMode = "json",
    jsonRequiredFields = [],
  } = options;
  const oracleConfig = getOracleConfig();
  const cacheKey = { query: prompt, maxResults: 10, model };

  // Check web search cache
  if (oracleConfig.enableWebSearchCache) {
    const cached = getCachedWebSearch<ModelCallResult>(cacheKey);
    if (cached) {
      openRouterLogger.debug("callWebResearchModel", "Cache HIT for web search", {
        promptPreview: prompt.substring(0, 80),
        model,
      });

      if (outputMode !== "json") {
        return cached;
      }

      const parsedCached = extractJson<Record<string, unknown>>(cached.content, { silent: true });
      if (hasRequiredFields(parsedCached, jsonRequiredFields)) {
        return {
          ...cached,
          content: JSON.stringify(parsedCached),
        };
      }

      openRouterLogger.warn("callWebResearchModel", "Cached web response failed JSON schema check, normalizing", {
        requestedModel: model,
        cachedModel: cached.model,
        requiredFields: jsonRequiredFields,
      });

      const normalizedCached = await normalizeWebResearchResultToJson({
        requestedModel: model,
        sourceModel: cached.model || model,
        originalPrompt: prompt,
        rawContent: cached.content,
        requiredFields: jsonRequiredFields,
      });

      if (normalizedCached) {
        if (oracleConfig.enableWebSearchCache) {
          setCachedWebSearch(cacheKey, normalizedCached);
        }
        return normalizedCached;
      }

      openRouterLogger.warn("callWebResearchModel", "Cached response could not be normalized; fetching fresh result", {
        requestedModel: model,
      });
    }
  }

  const candidates = getWebResearchModelCandidates(model);
  const disableNativeStructuredOutputForWeb =
    process.env.ORACLE_ENABLE_NATIVE_JSON_FOR_WEB_RESEARCH !== "true";
  let lastError: unknown = null;
  let result: ModelCallResult | null = null;

  for (let index = 0; index < candidates.length; index++) {
    const candidate = candidates[index];
    const messages = buildMessages("web_research", candidate, "", prompt, outputMode);

    if (index > 0) {
      openRouterLogger.warn("callWebResearchModel", "Trying fallback web research model", {
        requestedModel: model,
        fallbackModel: candidate,
        attempt: index + 1,
        totalCandidates: candidates.length,
      });
    }

    try {
      const candidateResult = await callModel({
        model: candidate,
        messages,
        temperature,
        maxTokens,
        reasoning: false,
        outputMode,
        jsonRequiredFields,
        disableNativeStructuredOutput: disableNativeStructuredOutputForWeb,
      });

      let effectiveResult = candidateResult;
      if (outputMode === "json") {
        const parsed = extractJson<Record<string, unknown>>(candidateResult.content, { silent: true });
        if (hasRequiredFields(parsed, jsonRequiredFields)) {
          effectiveResult = {
            ...candidateResult,
            content: JSON.stringify(parsed),
          };
        } else {
          const normalized = await normalizeWebResearchResultToJson({
            requestedModel: model,
            sourceModel: candidate,
            originalPrompt: prompt,
            rawContent: candidateResult.content,
            requiredFields: jsonRequiredFields,
          });

          if (!normalized) {
            throw new WebResearchFormatError({
              model: candidate,
              requiredFields: jsonRequiredFields,
              responsePreview: candidateResult.content.slice(0, 400),
              message:
                jsonRequiredFields.length > 0
                  ? `Web research response missing required fields: ${jsonRequiredFields.join(", ")}`
                  : "Web research response is not valid JSON after normalization",
            });
          }
          effectiveResult = normalized;
        }
      }

      clearModelCooldown(candidate);
      result = effectiveResult;
      break;
    } catch (error) {
      lastError = error;
      markModelInCooldown(candidate);
      openRouterLogger.error("callWebResearchModel", "Web research model attempt failed", {
        requestedModel: model,
        candidateModel: candidate,
        attempt: index + 1,
        statusCode: error instanceof OpenRouterApiError ? error.statusCode : undefined,
        provider: error instanceof OpenRouterApiError ? error.providerName : undefined,
        error: error instanceof Error ? error.message : String(error),
      });

      if (!shouldTryNextWebResearchModel(error) || index === candidates.length - 1) {
        throw error;
      }
    }
  }

  if (!result) {
    throw (lastError instanceof Error ? lastError : new Error("All web research model candidates failed"));
  }

  // Cache the result
  if (oracleConfig.enableWebSearchCache) {
    setCachedWebSearch(cacheKey, result);
  }

  return result;
}

export async function callReasoningModel(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  options: {
    temperature?: number;
    maxTokens?: number;
    reasoning?: boolean;
    outputMode?: OutputMode;
    jsonRequiredFields?: string[];
  } = {}
): Promise<ModelCallResult> {
  const {
    temperature = 0.2,
    maxTokens = 10000,
    reasoning = true,
    outputMode = "json",
    jsonRequiredFields = [],
  } = options;
  const messages = buildMessages("reasoning", model, systemPrompt, userPrompt, outputMode);
  return callModel({
    model,
    messages,
    temperature,
    maxTokens,
    reasoning,
    outputMode,
    jsonRequiredFields,
  });
}

export interface ExtractJsonOptions {
  context?: LLMParseContext;
  silent?: boolean;
}

export function extractJson<T>(content: string, options?: ExtractJsonOptions): T | null {
  const attemptedFixes: string[] = [];

  if (!content || typeof content !== "string") {
    if (!options?.silent) {
      const ctx = options?.context || createLogContext(0, "extractJson", { expectedType: "unknown" });
      logJsonExtractionError(ctx, content ?? "", ["invalid_input"]);
    }
    return null;
  }

  // Helper to try parsing JSON with various fixes
  const tryParse = (text: string, fixDescription?: string): T | null => {
    if (fixDescription) {
      attemptedFixes.push(fixDescription);
    }

    // First try direct parse
    try {
      return JSON.parse(text) as T;
    } catch {
      // Try fixing common issues
    }

    // Try removing trailing commas
    try {
      const fixed = text.replace(/,\s*([}\]])/g, "$1");
      attemptedFixes.push("trailing_comma_removal");
      return JSON.parse(fixed) as T;
    } catch {
      // Continue to next fix
    }

    // Try completing truncated JSON by adding missing closing braces/brackets
    try {
      let fixed = text.trim();
      // Count open and close braces/brackets
      const openBraces = (fixed.match(/{/g) || []).length;
      const closeBraces = (fixed.match(/}/g) || []).length;
      const openBrackets = (fixed.match(/\[/g) || []).length;
      const closeBrackets = (fixed.match(/]/g) || []).length;

      // Add missing closing characters
      // First close any open strings (find last quote)
      if ((fixed.match(/"/g) || []).length % 2 !== 0) {
        fixed += '"';
        attemptedFixes.push("close_string");
      }

      // Add missing brackets
      for (let i = 0; i < openBrackets - closeBrackets; i++) {
        fixed += "]";
        attemptedFixes.push("add_closing_bracket");
      }

      // Add missing braces
      for (let i = 0; i < openBraces - closeBraces; i++) {
        fixed += "}";
        attemptedFixes.push("add_closing_brace");
      }

      // Remove trailing commas again after fixes
      fixed = fixed.replace(/,\s*([}\]])/g, "$1");

      return JSON.parse(fixed) as T;
    } catch {
      // Continue to next attempt
    }

    return null;
  };

  // 1. Try code block with closing backticks (```json ... ```)
  const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    const result = tryParse(codeBlockMatch[1].trim());
    if (result) return result;
  }

  // 2. Try code block without closing backticks (```json ... EOF)
  const openCodeBlockMatch = content.match(/```(?:json)?\s*([\s\S]+)/);
  if (openCodeBlockMatch) {
    // Extract everything after ```json and try to find JSON
    const afterCodeBlock = openCodeBlockMatch[1];
    // Look for JSON object starting with {
    const jsonStart = afterCodeBlock.indexOf("{");
    if (jsonStart !== -1) {
      const result = tryParse(afterCodeBlock.substring(jsonStart).trim());
      if (result) return result;
    }
  }

  // 3. Try to find JSON object or array anywhere in the content
  // Use a more careful approach to find the outermost JSON structure
  const jsonStartIndex = content.indexOf("{");
  if (jsonStartIndex !== -1) {
    // Find the matching content from first { to last }
    const fromBrace = content.substring(jsonStartIndex);
    const lastBrace = fromBrace.lastIndexOf("}");
    if (lastBrace !== -1) {
      const jsonCandidate = fromBrace.substring(0, lastBrace + 1);
      const result = tryParse(jsonCandidate);
      if (result) return result;
    }
    // If no closing brace, try the whole thing
    const result = tryParse(fromBrace);
    if (result) return result;
  }

  // 4. Try the entire content as JSON
  const result = tryParse(content, "entire_content");
  if (result) return result;

  // 5. Try advanced recovery strategies from llm-recovery module
  const advancedFixes = attemptJsonFixes(content);
  for (const fix of advancedFixes) {
    try {
      const recovered = JSON.parse(fix.fixed) as T;
      attemptedFixes.push(`advanced_${fix.method}`);
      return recovered;
    } catch {
      attemptedFixes.push(`advanced_${fix.method}_failed`);
    }
  }

  // 6. Try to extract from markdown/text with embedded JSON
  const embeddedMatch = content.match(/(?:Here(?:'s| is) (?:the )?(?:JSON|response|output)[:\s]*)([\s\S]*)/i);
  if (embeddedMatch) {
    const embeddedResult = tryParse(embeddedMatch[1].trim(), "embedded_json");
    if (embeddedResult) return embeddedResult;
  }

  // Log comprehensive error with context
  if (!options?.silent) {
    const ctx = options?.context || createLogContext(0, "extractJson", { expectedType: "unknown" });
    logJsonExtractionError(ctx, content, attemptedFixes);
  }

  return null;
}

/**
 * Extract JSON with fallback to partial data extraction
 * Returns both parsed data (if successful) and any partial data extracted
 */
export function extractJsonWithPartial<T>(
  content: string,
  requiredFields: string[],
  options?: ExtractJsonOptions
): { data: T | null; partial: Record<string, unknown> } {
  const data = extractJson<T>(content, { ...options, silent: true });

  if (data) {
    return { data, partial: {} };
  }

  // Extract partial data using regex-based extraction
  const partial = extractPartialData(content, requiredFields);

  // Log if we got partial data but not full JSON
  if (Object.keys(partial).length > 0 && !options?.silent) {
    const ctx = options?.context || createLogContext(0, "extractJsonWithPartial", { expectedType: "unknown" });
    openRouterLogger.warn("extractJsonWithPartial", "Recovered partial fields via regex fallback", {
      layer: ctx.layer,
      step: ctx.step,
      extractedFields: Object.keys(partial).length,
      requiredFields: requiredFields.length,
    });
  }

  return { data: null, partial };
}

// ============================================================
// JSON Response with Retry
// ============================================================

export interface JsonCallOptions {
  temperature?: number;
  maxTokens?: number;
  reasoning?: boolean;
  maxRetries?: number;
  requiredFields?: string[];
  layer?: number;
  step?: string;
}

export interface JsonCallResult<T> {
  data: T;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
  latencyMs: number;
  attempts: number;
  warnings: string[];
}

export async function callModelForJson<T>(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  options: JsonCallOptions = {}
): Promise<JsonCallResult<T>> {
  const {
    temperature = 0.7,
    maxTokens = 10000,
    reasoning = true,
    maxRetries = 3,
    requiredFields = [],
    layer,
    step,
  } = options;

  const warnings: string[] = [];
  let lastError: Error | null = null;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalTokens = 0;
  let lastModel = model;
  let totalLatency = 0;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const result = await callReasoningModel(model, systemPrompt, userPrompt, {
        temperature,
        maxTokens,
        reasoning,
        outputMode: "json",
        jsonRequiredFields: requiredFields,
      });

      totalPromptTokens = result.usage.promptTokens;
      totalCompletionTokens = result.usage.completionTokens;
      totalTokens = result.usage.totalTokens;
      lastModel = result.model;
      totalLatency = result.latencyMs;

      // Extract JSON
      const data = extractJson<T>(result.content);

      if (!data) {
        const preview = result.content.substring(0, 200);
        const errorMsg = `Failed to parse JSON from model response (attempt ${attempt + 1})`;
        openRouterLogger.warn("callModelForJson", errorMsg, {
          preview: `${preview}...`,
          model,
          layer,
          step,
        });

        if (attempt < maxRetries - 1) {
          warnings.push(`${errorMsg}. Retrying...`);
          await sleep(getRetryDelayWithJitter(attempt));
          continue;
        }

        throw new Error(`Malformed response: Unable to parse JSON after ${maxRetries} attempts`);
      }

      // Validate required fields
      if (requiredFields.length > 0) {
        const obj = data as Record<string, unknown>;
        const missingFields = requiredFields.filter(
          (field) => !(field in obj) || obj[field] === undefined || obj[field] === null
        );

        if (missingFields.length > 0) {
          const errorMsg = `Missing required fields: ${missingFields.join(", ")} (attempt ${attempt + 1})`;
          openRouterLogger.warn("callModelForJson", errorMsg, {
            model,
            layer,
            step,
            missingFields,
          });

          if (attempt < maxRetries - 1) {
            warnings.push(`${errorMsg}. Retrying...`);
            await sleep(getRetryDelayWithJitter(attempt));
            continue;
          }

          throw new Error(`Malformed response: ${errorMsg} after ${maxRetries} attempts`);
        }
      }

      // Success!
      if (attempt > 0) {
        warnings.push(`Succeeded on attempt ${attempt + 1}`);
      }

      return {
        data,
        usage: {
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          totalTokens,
        },
        model: lastModel,
        latencyMs: totalLatency,
        attempts: attempt + 1,
        warnings,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Check if this is a retryable error
      const errorMessage = lastError.message.toLowerCase();
      const isRetryable =
        errorMessage.includes("malformed") ||
        errorMessage.includes("parse") ||
        errorMessage.includes("json") ||
        errorMessage.includes("missing") ||
        isRetryableError(error);

      if (isRetryable && attempt < maxRetries - 1) {
        const delay = getRetryDelayWithJitter(attempt);
        warnings.push(`Attempt ${attempt + 1} failed: ${lastError.message}. Retrying in ${Math.round(delay)}ms...`);
        await sleep(delay);
        continue;
      }

      // Log the final failure context
      openRouterLogger.error("callModelForJson", "Final failure after retries", {
        layer: layer ?? "?",
        step: step ?? "?",
        attempts: attempt + 1,
        model,
      });
      throw lastError;
    }
  }

  throw lastError || new Error("Failed after maximum retries");
}

export async function testConnection(): Promise<{ success: boolean; message: string; latencyMs?: number }> {
  try {
    const result = await callModel({
      model: "meta-llama/llama-guard-3-8b",
      messages: [{ role: "user", content: "Say 'OK'" }],
      temperature: 0,
      maxTokens: 10,
    });
    return { success: true, message: "Connection successful", latencyMs: result.latencyMs };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Connection failed" };
  }
}

// ============================================================
// Re-export Recovery Utilities
// ============================================================

export {
  recoverProbability,
  recoverAndNormalizeProbabilities,
  extractPartialData,
  attemptJsonFixes,
} from "./oracle/llm-recovery";

export {
  createLogContext,
  logJsonExtractionError,
  logZodValidationError,
  logParseError,
  type LLMParseContext,
  type LLMParseError,
} from "./oracle/llm-error-logger";

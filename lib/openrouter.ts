import { OpenRouterMessage, ModelCallResult, ModelType } from "./types";
import { getModelTimeout, supportsReasoning } from "./models";
import { sleep } from "./utils";
import {
  getCachedWebSearch,
  setCachedWebSearch,
  getCachedLLMResponse,
  setCachedLLMResponse,
} from "./oracle/cache";
import { getConfig as getOracleConfig, getRetryConfig } from "./oracle/config";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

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

function isRetryableError(error: unknown, statusCode?: number): boolean {
  // Retryable status codes
  if (statusCode && [429, 500, 502, 503, 504].includes(statusCode)) {
    return true;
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

export function buildMessages(
  modelType: ModelType,
  systemPrompt: string,
  userPrompt: string
): OpenRouterMessage[] {
  if (modelType === "web_research") {
    return [{ role: "user", content: userPrompt }];
  }
  return [
    { role: "system", content: systemPrompt },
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
}

export async function callModel(params: CallModelParams): Promise<ModelCallResult> {
  const { model, messages, temperature = 0.7, maxTokens = 10000, reasoning = false } = params;

  const config = getConfig();
  const oracleConfig = getOracleConfig();
  const timeout = getModelTimeout(model);
  const { maxRetries } = getRetryConfig();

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
      console.log(`[OpenRouter] Cache HIT for LLM call (model: ${model})`);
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
      const body = await response.json();

      if (!response.ok) {
        if (isRetryableError(null, response.status)) {
          const delay = getRetryDelayWithJitter(attempt);
          console.log(`[OpenRouter] Retrying (attempt ${attempt + 1}/${maxRetries}) after ${Math.round(delay)}ms - Status: ${response.status}`);
          await sleep(delay);
          continue;
        }
        throw new Error(body?.error?.message || `API error: ${response.status}`);
      }

      const choice = body.choices?.[0];
      if (!choice?.message) throw new Error("Invalid response format");

      const result: ModelCallResult = {
        content: choice.message.content,
        reasoning: choice.message.reasoning,
        usage: {
          promptTokens: body.usage?.prompt_tokens || 0,
          completionTokens: body.usage?.completion_tokens || 0,
          totalTokens: body.usage?.total_tokens || 0,
        },
        model: body.model,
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
        console.log(`[OpenRouter] Retrying (attempt ${attempt + 1}/${maxRetries}) after ${Math.round(delay)}ms - Error: ${error instanceof Error ? error.message : "Unknown"}`);
        await sleep(delay);
        continue;
      }
      throw error;
    }
  }

  throw new Error("Failed after maximum retries");
}

export async function callWebResearchModel(model: string, prompt: string): Promise<ModelCallResult> {
  const oracleConfig = getOracleConfig();

  // Check web search cache
  if (oracleConfig.enableWebSearchCache) {
    const cacheKey = { query: prompt, maxResults: 10 };
    const cached = getCachedWebSearch<ModelCallResult>(cacheKey);
    if (cached) {
      console.log(`[OpenRouter] Cache HIT for web search: "${prompt.substring(0, 50)}..."`);
      return cached;
    }
  }

  const messages = buildMessages("web_research", "", prompt);
  const result = await callModel({ model, messages, temperature: 0.3, maxTokens: 10000, reasoning: false });

  // Cache the result
  if (oracleConfig.enableWebSearchCache) {
    const cacheKey = { query: prompt, maxResults: 10 };
    setCachedWebSearch(cacheKey, result);
  }

  return result;
}

export async function callReasoningModel(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxTokens?: number; reasoning?: boolean } = {}
): Promise<ModelCallResult> {
  const { temperature = 0.7, maxTokens = 10000, reasoning = true } = options;
  const messages = buildMessages("reasoning", systemPrompt, userPrompt);
  return callModel({ model, messages, temperature, maxTokens, reasoning });
}

export function extractJson<T>(content: string): T | null {
  if (!content || typeof content !== "string") {
    console.error("[extractJson] Invalid content:", typeof content);
    return null;
  }

  // Helper to try parsing JSON with various fixes
  const tryParse = (text: string): T | null => {
    // First try direct parse
    try {
      return JSON.parse(text) as T;
    } catch {
      // Try fixing common issues
    }

    // Try removing trailing commas
    try {
      const fixed = text.replace(/,\s*([}\]])/g, "$1");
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
      }

      // Add missing brackets
      for (let i = 0; i < openBrackets - closeBrackets; i++) {
        fixed += "]";
      }

      // Add missing braces
      for (let i = 0; i < openBraces - closeBraces; i++) {
        fixed += "}";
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
  const result = tryParse(content);
  if (result) return result;

  console.error("[extractJson] Failed to parse content as JSON");
  console.error("[extractJson] Content preview:", content.substring(0, 500));
  return null;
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

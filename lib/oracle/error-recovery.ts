// ============================================================
// Error Recovery and Graceful Degradation Framework
// ============================================================

// ============================================================
// Degradation Levels
// ============================================================

export type DegradationLevel = "none" | "partial" | "fallback" | "critical";

export interface DegradationState {
  level: DegradationLevel;
  affectedLayers: number[];
  warnings: string[];
  canContinue: boolean;
  reducedConfidence: boolean;
}

// ============================================================
// Error Classification
// ============================================================

export type SuggestedAction = "retry" | "skip" | "fallback" | "abort";

export interface ClassifiedError {
  original: Error;
  isRecoverable: boolean;
  layer: number;
  step: string;
  suggestedAction: SuggestedAction;
  userMessage: string;
  technicalDetails: string;
}

export function classifyError(error: unknown, context?: { layer?: number; step?: string }): ClassifiedError {
  const err = error instanceof Error ? error : new Error(String(error));
  const message = err.message.toLowerCase();

  // Rate limit errors (429)
  if (message.includes("429") || message.includes("rate limit") || message.includes("too many requests")) {
    return {
      original: err,
      isRecoverable: true,
      layer: context?.layer ?? 0,
      step: context?.step ?? "api_call",
      suggestedAction: "retry",
      userMessage: "Rate limit exceeded. The system is automatically retrying.",
      technicalDetails: err.message,
    };
  }

  // Network timeout errors
  if (message.includes("timeout") || message.includes("etimedout") || message.includes("econnreset")) {
    return {
      original: err,
      isRecoverable: true,
      layer: context?.layer ?? 0,
      step: context?.step ?? "network",
      suggestedAction: "retry",
      userMessage: "Network timeout. The system is automatically retrying.",
      technicalDetails: err.message,
    };
  }

  // Network connection errors
  if (message.includes("econnrefused") || message.includes("enotfound") || message.includes("eai_again")) {
    return {
      original: err,
      isRecoverable: true,
      layer: context?.layer ?? 0,
      step: context?.step ?? "network",
      suggestedAction: "retry",
      userMessage: "Network connection issue. The system is automatically retrying.",
      technicalDetails: err.message,
    };
  }

  // Server errors (5xx)
  if (message.includes("500") || message.includes("502") || message.includes("503") || message.includes("504")) {
    return {
      original: err,
      isRecoverable: true,
      layer: context?.layer ?? 0,
      step: context?.step ?? "api_call",
      suggestedAction: "retry",
      userMessage: "Server temporarily unavailable. The system is automatically retrying.",
      technicalDetails: err.message,
    };
  }

  // API key errors
  if (message.includes("401") || message.includes("unauthorized") || message.includes("api key") || message.includes("invalid key")) {
    return {
      original: err,
      isRecoverable: false,
      layer: context?.layer ?? 0,
      step: context?.step ?? "authentication",
      suggestedAction: "abort",
      userMessage: "API authentication failed. Please check your API key configuration.",
      technicalDetails: err.message,
    };
  }

  // JSON parse errors
  if (message.includes("json") || message.includes("parse") || message.includes("unexpected token")) {
    return {
      original: err,
      isRecoverable: true,
      layer: context?.layer ?? 0,
      step: context?.step ?? "parsing",
      suggestedAction: "fallback",
      userMessage: "Response parsing failed. Using fallback values.",
      technicalDetails: err.message,
    };
  }

  // Layer-specific handling
  const layer = context?.layer ?? 0;

  // Layer 4 (Black Swan) is optional - always skippable
  if (layer === 4) {
    return {
      original: err,
      isRecoverable: true,
      layer: 4,
      step: context?.step ?? "black_swan",
      suggestedAction: "skip",
      userMessage: "Black swan detection encountered an issue. Proceeding without tail risk analysis.",
      technicalDetails: err.message,
    };
  }

  // Layer 5 (Calibration) can use fallback
  if (layer === 5) {
    return {
      original: err,
      isRecoverable: true,
      layer: 5,
      step: context?.step ?? "calibration",
      suggestedAction: "fallback",
      userMessage: "Calibration encountered an issue. Using simplified calibration.",
      technicalDetails: err.message,
    };
  }

  // Layer 1 without completion is critical
  if (layer === 1) {
    return {
      original: err,
      isRecoverable: false,
      layer: 1,
      step: context?.step ?? "decomposition",
      suggestedAction: "abort",
      userMessage: "Question decomposition failed. Cannot proceed with forecast.",
      technicalDetails: err.message,
    };
  }

  // Default: unknown errors
  return {
    original: err,
    isRecoverable: false,
    layer: context?.layer ?? 0,
    step: context?.step ?? "unknown",
    suggestedAction: "abort",
    userMessage: "An unexpected error occurred. Please try again.",
    technicalDetails: err.message,
  };
}

// ============================================================
// Degradation Decision Logic
// ============================================================

export function shouldContinueAfterError(
  classifiedError: ClassifiedError,
  currentLayer: number,
  completedLayers: number[]
): { continue: boolean; degradationLevel: DegradationLevel } {
  // Layer 1 must complete - no fallback possible
  if (classifiedError.layer === 1 && !completedLayers.includes(1)) {
    return { continue: false, degradationLevel: "critical" };
  }

  // If we have Layer 1 complete, we can continue with degradation
  if (completedLayers.includes(1)) {
    // Layer 4 is always optional
    if (classifiedError.layer === 4) {
      return { continue: true, degradationLevel: "partial" };
    }

    // Layer 5 can use fallback
    if (classifiedError.layer === 5 && classifiedError.isRecoverable) {
      return { continue: true, degradationLevel: "fallback" };
    }

    // Layers 2 and 3 require at least partial completion
    if (classifiedError.layer === 2 || classifiedError.layer === 3) {
      return { continue: classifiedError.isRecoverable, degradationLevel: "partial" };
    }
  }

  return {
    continue: classifiedError.isRecoverable,
    degradationLevel: classifiedError.isRecoverable ? "partial" : "critical",
  };
}

// ============================================================
// Partial Result Handling
// ============================================================

export interface PartialResult<T> {
  data: T | null;
  success: boolean;
  degraded: boolean;
  warnings: string[];
  skippedSteps: string[];
}

export function createPartialResult<T>(
  data: T,
  degraded: boolean = false,
  warnings: string[] = [],
  skippedSteps: string[] = []
): PartialResult<T> {
  return {
    data,
    success: true,
    degraded,
    warnings,
    skippedSteps,
  };
}

export function createFailedResult<T>(warnings: string[], skippedSteps: string[]): PartialResult<T> {
  return {
    data: null,
    success: false,
    degraded: true,
    warnings,
    skippedSteps,
  };
}

// ============================================================
// Error Formatting
// ============================================================

export function formatErrorForUser(classified: ClassifiedError): string {
  return classified.userMessage;
}

export function formatErrorForLogging(classified: ClassifiedError): Record<string, unknown> {
  return {
    message: classified.original.message,
    layer: classified.layer,
    step: classified.step,
    isRecoverable: classified.isRecoverable,
    suggestedAction: classified.suggestedAction,
    stack: classified.original.stack,
  };
}

// ============================================================
// Recovery Helpers
// ============================================================

export function canRetry(classified: ClassifiedError, attemptCount: number, maxRetries: number): boolean {
  if (classified.suggestedAction !== "retry") {
    return false;
  }
  return attemptCount < maxRetries;
}

export function getRetryDelay(attemptCount: number, baseDelay: number = 1000, maxDelay: number = 30000): number {
  // Exponential backoff with jitter
  const exponentialDelay = Math.min(baseDelay * Math.pow(2, attemptCount), maxDelay);
  const jitter = Math.random() * 500;
  return exponentialDelay + jitter;
}

// ============================================================
// Malformed Response Detection
// ============================================================

export interface MalformedResponseError {
  type: "missing_field" | "invalid_type" | "invalid_value" | "empty_response" | "truncated" | "invalid_json";
  field?: string;
  expectedType?: string;
  actualValue?: unknown;
  message: string;
}

export function isMalformedResponse(response: unknown, expectedFields: string[]): MalformedResponseError | null {
  // Check for empty/null response
  if (response === null || response === undefined) {
    return {
      type: "empty_response",
      message: "Response is null or undefined",
    };
  }

  // Check if response is an object
  if (typeof response !== "object") {
    return {
      type: "invalid_type",
      expectedType: "object",
      actualValue: typeof response,
      message: `Expected object, got ${typeof response}`,
    };
  }

  // Check for required fields
  const obj = response as Record<string, unknown>;
  for (const field of expectedFields) {
    if (!(field in obj) || obj[field] === undefined || obj[field] === null) {
      return {
        type: "missing_field",
        field,
        message: `Missing required field: ${field}`,
      };
    }
  }

  return null;
}

export function detectTruncatedResponse(text: string): boolean {
  // Common truncation indicators
  const truncationPatterns = [
    /\.\.\.$/, // Ends with ...
    /\.\.\."$/, // Ends with ..."
    /\.\.\.'$/, // Ends with ...'
    /":\s*$/, // Ends with ": (incomplete JSON)
    /,\s*$/, // Ends with , (incomplete JSON array/object)
    /\[\s*$/, // Ends with [ (incomplete array)
    /\{\s*$/, // Ends with { (incomplete object)
  ];

  for (const pattern of truncationPatterns) {
    if (pattern.test(text.trim())) {
      return true;
    }
  }

  // Check for unbalanced brackets/braces (simple check)
  const openBrackets = (text.match(/\[/g) || []).length;
  const closeBrackets = (text.match(/\]/g) || []).length;
  const openBraces = (text.match(/\{/g) || []).length;
  const closeBraces = (text.match(/\}/g) || []).length;

  if (openBrackets !== closeBrackets || openBraces !== closeBraces) {
    return true;
  }

  return false;
}

// ============================================================
// Auto-Retry with Malformed Response Handling
// ============================================================

export interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  retryOnMalformed: boolean;
  layer?: number;
  step?: string;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  retryOnMalformed: true,
};

export async function withRetry<T>(
  fn: () => Promise<T>,
  validate: (result: T) => MalformedResponseError | null,
  config: Partial<RetryConfig> = {}
): Promise<{ result: T; attempts: number; warnings: string[] }> {
  const cfg = { ...DEFAULT_RETRY_CONFIG, ...config };
  let lastError: Error | null = null;
  let lastMalformedError: MalformedResponseError | null = null;
  const warnings: string[] = [];

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      const result = await fn();

      // Validate the response
      const malformedError = validate(result);
      if (malformedError) {
        lastMalformedError = malformedError;

        if (cfg.retryOnMalformed && attempt < cfg.maxRetries) {
          const delay = getRetryDelay(attempt, cfg.baseDelay, cfg.maxDelay);
          warnings.push(`Attempt ${attempt + 1}: Malformed response (${malformedError.message}). Retrying in ${Math.round(delay)}ms...`);
          await sleep(delay);
          continue;
        }

        // Last attempt - throw the malformed error
        throw new Error(`Malformed response after ${attempt + 1} attempts: ${malformedError.message}`);
      }

      // Success!
      if (attempt > 0) {
        warnings.push(`Succeeded on attempt ${attempt + 1}`);
      }

      return { result, attempts: attempt + 1, warnings };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Classify the error to see if we should retry
      const classified = classifyError(error, { layer: cfg.layer, step: cfg.step });

      if (classified.suggestedAction === "retry" && attempt < cfg.maxRetries) {
        const delay = getRetryDelay(attempt, cfg.baseDelay, cfg.maxDelay);
        warnings.push(`Attempt ${attempt + 1}: ${classified.userMessage} Retrying in ${Math.round(delay)}ms...`);
        await sleep(delay);
        continue;
      }

      // Non-retryable error or max retries reached
      throw error;
    }
  }

  // Should not reach here, but throw last error as fallback
  throw lastError || new Error(lastMalformedError?.message || "Unknown retry failure");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================
// Layer-Specific Retry Wrappers
// ============================================================

export async function retryLayerExecution<T>(
  layer: number,
  step: string,
  fn: () => Promise<T>,
  validate: (result: T) => MalformedResponseError | null,
  onWarning?: (warning: string) => void
): Promise<T> {
  const config: Partial<RetryConfig> = {
    layer,
    step,
    maxRetries: layer === 1 ? 2 : 3, // Layer 1 is critical, fewer retries
    retryOnMalformed: true,
  };

  const { result, warnings } = await withRetry(fn, validate, config);

  // Report warnings
  for (const warning of warnings) {
    console.warn(`[Layer ${layer}/${step}] ${warning}`);
    onWarning?.(warning);
  }

  return result;
}

// ============================================================
// Degradation State Builder
// ============================================================

export function buildDegradationState(
  errors: ClassifiedError[],
  completedLayers: number[]
): DegradationState {
  if (errors.length === 0) {
    return {
      level: "none",
      affectedLayers: [],
      warnings: [],
      canContinue: true,
      reducedConfidence: false,
    };
  }

  const affectedLayers = Array.from(new Set(errors.map((e) => e.layer)));
  const warnings = errors.map((e) => e.userMessage);
  const hasAbort = errors.some((e) => e.suggestedAction === "abort");
  const hasFallback = errors.some((e) => e.suggestedAction === "fallback");
  const hasSkip = errors.some((e) => e.suggestedAction === "skip");

  let level: DegradationLevel;
  if (hasAbort) {
    level = "critical";
  } else if (hasFallback) {
    level = "fallback";
  } else if (hasSkip) {
    level = "partial";
  } else {
    level = "none";
  }

  return {
    level,
    affectedLayers,
    warnings,
    canContinue: !hasAbort && completedLayers.includes(1),
    reducedConfidence: hasFallback || hasSkip,
  };
}

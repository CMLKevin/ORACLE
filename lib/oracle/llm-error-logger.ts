/**
 * Comprehensive error logging for malformed LLM outputs
 *
 * This module provides structured logging for LLM response parsing failures,
 * helping identify common issues like truncation, invalid JSON, missing fields,
 * and type mismatches.
 */

import { ZodError, ZodIssue } from "zod";

// ============================================================
// Configuration
// ============================================================

const LLM_ERROR_LOG_ENABLED = process.env.NODE_ENV !== "test";
const MAX_CONTENT_PREVIEW_LENGTH = 1000;
const MAX_SAMPLE_LINES = 20;

// ============================================================
// Types
// ============================================================

export interface LLMParseContext {
  layer: number;
  step: string;
  model?: string;
  expectedType?: string;
  forecastId?: string;
}

export interface LLMParseError {
  timestamp: string;
  context: LLMParseContext;
  errorType: LLMErrorType;
  message: string;
  details: Record<string, unknown>;
  contentPreview: string;
  contentLength: number;
  suggestions: string[];
}

export type LLMErrorType =
  | "JSON_EXTRACTION_FAILED"
  | "JSON_PARSE_ERROR"
  | "ZOD_VALIDATION_FAILED"
  | "MISSING_REQUIRED_FIELDS"
  | "TYPE_MISMATCH"
  | "TRUNCATED_RESPONSE"
  | "EMPTY_RESPONSE"
  | "MALFORMED_STRUCTURE"
  | "UNKNOWN_ERROR";

// ============================================================
// Error Pattern Detection
// ============================================================

interface DetectedPattern {
  pattern: LLMErrorType;
  confidence: number;
  details: Record<string, unknown>;
}

function detectErrorPatterns(content: string): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];

  // Empty or whitespace-only response
  if (!content || content.trim().length === 0) {
    patterns.push({
      pattern: "EMPTY_RESPONSE",
      confidence: 1.0,
      details: { contentLength: content?.length ?? 0 },
    });
    return patterns;
  }

  // Truncation detection
  const truncationIndicators = [
    // Incomplete JSON structures (using [\s\S] for cross-line matching instead of /s flag)
    { regex: /[{[](?:[^}\]]*$)/, reason: "unclosed_brace_or_bracket" },
    { regex: /"[^"]*$/, reason: "unclosed_string" },
    { regex: /,\s*$/, reason: "trailing_comma" },
    // Common truncation messages
    { regex: /\.\.\.\s*$/, reason: "ellipsis_ending" },
    { regex: /I'll continue/i, reason: "continuation_message" },
    { regex: /output truncated/i, reason: "truncation_notice" },
  ];

  for (const indicator of truncationIndicators) {
    if (indicator.regex.test(content)) {
      patterns.push({
        pattern: "TRUNCATED_RESPONSE",
        confidence: 0.8,
        details: { reason: indicator.reason },
      });
      break;
    }
  }

  // Mismatched braces/brackets
  const openBraces = (content.match(/{/g) || []).length;
  const closeBraces = (content.match(/}/g) || []).length;
  const openBrackets = (content.match(/\[/g) || []).length;
  const closeBrackets = (content.match(/]/g) || []).length;

  if (openBraces !== closeBraces || openBrackets !== closeBrackets) {
    patterns.push({
      pattern: "MALFORMED_STRUCTURE",
      confidence: 0.9,
      details: {
        openBraces,
        closeBraces,
        openBrackets,
        closeBrackets,
        braceImbalance: openBraces - closeBraces,
        bracketImbalance: openBrackets - closeBrackets,
      },
    });
  }

  // No JSON-like content found
  if (!content.includes("{") && !content.includes("[")) {
    patterns.push({
      pattern: "JSON_EXTRACTION_FAILED",
      confidence: 0.9,
      details: { reason: "no_json_markers_found" },
    });
  }

  return patterns;
}

// ============================================================
// Content Sampling
// ============================================================

function sampleContent(content: string, maxLength: number = MAX_CONTENT_PREVIEW_LENGTH): string {
  if (!content) return "[empty]";

  const trimmed = content.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  // Take beginning and end for context
  const headLength = Math.floor(maxLength * 0.6);
  const tailLength = Math.floor(maxLength * 0.3);

  const head = trimmed.substring(0, headLength);
  const tail = trimmed.substring(trimmed.length - tailLength);
  const omittedLength = trimmed.length - headLength - tailLength;

  return `${head}\n\n... [${omittedLength} characters omitted] ...\n\n${tail}`;
}

// Utility for line-based sampling (exported for potential future use)
export function extractFirstNLines(content: string, n: number = MAX_SAMPLE_LINES): string {
  const lines = content.split("\n");
  if (lines.length <= n) {
    return content;
  }
  return lines.slice(0, n).join("\n") + `\n... [${lines.length - n} more lines]`;
}

// ============================================================
// Zod Error Formatting
// ============================================================

interface FormattedZodIssue {
  path: string;
  message: string;
  code: string;
  expected?: string;
  received?: string;
}

function formatZodIssues(issues: ZodIssue[]): FormattedZodIssue[] {
  return issues.map((issue) => {
    const formatted: FormattedZodIssue = {
      path: issue.path.join(".") || "(root)",
      message: issue.message,
      code: issue.code,
    };

    // Add type mismatch details
    if (issue.code === "invalid_type") {
      const typedIssue = issue as ZodIssue & { expected?: string; received?: string };
      formatted.expected = typedIssue.expected;
      formatted.received = typedIssue.received;
    }

    return formatted;
  });
}

function categorizeZodErrors(issues: ZodIssue[]): {
  missingFields: string[];
  typeMismatches: FormattedZodIssue[];
  otherIssues: FormattedZodIssue[];
} {
  const missingFields: string[] = [];
  const typeMismatches: FormattedZodIssue[] = [];
  const otherIssues: FormattedZodIssue[] = [];

  for (const issue of issues) {
    const formatted = formatZodIssues([issue])[0];

    if (issue.code === "invalid_type" && (issue as { received?: string }).received === "undefined") {
      missingFields.push(formatted.path);
    } else if (issue.code === "invalid_type") {
      typeMismatches.push(formatted);
    } else {
      otherIssues.push(formatted);
    }
  }

  return { missingFields, typeMismatches, otherIssues };
}

// ============================================================
// Suggestion Generation
// ============================================================

function generateSuggestions(
  errorType: LLMErrorType,
  patterns: DetectedPattern[],
  zodCategories?: ReturnType<typeof categorizeZodErrors>
): string[] {
  const suggestions: string[] = [];

  switch (errorType) {
    case "EMPTY_RESPONSE":
      suggestions.push("Check if the model is returning an empty response");
      suggestions.push("Verify API key and model availability");
      suggestions.push("Consider increasing max_tokens if response is being cut off");
      break;

    case "TRUNCATED_RESPONSE":
      suggestions.push("Increase maxTokens in the model call");
      suggestions.push("Simplify the prompt to require a shorter response");
      suggestions.push("Consider breaking the request into smaller parts");
      break;

    case "JSON_EXTRACTION_FAILED":
      suggestions.push("The model may have responded in plain text instead of JSON");
      suggestions.push("Add explicit JSON formatting instructions to the prompt");
      suggestions.push("Check if the prompt clearly requests JSON output format");
      break;

    case "MALFORMED_STRUCTURE":
      for (const pattern of patterns) {
        if (pattern.pattern === "MALFORMED_STRUCTURE") {
          const details = pattern.details as { braceImbalance?: number; bracketImbalance?: number };
          if ((details.braceImbalance ?? 0) > 0) {
            suggestions.push(`Missing ${details.braceImbalance} closing brace(s)`);
          }
          if ((details.bracketImbalance ?? 0) > 0) {
            suggestions.push(`Missing ${details.bracketImbalance} closing bracket(s)`);
          }
        }
      }
      suggestions.push("Response may have been truncated mid-JSON");
      break;

    case "ZOD_VALIDATION_FAILED":
    case "MISSING_REQUIRED_FIELDS":
      if (zodCategories?.missingFields.length) {
        suggestions.push(`Missing required fields: ${zodCategories.missingFields.join(", ")}`);
        suggestions.push("Update the prompt to explicitly request these fields");
      }
      break;

    case "TYPE_MISMATCH":
      if (zodCategories?.typeMismatches.length) {
        for (const mismatch of zodCategories.typeMismatches.slice(0, 3)) {
          suggestions.push(
            `Field '${mismatch.path}': expected ${mismatch.expected}, got ${mismatch.received}`
          );
        }
      }
      suggestions.push("Add explicit type examples in the prompt");
      break;

    default:
      suggestions.push("Check the raw model output for unexpected formatting");
      suggestions.push("Consider adding more explicit formatting instructions");
  }

  return suggestions;
}

// ============================================================
// Main Logging Functions
// ============================================================

/**
 * Log a JSON extraction failure with full context
 */
export function logJsonExtractionError(
  context: LLMParseContext,
  rawContent: string,
  attemptedFixes?: string[]
): LLMParseError {
  const patterns = detectErrorPatterns(rawContent);
  const primaryPattern = patterns[0]?.pattern || "JSON_EXTRACTION_FAILED";

  const error: LLMParseError = {
    timestamp: new Date().toISOString(),
    context,
    errorType: primaryPattern,
    message: `Failed to extract JSON from LLM response`,
    details: {
      detectedPatterns: patterns,
      attemptedFixes: attemptedFixes || [],
      hasCodeBlock: rawContent?.includes("```") ?? false,
      hasJsonMarker: rawContent?.includes("```json") ?? false,
    },
    contentPreview: sampleContent(rawContent),
    contentLength: rawContent?.length ?? 0,
    suggestions: generateSuggestions(primaryPattern, patterns),
  };

  if (LLM_ERROR_LOG_ENABLED) {
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`[LLM Parse Error] Layer ${context.layer} - ${context.step}`);
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`Timestamp: ${error.timestamp}`);
    console.error(`Error Type: ${error.errorType}`);
    console.error(`Model: ${context.model || "unknown"}`);
    console.error(`Expected Type: ${context.expectedType || "unknown"}`);
    if (context.forecastId) {
      console.error(`Forecast ID: ${context.forecastId}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    console.error("Detected Patterns:");
    for (const pattern of patterns) {
      console.error(`  - ${pattern.pattern} (confidence: ${pattern.confidence})`);
      console.error(`    Details: ${JSON.stringify(pattern.details)}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    console.error("Suggestions:");
    for (const suggestion of error.suggestions) {
      console.error(`  • ${suggestion}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    console.error("Content Preview:");
    console.error(error.contentPreview);
    console.error("═══════════════════════════════════════════════════════════════\n");
  }

  return error;
}

/**
 * Log a Zod validation failure with detailed field analysis
 */
export function logZodValidationError(
  context: LLMParseContext,
  zodError: ZodError,
  parsedData: unknown,
  rawContent?: string
): LLMParseError {
  const categories = categorizeZodErrors(zodError.issues);

  let errorType: LLMErrorType = "ZOD_VALIDATION_FAILED";
  if (categories.missingFields.length > 0 && categories.typeMismatches.length === 0) {
    errorType = "MISSING_REQUIRED_FIELDS";
  } else if (categories.typeMismatches.length > 0 && categories.missingFields.length === 0) {
    errorType = "TYPE_MISMATCH";
  }

  const patterns = rawContent ? detectErrorPatterns(rawContent) : [];

  const error: LLMParseError = {
    timestamp: new Date().toISOString(),
    context,
    errorType,
    message: `Zod validation failed: ${zodError.issues.length} issue(s)`,
    details: {
      issueCount: zodError.issues.length,
      missingFields: categories.missingFields,
      typeMismatches: categories.typeMismatches,
      otherIssues: categories.otherIssues,
      parsedDataKeys: parsedData && typeof parsedData === "object" ? Object.keys(parsedData) : [],
    },
    contentPreview: rawContent
      ? sampleContent(rawContent)
      : JSON.stringify(parsedData, null, 2).substring(0, MAX_CONTENT_PREVIEW_LENGTH),
    contentLength: rawContent?.length ?? JSON.stringify(parsedData).length,
    suggestions: generateSuggestions(errorType, patterns, categories),
  };

  if (LLM_ERROR_LOG_ENABLED) {
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`[LLM Validation Error] Layer ${context.layer} - ${context.step}`);
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`Timestamp: ${error.timestamp}`);
    console.error(`Error Type: ${error.errorType}`);
    console.error(`Model: ${context.model || "unknown"}`);
    console.error(`Expected Type: ${context.expectedType || "unknown"}`);
    if (context.forecastId) {
      console.error(`Forecast ID: ${context.forecastId}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    console.error(`Total Issues: ${zodError.issues.length}`);

    if (categories.missingFields.length > 0) {
      console.error(`\nMissing Fields (${categories.missingFields.length}):`);
      for (const field of categories.missingFields) {
        console.error(`  ✗ ${field}`);
      }
    }

    if (categories.typeMismatches.length > 0) {
      console.error(`\nType Mismatches (${categories.typeMismatches.length}):`);
      for (const mismatch of categories.typeMismatches) {
        console.error(`  ✗ ${mismatch.path}: expected ${mismatch.expected}, got ${mismatch.received}`);
      }
    }

    if (categories.otherIssues.length > 0) {
      console.error(`\nOther Issues (${categories.otherIssues.length}):`);
      for (const issue of categories.otherIssues) {
        console.error(`  ✗ ${issue.path}: ${issue.message}`);
      }
    }

    console.error("───────────────────────────────────────────────────────────────");
    console.error("Suggestions:");
    for (const suggestion of error.suggestions) {
      console.error(`  • ${suggestion}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    console.error("Parsed Data Preview:");
    console.error(JSON.stringify(parsedData, null, 2).substring(0, 500));
    console.error("═══════════════════════════════════════════════════════════════\n");
  }

  return error;
}

/**
 * Log a generic parsing error with context
 */
export function logParseError(
  context: LLMParseContext,
  error: Error,
  rawContent?: string
): LLMParseError {
  const patterns = rawContent ? detectErrorPatterns(rawContent) : [];
  const errorType: LLMErrorType = error.message.includes("JSON")
    ? "JSON_PARSE_ERROR"
    : "UNKNOWN_ERROR";

  const parseError: LLMParseError = {
    timestamp: new Date().toISOString(),
    context,
    errorType,
    message: error.message,
    details: {
      errorName: error.name,
      stack: error.stack?.split("\n").slice(0, 5),
    },
    contentPreview: rawContent ? sampleContent(rawContent) : "[no content]",
    contentLength: rawContent?.length ?? 0,
    suggestions: generateSuggestions(errorType, patterns),
  };

  if (LLM_ERROR_LOG_ENABLED) {
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`[LLM Parse Error] Layer ${context.layer} - ${context.step}`);
    console.error("═══════════════════════════════════════════════════════════════");
    console.error(`Timestamp: ${parseError.timestamp}`);
    console.error(`Error: ${error.message}`);
    console.error(`Model: ${context.model || "unknown"}`);
    if (context.forecastId) {
      console.error(`Forecast ID: ${context.forecastId}`);
    }
    console.error("───────────────────────────────────────────────────────────────");
    if (rawContent) {
      console.error("Content Preview:");
      console.error(parseError.contentPreview);
    }
    console.error("═══════════════════════════════════════════════════════════════\n");
  }

  return parseError;
}

/**
 * Create a context object for logging
 */
export function createLogContext(
  layer: number,
  step: string,
  options?: { model?: string; expectedType?: string; forecastId?: string }
): LLMParseContext {
  return {
    layer,
    step,
    model: options?.model,
    expectedType: options?.expectedType,
    forecastId: options?.forecastId,
  };
}

/**
 * Utility to wrap safeParse with automatic error logging
 */
export function safeParseWithLogging<T>(
  schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false; error: ZodError } },
  data: unknown,
  context: LLMParseContext,
  rawContent?: string
): { success: true; data: T } | { success: false; error: ZodError; logged: LLMParseError } {
  const result = schema.safeParse(data);

  if (!result.success) {
    const logged = logZodValidationError(context, result.error, data, rawContent);
    return { success: false, error: result.error, logged };
  }

  return result;
}

/**
 * Helper to log successful parsing (for debugging/tracing)
 */
export function logParseSuccess(context: LLMParseContext, dataType: string): void {
  if (process.env.ORACLE_TRACE_PARSING === "true") {
    console.log(
      `[LLM Parse Success] Layer ${context.layer} - ${context.step}: Successfully parsed ${dataType}`
    );
  }
}

export default {
  logJsonExtractionError,
  logZodValidationError,
  logParseError,
  createLogContext,
  safeParseWithLogging,
  logParseSuccess,
};

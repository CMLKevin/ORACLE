/**
 * Malformed LLM Output Recovery Mechanisms
 *
 * This module provides comprehensive recovery strategies for handling
 * malformed, truncated, or invalid LLM responses. It attempts multiple
 * recovery techniques before failing.
 */

import { ZodError, ZodType } from "zod";
import { logJsonExtractionError, LLMParseContext } from "./llm-error-logger";

// ============================================================
// Types
// ============================================================

export interface RecoveryResult<T> {
  success: boolean;
  data?: T;
  recoveryMethod?: string;
  partialData?: Partial<T>;
  errors: string[];
  suggestions: string[];
}

export interface RecoveryOptions {
  context: LLMParseContext;
  schema?: ZodType<unknown>;
  requiredFields?: string[];
  defaults?: Record<string, unknown>;
  maxRecoveryAttempts?: number;
}

interface JsonFixResult {
  fixed: string;
  method: string;
}

// ============================================================
// JSON Recovery Strategies
// ============================================================

/**
 * Attempt to fix common JSON issues in LLM output
 */
export function attemptJsonFixes(content: string): JsonFixResult[] {
  const fixes: JsonFixResult[] = [];

  // Strategy 1: Remove trailing commas
  try {
    const fixed1 = content.replace(/,(\s*[}\]])/g, "$1");
    JSON.parse(fixed1);
    fixes.push({ fixed: fixed1, method: "trailing_comma_removal" });
  } catch {
    // Continue
  }

  // Strategy 2: Complete truncated strings
  try {
    let fixed2 = content.trim();
    const quoteCount = (fixed2.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) {
      fixed2 += '"';
    }
    JSON.parse(fixed2);
    fixes.push({ fixed: fixed2, method: "close_string" });
  } catch {
    // Continue
  }

  // Strategy 3: Balance braces and brackets
  try {
    let fixed3 = content.trim();
    const openBraces = (fixed3.match(/{/g) || []).length;
    const closeBraces = (fixed3.match(/}/g) || []).length;
    const openBrackets = (fixed3.match(/\[/g) || []).length;
    const closeBrackets = (fixed3.match(/]/g) || []).length;

    // Close any open strings first
    const quoteCount = (fixed3.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) {
      fixed3 += '"';
    }

    // Add missing brackets
    for (let i = 0; i < openBrackets - closeBrackets; i++) {
      fixed3 += "]";
    }

    // Add missing braces
    for (let i = 0; i < openBraces - closeBraces; i++) {
      fixed3 += "}";
    }

    // Remove trailing commas
    fixed3 = fixed3.replace(/,(\s*[}\]])/g, "$1");

    JSON.parse(fixed3);
    fixes.push({ fixed: fixed3, method: "balance_braces_brackets" });
  } catch {
    // Continue
  }

  // Strategy 4: Extract innermost complete JSON object
  try {
    const objectMatch = content.match(/\{[^{}]*\}/);
    if (objectMatch) {
      JSON.parse(objectMatch[0]);
      fixes.push({ fixed: objectMatch[0], method: "extract_inner_object" });
    }
  } catch {
    // Continue
  }

  // Strategy 5: Remove comments (some models add them)
  try {
    const fixed5 = content
      .replace(/\/\/[^\n]*/g, "") // Single line comments
      .replace(/\/\*[\s\S]*?\*\//g, ""); // Multi-line comments
    JSON.parse(fixed5);
    fixes.push({ fixed: fixed5, method: "remove_comments" });
  } catch {
    // Continue
  }

  // Strategy 6: Fix unescaped quotes in strings
  try {
    // This is tricky - try to find patterns like "field": "value with " unescaped quote"
    // and escape the inner quotes
    const fixed6 = content.replace(
      /:\s*"([^"]*)"([^",}\]]*)"([^"]*?)"/g,
      ': "$1\\"$2\\"$3"'
    );
    JSON.parse(fixed6);
    fixes.push({ fixed: fixed6, method: "escape_inner_quotes" });
  } catch {
    // Continue
  }

  // Strategy 7: Replace single quotes with double quotes
  try {
    const fixed7 = content.replace(/'/g, '"');
    JSON.parse(fixed7);
    fixes.push({ fixed: fixed7, method: "replace_single_quotes" });
  } catch {
    // Continue
  }

  // Strategy 8: Handle newlines in strings
  try {
    // Replace literal newlines inside strings with \n
    const fixed8 = content.replace(/"([^"]*)\n([^"]*)"/g, '"$1\\n$2"');
    JSON.parse(fixed8);
    fixes.push({ fixed: fixed8, method: "escape_newlines" });
  } catch {
    // Continue
  }

  return fixes;
}

/**
 * Extract partial data from malformed JSON using regex
 */
export function extractPartialData(content: string, fields: string[]): Record<string, unknown> {
  const extracted: Record<string, unknown> = {};

  for (const field of fields) {
    // Try to extract string values
    const stringMatch = content.match(new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    if (stringMatch) {
      extracted[field] = stringMatch[1].replace(/\\"/g, '"').replace(/\\n/g, "\n");
      continue;
    }

    // Try to extract number values
    const numberMatch = content.match(new RegExp(`"${field}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`));
    if (numberMatch) {
      extracted[field] = parseFloat(numberMatch[1]);
      continue;
    }

    // Try to extract boolean values
    const boolMatch = content.match(new RegExp(`"${field}"\\s*:\\s*(true|false)`));
    if (boolMatch) {
      extracted[field] = boolMatch[1] === "true";
      continue;
    }

    // Try to extract array values (simple case)
    const arrayMatch = content.match(new RegExp(`"${field}"\\s*:\\s*\\[((?:[^\\[\\]]|\\[[^\\]]*\\])*)\\]`));
    if (arrayMatch) {
      try {
        extracted[field] = JSON.parse(`[${arrayMatch[1]}]`);
      } catch {
        // Try to extract array items individually
        const items = arrayMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
        extracted[field] = items;
      }
      continue;
    }

    // Try to extract nested object (simplified)
    const objectMatch = content.match(new RegExp(`"${field}"\\s*:\\s*(\\{[^{}]*\\})`));
    if (objectMatch) {
      try {
        extracted[field] = JSON.parse(objectMatch[1]);
      } catch {
        // Store as string if parse fails
        extracted[field] = objectMatch[1];
      }
    }
  }

  return extracted;
}

/**
 * Attempt to reconstruct valid data from partial extraction + defaults
 */
export function reconstructWithDefaults<T>(
  partial: Record<string, unknown>,
  defaults: Record<string, unknown>,
  schema?: ZodType<T>
): { success: boolean; data?: T; errors: string[] } {
  const errors: string[] = [];
  const merged = { ...defaults, ...partial };

  if (!schema) {
    return { success: true, data: merged as T, errors: [] };
  }

  const result = schema.safeParse(merged);
  if (result.success) {
    return { success: true, data: result.data, errors: [] };
  }

  // Log which fields are still missing/invalid
  for (const issue of result.error.issues) {
    errors.push(`${issue.path.join(".")}: ${issue.message}`);
  }

  return { success: false, errors };
}

// ============================================================
// High-Level Recovery Functions
// ============================================================

/**
 * Comprehensive JSON extraction with multiple recovery strategies
 */
export function recoverJson<T>(
  content: string,
  options: RecoveryOptions
): RecoveryResult<T> {
  const errors: string[] = [];
  const suggestions: string[] = [];

  if (!content || typeof content !== "string") {
    return {
      success: false,
      errors: ["Empty or invalid content"],
      suggestions: ["Ensure the model is returning a response"],
    };
  }

  // Step 1: Try direct parse
  try {
    const data = JSON.parse(content) as T;
    return { success: true, data, recoveryMethod: "direct_parse", errors: [], suggestions: [] };
  } catch (e) {
    errors.push(`Direct parse failed: ${(e as Error).message}`);
  }

  // Step 2: Try to extract JSON from code blocks
  const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      const data = JSON.parse(codeBlockMatch[1].trim()) as T;
      return { success: true, data, recoveryMethod: "code_block_extraction", errors: [], suggestions: [] };
    } catch {
      errors.push("Code block extraction failed");
    }
  }

  // Step 3: Try to find JSON object/array in content
  const jsonStart = content.indexOf("{");
  const jsonEnd = content.lastIndexOf("}");
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const jsonCandidate = content.substring(jsonStart, jsonEnd + 1);
      const data = JSON.parse(jsonCandidate) as T;
      return { success: true, data, recoveryMethod: "substring_extraction", errors: [], suggestions: [] };
    } catch {
      errors.push("Substring extraction failed");
    }
  }

  // Step 4: Try automated fixes
  const fixes = attemptJsonFixes(content);
  for (const fix of fixes) {
    try {
      const data = JSON.parse(fix.fixed) as T;
      return { success: true, data, recoveryMethod: fix.method, errors: [], suggestions: [] };
    } catch {
      // Continue to next fix
    }
  }

  if (fixes.length > 0) {
    errors.push(`Attempted ${fixes.length} JSON fixes but none succeeded`);
  }

  // Step 5: Try partial data extraction
  if (options.requiredFields && options.requiredFields.length > 0) {
    const partial = extractPartialData(content, options.requiredFields);
    const partialKeys = Object.keys(partial);

    if (partialKeys.length > 0) {
      suggestions.push(`Partially extracted fields: ${partialKeys.join(", ")}`);

      // Try to reconstruct with defaults
      if (options.defaults) {
        const reconstructed = reconstructWithDefaults<T>(
          partial,
          options.defaults,
          options.schema as ZodType<T> | undefined
        );

        if (reconstructed.success && reconstructed.data) {
          return {
            success: true,
            data: reconstructed.data,
            recoveryMethod: "partial_extraction_with_defaults",
            partialData: partial as Partial<T>,
            errors: [],
            suggestions: [`Recovered using defaults for missing fields`],
          };
        } else {
          errors.push(...reconstructed.errors);
        }
      }

      // Return partial data even if not complete
      return {
        success: false,
        partialData: partial as Partial<T>,
        recoveryMethod: "partial_extraction",
        errors,
        suggestions: [
          "Consider providing default values for missing fields",
          "Review the prompt to ensure clear JSON output instructions",
        ],
      };
    }
  }

  // Step 6: Generate suggestions based on content analysis
  if (!content.includes("{")) {
    suggestions.push("Response contains no JSON object markers - model may have responded in plain text");
    suggestions.push("Add explicit JSON formatting instructions to the prompt");
  }

  const openBraces = (content.match(/{/g) || []).length;
  const closeBraces = (content.match(/}/g) || []).length;
  if (openBraces !== closeBraces) {
    suggestions.push(`Unbalanced braces: ${openBraces} open, ${closeBraces} close - likely truncated response`);
    suggestions.push("Increase maxTokens to prevent truncation");
  }

  // Log the comprehensive error
  logJsonExtractionError(options.context, content, fixes.map(f => f.method));

  return {
    success: false,
    errors,
    suggestions,
  };
}

/**
 * Validate and recover parsed data against a Zod schema
 */
export function recoverValidation<T>(
  data: unknown,
  schema: ZodType<T>,
  options: RecoveryOptions
): RecoveryResult<T> {
  const errors: string[] = [];
  const suggestions: string[] = [];

  // Step 1: Direct validation
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, recoveryMethod: "direct_validation", errors: [], suggestions: [] };
  }

  // Step 2: Analyze validation errors
  const missingFields: string[] = [];
  const typeErrors: string[] = [];

  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    if (issue.code === "invalid_type" && (issue as { received?: string }).received === "undefined") {
      missingFields.push(path);
    } else {
      typeErrors.push(`${path}: ${issue.message}`);
    }
  }

  if (missingFields.length > 0) {
    errors.push(`Missing required fields: ${missingFields.join(", ")}`);
  }
  if (typeErrors.length > 0) {
    errors.push(...typeErrors);
  }

  // Step 3: Try to recover with defaults
  if (options.defaults && typeof data === "object" && data !== null) {
    const merged = { ...options.defaults, ...data };
    const retryResult = schema.safeParse(merged);

    if (retryResult.success) {
      return {
        success: true,
        data: retryResult.data,
        recoveryMethod: "defaults_merge",
        errors: [],
        suggestions: [`Applied defaults for: ${missingFields.join(", ")}`],
      };
    }
  }

  // Step 4: Try partial coercion for common type mismatches
  if (typeof data === "object" && data !== null) {
    const coerced = coerceTypes(data as Record<string, unknown>, result.error);
    const coercedResult = schema.safeParse(coerced);

    if (coercedResult.success) {
      return {
        success: true,
        data: coercedResult.data,
        recoveryMethod: "type_coercion",
        errors: [],
        suggestions: ["Applied automatic type coercion"],
      };
    }
  }

  // Generate suggestions
  if (missingFields.length > 0) {
    suggestions.push("Update prompt to explicitly request these required fields");
    suggestions.push("Add example JSON structure in the prompt");
  }
  if (typeErrors.length > 0) {
    suggestions.push("Add type annotations in prompt (e.g., 'probability must be a number between 0 and 1')");
  }

  return {
    success: false,
    partialData: data as Partial<T>,
    errors,
    suggestions,
  };
}

/**
 * Attempt to coerce common type mismatches
 */
function coerceTypes(data: Record<string, unknown>, error: ZodError): Record<string, unknown> {
  const coerced = { ...data };

  for (const issue of error.issues) {
    if (issue.code !== "invalid_type") continue;

    const path = issue.path;
    let current: Record<string, unknown> = coerced;

    // Navigate to parent
    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      if (typeof current[key] === "object" && current[key] !== null) {
        current = current[key] as Record<string, unknown>;
      } else {
        break;
      }
    }

    const finalKey = path[path.length - 1];
    const value = current[finalKey];
    const expected = (issue as { expected?: string }).expected;
    const received = (issue as { received?: string }).received;

    // String to number
    if (expected === "number" && received === "string" && typeof value === "string") {
      const num = parseFloat(value);
      if (!isNaN(num)) {
        current[finalKey] = num;
      }
    }

    // Number to string
    if (expected === "string" && received === "number" && typeof value === "number") {
      current[finalKey] = String(value);
    }

    // String "true"/"false" to boolean
    if (expected === "boolean" && received === "string" && typeof value === "string") {
      if (value.toLowerCase() === "true") current[finalKey] = true;
      if (value.toLowerCase() === "false") current[finalKey] = false;
    }

    // Single item to array
    if (expected === "array" && value !== undefined && !Array.isArray(value)) {
      current[finalKey] = [value];
    }

    // Empty string to undefined (for optional fields)
    if (received === "string" && value === "") {
      current[finalKey] = undefined;
    }
  }

  return coerced;
}

// ============================================================
// Specialized Recovery for Common ORACLE Structures
// ============================================================

/**
 * Default values for Layer 1 ParsedQuestion
 */
export const PARSED_QUESTION_DEFAULTS = {
  target: "Unknown prediction target",
  timeframe: "Unspecified timeframe",
  forYes: "Conditions not specified",
  forNo: "Conditions not specified",
  ambiguities: [],
  currentState: "Current state unknown",
};

/**
 * Default values for probability estimates
 */
export const PROBABILITY_ESTIMATE_DEFAULTS = {
  estimate: 0.5,
  confidence: 0.5,
  reasoning: "No reasoning provided",
};

/**
 * Default values for Layer 2 agent responses
 */
export const AGENT_ESTIMATE_DEFAULTS = {
  mainEstimate: 0.5,
  confidence: 0.5,
  keyFactors: [],
  reasoning: "Agent did not provide reasoning",
};

/**
 * Default values for multi-outcome probability distributions
 */
export function createDefaultDistribution(outcomeIds: string[]): {
  outcomes: Array<{ outcomeId: string; probability: number; confidence: number }>;
} {
  const equalProb = 1 / outcomeIds.length;
  return {
    outcomes: outcomeIds.map((id) => ({
      outcomeId: id,
      probability: equalProb,
      confidence: 0.3,
    })),
  };
}

/**
 * Recover a probability value from various formats
 */
export function recoverProbability(value: unknown): number | null {
  if (typeof value === "number" && value >= 0 && value <= 1) {
    return value;
  }

  if (typeof value === "string") {
    // Handle percentage strings like "75%"
    const percentMatch = value.match(/^(\d+(?:\.\d+)?)\s*%$/);
    if (percentMatch) {
      return parseFloat(percentMatch[1]) / 100;
    }

    // Handle decimal strings
    const num = parseFloat(value);
    if (!isNaN(num)) {
      if (num >= 0 && num <= 1) return num;
      if (num > 1 && num <= 100) return num / 100; // Interpret as percentage
    }

    // Handle word descriptions
    const lowerValue = value.toLowerCase();
    if (lowerValue.includes("very high") || lowerValue.includes("almost certain")) return 0.9;
    if (lowerValue.includes("high") || lowerValue.includes("likely")) return 0.75;
    if (lowerValue.includes("moderate") || lowerValue.includes("even")) return 0.5;
    if (lowerValue.includes("low") || lowerValue.includes("unlikely")) return 0.25;
    if (lowerValue.includes("very low") || lowerValue.includes("almost impossible")) return 0.1;
  }

  return null;
}

/**
 * Recover an array of probabilities and normalize them
 */
export function recoverAndNormalizeProbabilities(
  outcomes: Array<{ outcomeId: string; probability?: unknown; confidence?: unknown }>
): Array<{ outcomeId: string; probability: number; confidence: number }> {
  const recovered = outcomes.map((o) => ({
    outcomeId: o.outcomeId,
    probability: recoverProbability(o.probability) ?? (1 / outcomes.length),
    confidence: typeof o.confidence === "number" ? o.confidence : 0.5,
  }));

  // Normalize probabilities to sum to 1
  const sum = recovered.reduce((acc, o) => acc + o.probability, 0);
  if (sum > 0 && sum !== 1) {
    for (const o of recovered) {
      o.probability = o.probability / sum;
    }
  }

  return recovered;
}

export default {
  attemptJsonFixes,
  extractPartialData,
  reconstructWithDefaults,
  recoverJson,
  recoverValidation,
  recoverProbability,
  recoverAndNormalizeProbabilities,
  PARSED_QUESTION_DEFAULTS,
  PROBABILITY_ESTIMATE_DEFAULTS,
  AGENT_ESTIMATE_DEFAULTS,
  createDefaultDistribution,
};

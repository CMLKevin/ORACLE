import { z } from "zod";
import { WEB_RESEARCH_MODELS, REASONING_MODELS, isValidModelId } from "./models";
import type { QuestionType } from "./oracle/types";

// ============================================================================
// Outcome Definition Schema (for multi-outcome forecasting)
// ============================================================================

// Schema for editing outcomes (allows empty labels during editing)
export const outcomeDefinitionSchema = z.object({
  id: z.string().min(1, "Outcome ID is required"),
  label: z
    .string()
    .max(100, "Outcome label must be less than 100 characters"),
  description: z
    .string()
    .max(500, "Outcome description must be less than 500 characters")
    .optional(),
  isOther: z.boolean().default(false),
  order: z.number().int().min(0),
});

export type OutcomeDefinitionSchema = z.infer<typeof outcomeDefinitionSchema>;

// ============================================================================
// Outcome Configuration Schema
// ============================================================================

export const outcomeConfigSchema = z
  .object({
    outcomes: z
      .array(outcomeDefinitionSchema)
      .min(2, "At least 2 outcomes are required")
      .max(8, "Maximum 8 outcomes allowed"),
    includesOther: z.boolean().default(true),
  })
  .refine(
    (data) => {
      // For multi-outcome, exactly one "Other" outcome must exist
      const otherCount = data.outcomes.filter((o) => o.isOther).length;
      if (data.includesOther && otherCount !== 1) {
        return false;
      }
      if (!data.includesOther && otherCount !== 0) {
        return false;
      }
      return true;
    },
    {
      message: "Multi-outcome questions must have exactly one 'Other' outcome",
    }
  )
  .refine(
    (data) => {
      // Check for unique IDs
      const ids = data.outcomes.map((o) => o.id);
      return new Set(ids).size === ids.length;
    },
    {
      message: "All outcome IDs must be unique",
    }
  )
  .refine(
    (data) => {
      // Check for unique labels (case-insensitive)
      const labels = data.outcomes.map((o) => o.label.trim().toLowerCase());
      return new Set(labels).size === labels.length;
    },
    {
      message: "All outcome labels must be unique",
    }
  );

export type OutcomeConfigSchema = z.infer<typeof outcomeConfigSchema>;

// ============================================================================
// Forecast Input Schema (supports both binary and multi-outcome)
// ============================================================================

export const forecastInputSchema = z
  .object({
    statusQuo: z
      .string()
      .min(50, "Status quo must be at least 50 characters")
      .max(5000, "Status quo must be less than 5000 characters"),
    resolutionConditions: z
      .string()
      .min(20, "Resolution conditions must be at least 20 characters")
      .max(2000, "Resolution conditions must be less than 2000 characters"),
    webResearchModel: z
      .string()
      .refine(
        (val) => WEB_RESEARCH_MODELS.some((m) => m.id === val),
        "Invalid web research model"
      ),
    reasoningModel: z
      .string()
      .refine(
        (val) => REASONING_MODELS.some((m) => m.id === val),
        "Invalid reasoning model"
      ),
    enableBlackSwan: z.boolean().default(true),
    // Multi-outcome fields
    questionType: z.enum(["binary", "multi_outcome"]).default("binary"),
    outcomes: z.array(outcomeDefinitionSchema).optional(),
  })
  .refine(
    (data) => {
      // If multi-outcome, outcomes array must be provided with 2-8 items
      if (data.questionType === "multi_outcome") {
        if (!data.outcomes || data.outcomes.length < 2) {
          return false;
        }
        if (data.outcomes.length > 8) {
          return false;
        }
        // Must have exactly one "Other" outcome
        const otherCount = data.outcomes.filter((o) => o.isOther).length;
        if (otherCount !== 1) {
          return false;
        }
        // All non-Other outcomes must have non-empty labels
        const nonOtherOutcomes = data.outcomes.filter((o) => !o.isOther);
        const emptyLabels = nonOtherOutcomes.filter((o) => !o.label.trim());
        if (emptyLabels.length > 0) {
          return false;
        }
      }
      return true;
    },
    {
      message:
        "All outcome labels are required. Please fill in all outcome names.",
      path: ["outcomes"],
    }
  )
  .refine(
    (data) => {
      // Check unique IDs if outcomes provided
      if (data.outcomes && data.outcomes.length > 0) {
        const ids = data.outcomes.map((o) => o.id.trim());
        return new Set(ids).size === ids.length;
      }
      return true;
    },
    {
      message: "All outcome IDs must be unique",
      path: ["outcomes"],
    }
  )
  .refine(
    (data) => {
      if (data.outcomes && data.outcomes.length > 0) {
        const labels = data.outcomes.map((o) => o.label.trim().toLowerCase());
        return new Set(labels).size === labels.length;
      }
      return true;
    },
    {
      message: "All outcome labels must be unique",
      path: ["outcomes"],
    }
  );

export type ForecastInputSchema = z.infer<typeof forecastInputSchema>;

export const userSettingsSchema = z.object({
  defaultWebResearchModel: z.string().refine(isValidModelId),
  defaultReasoningModel: z.string().refine(isValidModelId),
  probabilityFormat: z.enum(["percentage", "decimal"]),
  defaultConfidenceInterval: z.enum(["50", "90", "both"]),
  viewDensity: z.enum(["compact", "detailed"]),
  customApiKey: z.string().nullable().optional(),
});

export type UserSettingsSchema = z.infer<typeof userSettingsSchema>;

export function validateForecastInput(data: unknown): {
  success: boolean;
  data?: ForecastInputSchema;
  errors?: Record<string, string>;
} {
  const result = forecastInputSchema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  const errors: Record<string, string> = {};
  result.error.errors.forEach((err) => {
    errors[err.path.join(".")] = err.message;
  });
  return { success: false, errors };
}

export function getCharacterCountStatus(
  value: string,
  min: number,
  max: number
): { count: number; status: "ok" | "warning" | "error"; message: string } {
  const count = value.length;
  if (count < min) return { count, status: "error", message: `${min - count} more characters needed` };
  if (count > max * 0.9) return { count, status: "warning", message: `${max - count} characters remaining` };
  return { count, status: "ok", message: `${count} / ${max}` };
}

// ============================================================================
// Outcome Validation Helpers
// ============================================================================

/**
 * Validates an array of outcomes for multi-outcome forecasting
 */
export function validateOutcomes(outcomes: unknown[]): {
  success: boolean;
  data?: OutcomeDefinitionSchema[];
  errors?: string[];
} {
  const errors: string[] = [];
  const validOutcomes: OutcomeDefinitionSchema[] = [];

  if (!Array.isArray(outcomes)) {
    return { success: false, errors: ["Outcomes must be an array"] };
  }

  if (outcomes.length < 2) {
    errors.push("At least 2 outcomes are required");
  }

  if (outcomes.length > 8) {
    errors.push("Maximum 8 outcomes allowed");
  }

  // Validate each outcome
  const seenIds = new Set<string>();
  const seenLabels = new Set<string>();
  let otherCount = 0;

  for (let i = 0; i < outcomes.length; i++) {
    const result = outcomeDefinitionSchema.safeParse(outcomes[i]);
    if (!result.success) {
      result.error.errors.forEach((err) => {
        errors.push(`Outcome ${i + 1}: ${err.message}`);
      });
    } else {
      // Check for duplicate IDs
      if (seenIds.has(result.data.id)) {
        errors.push(`Outcome ${i + 1}: Duplicate ID "${result.data.id}"`);
      } else {
        seenIds.add(result.data.id);
      }

      // Check for duplicate labels (case-insensitive)
      const lowerLabel = result.data.label.trim().toLowerCase();
      if (seenLabels.has(lowerLabel)) {
        errors.push(`Outcome ${i + 1}: Duplicate label "${result.data.label}"`);
      } else {
        seenLabels.add(lowerLabel);
      }

      // Count "Other" outcomes
      if (result.data.isOther) {
        otherCount++;
      }

      validOutcomes.push(result.data);
    }
  }

  // Must have exactly one "Other" outcome
  if (otherCount === 0) {
    errors.push('Missing required "Other/None of above" outcome');
  } else if (otherCount > 1) {
    errors.push('Only one "Other" outcome is allowed');
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return { success: true, data: validOutcomes };
}

/**
 * Creates default binary outcomes (Yes/No)
 */
export function createDefaultBinaryOutcomes(): OutcomeDefinitionSchema[] {
  return [
    { id: "yes", label: "Yes", isOther: false, order: 0 },
    { id: "no", label: "No", isOther: false, order: 1 },
  ];
}

/**
 * Creates a new "Other" outcome with proper ordering
 */
export function createOtherOutcome(order: number): OutcomeDefinitionSchema {
  return {
    id: "other",
    label: "Other / None of the above",
    description: "Any outcome not explicitly listed",
    isOther: true,
    order,
  };
}

/**
 * Generates a unique outcome ID from a label
 */
export function generateOutcomeId(label: string, existingIds: string[]): string {
  // Convert to lowercase, replace spaces/special chars with dashes
  let baseId = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 30);

  if (!baseId) {
    baseId = "outcome";
  }

  // Ensure uniqueness
  let id = baseId;
  let counter = 1;
  while (existingIds.includes(id)) {
    id = `${baseId}-${counter}`;
    counter++;
  }

  return id;
}

/**
 * Validates that a probability distribution sums to approximately 1.0
 */
export function validateProbabilityDistribution(
  probabilities: number[],
  tolerance: number = 0.001
): { valid: boolean; sum: number; message?: string } {
  const sum = probabilities.reduce((acc, p) => acc + p, 0);

  if (Math.abs(sum - 1.0) > tolerance) {
    return {
      valid: false,
      sum,
      message: `Probabilities sum to ${sum.toFixed(4)}, expected 1.0`,
    };
  }

  // Check all probabilities are in valid range
  for (let i = 0; i < probabilities.length; i++) {
    if (probabilities[i] < 0 || probabilities[i] > 1) {
      return {
        valid: false,
        sum,
        message: `Probability at index ${i} is ${probabilities[i]}, must be between 0 and 1`,
      };
    }
  }

  return { valid: true, sum };
}

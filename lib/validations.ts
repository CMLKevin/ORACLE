import { z } from "zod";
import { WEB_RESEARCH_MODELS, REASONING_MODELS, isValidModelId } from "./models";

export const forecastInputSchema = z.object({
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
    .refine((val) => WEB_RESEARCH_MODELS.some((m) => m.id === val), "Invalid web research model"),
  reasoningModel: z
    .string()
    .refine((val) => REASONING_MODELS.some((m) => m.id === val), "Invalid reasoning model"),
  enableBlackSwan: z.boolean().default(true),
});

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

"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Loader2,
  Clock,
  Coins,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Save,
  AlertTriangle,
  AlertCircle,
  List,
  ToggleLeft,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  useFormPersistence,
  useUnsavedChangesWarning,
  formatLastSaved,
} from "@/hooks/use-form-persistence";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ModelSelector } from "@/components/settings/model-selector";
import { OutcomeEditor, createInitialMultiOutcomes } from "@/components/forecast/outcome-editor";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  forecastInputSchema,
  ForecastInputSchema,
  getCharacterCountStatus,
  type OutcomeDefinitionSchema,
} from "@/lib/validations";
import {
  WEB_RESEARCH_MODELS,
  REASONING_MODELS,
  DEFAULT_WEB_RESEARCH_MODEL,
  DEFAULT_REASONING_MODEL,
  estimateTotalForecastTime,
  estimateTokenUsage,
  getModelById,
} from "@/lib/models";
import { useSettingsStore } from "@/lib/store";
import type { QuestionType } from "@/lib/oracle/types";

export function ForecastInputForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Get default models from settings
  const defaultWebModel = useSettingsStore(
    (s) => s.defaultWebResearchModel
  );
  const defaultReasonModel = useSettingsStore(
    (s) => s.defaultReasoningModel
  );

  const form = useForm<ForecastInputSchema>({
    resolver: zodResolver(forecastInputSchema),
    defaultValues: {
      statusQuo: "",
      resolutionConditions: "",
      webResearchModel: defaultWebModel || DEFAULT_WEB_RESEARCH_MODEL,
      reasoningModel: defaultReasonModel || DEFAULT_REASONING_MODEL,
      enableBlackSwan: true,
      questionType: "binary",
      outcomes: undefined,
    },
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = form;

  // Watch form values
  const statusQuo = watch("statusQuo");
  const resolutionConditions = watch("resolutionConditions");
  const webResearchModel = watch("webResearchModel");
  const reasoningModel = watch("reasoningModel");
  const enableBlackSwan = watch("enableBlackSwan");
  const questionType = watch("questionType") as QuestionType;
  const watchedOutcomes = watch("outcomes");

  // Local state for multi-outcome editing (separate from form to allow interactive editing)
  const [multiOutcomes, setMultiOutcomes] = useState<OutcomeDefinitionSchema[]>(
    createInitialMultiOutcomes()
  );
  const [outcomeErrors, setOutcomeErrors] = useState<string[]>([]);

  // Sync local multiOutcomes with form when form is hydrated from persistence
  useEffect(() => {
    if (watchedOutcomes && watchedOutcomes.length > 0) {
      // Form was hydrated from persistence - sync local state
      setMultiOutcomes(watchedOutcomes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount

  // Ensure form outcomes stay in sync when questionType is multi_outcome
  useEffect(() => {
    if (questionType === "multi_outcome") {
      setValue("outcomes", multiOutcomes, { shouldValidate: false });
    }
  }, [questionType, multiOutcomes, setValue]);

  // Form persistence - auto-save draft to localStorage
  const { hasSavedDraft, lastSavedAt, clearDraft } = useFormPersistence({
    key: "forecast-input",
    form,
    exclude: ["webResearchModel", "reasoningModel"], // Don't persist model settings
  });

  // Warn before leaving with unsaved changes
  useUnsavedChangesWarning(isDirty && !hasSavedDraft);

  // Handler for question type change
  const handleQuestionTypeChange = useCallback(
    (newType: QuestionType) => {
      setValue("questionType", newType);
      if (newType === "multi_outcome") {
        // Ensure a valid editable outcome set exists.
        const seedOutcomes =
          multiOutcomes.length >= 2 ? multiOutcomes : createInitialMultiOutcomes();
        setMultiOutcomes(seedOutcomes);
        setValue("outcomes", seedOutcomes);
      } else {
        // Clear outcomes for binary
        setValue("outcomes", undefined);
      }
      setOutcomeErrors([]);
    },
    [setValue, multiOutcomes]
  );

  // Handler for outcome changes
  const handleOutcomesChange = useCallback(
    (newOutcomes: OutcomeDefinitionSchema[]) => {
      setMultiOutcomes(newOutcomes);
      if (questionType === "multi_outcome") {
        setValue("outcomes", newOutcomes);
      }
      // Validate outcomes
      const errors: string[] = [];
      const nonOtherOutcomes = newOutcomes.filter((o) => !o.isOther);
      const emptyLabels = nonOtherOutcomes.filter((o) => !o.label.trim());
      const otherCount = newOutcomes.filter((o) => o.isOther).length;

      if (emptyLabels.length > 0) {
        errors.push(`${emptyLabels.length} outcome(s) missing labels`);
      }
      if (otherCount !== 1) {
        errors.push('Exactly one "Other" outcome is required');
      }

      const trimmedLabels = nonOtherOutcomes
        .map((o) => o.label.trim().toLowerCase())
        .filter(Boolean);
      if (new Set(trimmedLabels).size !== trimmedLabels.length) {
        errors.push("Outcome labels must be unique");
      }

      const ids = newOutcomes.map((o) => o.id);
      if (new Set(ids).size !== ids.length) {
        errors.push("Outcome IDs must be unique");
      }

      setOutcomeErrors(errors);
    },
    [questionType, setValue]
  );

  const statusQuoStatus = getCharacterCountStatus(statusQuo || "", 50, 5000);
  const resolutionStatus = getCharacterCountStatus(
    resolutionConditions || "",
    20,
    2000
  );

  // Mutation for creating forecast
  const createForecastMutation = useMutation({
    mutationFn: async (data: ForecastInputSchema) => {
      const response = await fetch("/api/forecast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || "Failed to create forecast");
      }

      return response.json();
    },
    onSuccess: (data) => {
      // Clear the saved draft on successful submission
      clearDraft();
      toast({
        title: "Forecast Created",
        description: "Your forecast is being processed.",
      });
      router.push(`/forecast/${data.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ForecastInputSchema) => {
    createForecastMutation.mutate(data);
  };

  const estimatedTime = estimateTotalForecastTime(
    webResearchModel,
    reasoningModel
  );
  const tokenEstimate = estimateTokenUsage();
  const selectedWebModel = getModelById(webResearchModel);
  const selectedReasonModel = getModelById(reasoningModel);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Column - Input Fields */}
        <div className="space-y-6">
          {/* Status Quo */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium">
                  Current State of Affairs
                </CardTitle>
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                {...register("statusQuo")}
                placeholder="Describe the current situation relevant to your forecasting question. Include key facts, recent developments, and relevant context that will help inform the prediction.

Example: 'As of December 2024, tensions between X and Y have escalated following... Recent diplomatic efforts have... The current military positioning shows...'"
                className={cn(
                  "min-h-[160px] sm:min-h-[180px] lg:min-h-[200px] resize-none transition-colors duration-200 leading-relaxed",
                  errors.statusQuo && "border-destructive focus-visible:ring-destructive"
                )}
              />
              <div className="flex items-center justify-between text-xs">
                <span
                  className={cn(
                    "text-muted-foreground transition-colors duration-300",
                    statusQuoStatus.status === "error" && "text-destructive font-medium",
                    statusQuoStatus.status === "warning" && "text-amber-500"
                  )}
                >
                  {statusQuoStatus.message}
                </span>
                {errors.statusQuo && (
                  <span className="text-destructive font-medium animate-in fade-in duration-200">
                    {errors.statusQuo.message}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Resolution Conditions */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium">
                  Resolution Criteria
                </CardTitle>
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                {...register("resolutionConditions")}
                placeholder="Specify exactly how this forecast will resolve to YES or NO. Be precise about:
- What constitutes a YES resolution
- What constitutes a NO resolution
- The timeframe for resolution
- How edge cases will be handled

Example: 'This question resolves YES if, by December 31, 2025, [specific measurable outcome]. It resolves NO if [alternative outcome]. Resolution will be based on [authoritative source].'"
                className={cn(
                  "min-h-[130px] sm:min-h-[140px] lg:min-h-[150px] resize-none transition-colors duration-200 leading-relaxed",
                  errors.resolutionConditions && "border-destructive focus-visible:ring-destructive"
                )}
              />
              <div className="flex items-center justify-between text-xs">
                <span
                  className={cn(
                    "text-muted-foreground transition-colors duration-300",
                    resolutionStatus.status === "error" && "text-destructive font-medium",
                    resolutionStatus.status === "warning" && "text-amber-500"
                  )}
                >
                  {resolutionStatus.message}
                </span>
                {errors.resolutionConditions && (
                  <span className="text-destructive font-medium animate-in fade-in duration-200">
                    {errors.resolutionConditions.message}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Question Type Selector */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium">
                  Question Type
                </CardTitle>
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <RadioGroup
                value={questionType}
                onValueChange={(value) => handleQuestionTypeChange(value as QuestionType)}
                className="grid grid-cols-2 gap-4"
              >
                <Label
                  htmlFor="binary"
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border-2 p-4 cursor-pointer transition-all",
                    questionType === "binary"
                      ? "border-primary bg-primary/5"
                      : "border-muted hover:border-primary/50"
                  )}
                >
                  <RadioGroupItem value="binary" id="binary" className="sr-only" />
                  <ToggleLeft className="h-6 w-6 mb-2 text-muted-foreground" />
                  <span className="text-sm font-medium">Binary</span>
                  <span className="text-xs text-muted-foreground text-center mt-1">
                    Yes / No outcomes
                  </span>
                </Label>

                <Label
                  htmlFor="multi_outcome"
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border-2 p-4 cursor-pointer transition-all",
                    questionType === "multi_outcome"
                      ? "border-primary bg-primary/5"
                      : "border-muted hover:border-primary/50"
                  )}
                >
                  <RadioGroupItem value="multi_outcome" id="multi_outcome" className="sr-only" />
                  <List className="h-6 w-6 mb-2 text-muted-foreground" />
                  <span className="text-sm font-medium">Multi-Outcome</span>
                  <span className="text-xs text-muted-foreground text-center mt-1">
                    2-8 custom outcomes
                  </span>
                </Label>
              </RadioGroup>

              {/* Multi-Outcome Editor */}
              {questionType === "multi_outcome" && (
                <div className="mt-4 pt-4 border-t">
                  <OutcomeEditor
                    outcomes={multiOutcomes}
                    onChange={handleOutcomesChange}
                    maxOutcomes={8}
                    minOutcomes={2}
                    errors={outcomeErrors}
                  />
                </div>
              )}

              {/* Validation error for outcomes - only show if no inline errors already displayed */}
              {errors.outcomes && outcomeErrors.length === 0 && (
                <Alert variant="destructive" className="py-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    {errors.outcomes.message}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Model Selection & Submit */}
        <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          {/* Model Configuration */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base font-medium">
                  Model Configuration
                </CardTitle>
                <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                  Operator Controls
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <ModelSelector
                label="Web Research Model"
                description="Used for reference class retrieval and historical research"
                models={WEB_RESEARCH_MODELS}
                value={webResearchModel}
                onValueChange={(value) => setValue("webResearchModel", value)}
              />

              <Separator />

              <ModelSelector
                label="Reasoning Model"
                description="Used for analysis, debate, and calibration synthesis"
                models={REASONING_MODELS}
                value={reasoningModel}
                onValueChange={(value) => setValue("reasoningModel", value)}
              />

              <Separator />

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border bg-muted/20 p-3 text-sm">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Web Research Profile
                  </p>
                  <p className="mt-1 font-medium">{selectedWebModel?.provider || "Unknown"}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      Latency: {selectedWebModel?.estimatedLatency || "n/a"}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      Cost: {selectedWebModel?.costTier || "n/a"}
                    </Badge>
                  </div>
                </div>
                <div className="rounded-md border bg-muted/20 p-3 text-sm">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Reasoning Profile
                  </p>
                  <p className="mt-1 font-medium">{selectedReasonModel?.provider || "Unknown"}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      Latency: {selectedReasonModel?.estimatedLatency || "n/a"}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      Cost: {selectedReasonModel?.costTier || "n/a"}
                    </Badge>
                    {selectedReasonModel?.supportsReasoning && (
                      <Badge variant="info" className="text-[10px]">
                        Reasoning Native
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <Separator />

              {/* Black Swan Detection Toggle */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  <div>
                    <Label htmlFor="blackswan-toggle" className="text-sm font-medium cursor-pointer">
                      Black Swan Detection
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Identify tail risks and low-probability high-impact events
                    </p>
                  </div>
                </div>
                <Switch
                  id="blackswan-toggle"
                  checked={enableBlackSwan}
                  onCheckedChange={(checked) => setValue("enableBlackSwan", checked)}
                />
              </div>

              {!enableBlackSwan && (
                <Alert className="bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-800">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
                    Disabling Black Swan Detection will skip Layer 4 analysis. The forecast will proceed directly from Adversarial Debate to Calibration, which may reduce accuracy for questions with significant tail risks.
                  </AlertDescription>
                </Alert>
              )}

              {/* Advanced Settings Toggle */}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-between"
                onClick={() => setShowAdvanced(!showAdvanced)}
              >
                Execution Notes
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>

              {showAdvanced && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
                  <p className="text-foreground font-medium">Current execution assumptions</p>
                  <ul className="mt-2 list-disc list-inside space-y-1 text-xs leading-relaxed">
                    <li>Layer 1 to Layer 5 run sequentially with persisted artifacts per layer.</li>
                    <li>Retry controls are available in forecast detail for failed runs.</li>
                    <li>Model defaults are inherited from settings unless overridden above.</li>
                    <li>Question type controls binary vs multi-outcome pipeline semantics.</li>
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Estimates & Submit */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">
                Generate Forecast
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Estimates */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-2.5 rounded-md border bg-muted/30 p-3 transition-colors hover:bg-muted/50">
                  <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground/60">Est. Time</p>
                    <p className="text-sm font-semibold">{estimatedTime}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-md border bg-muted/30 p-3 transition-colors hover:bg-muted/50">
                  <Coins className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground/60">Est. Tokens</p>
                    <p className="text-sm font-semibold tabular-nums">
                      ~{Math.round(tokenEstimate.totalTokens / 1000)}k
                    </p>
                  </div>
                </div>
              </div>

              {/* Info Alert */}
              <Alert>
                <AlertDescription className="text-xs">
                  {enableBlackSwan ? (
                    <>This run will execute all 5 layers with explicit tail-risk transfer handling in Layer 4 before final calibration.</>
                  ) : (
                    <>This run will skip Black Swan Detection and move directly from debate to calibration (4 displayed layers).</>
                  )}
                </AlertDescription>
              </Alert>

              {/* Draft Saved Indicator */}
              {hasSavedDraft && lastSavedAt && (
                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Save className="h-3 w-3" />
                  <span>Draft saved {formatLastSaved(lastSavedAt)}</span>
                </div>
              )}

              {/* Submit Button */}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting || createForecastMutation.isPending}
              >
                {(isSubmitting || createForecastMutation.isPending) ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating Forecast...
                  </>
                ) : (
                  "Generate Forecast"
                )}
              </Button>

              {createForecastMutation.isError && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {createForecastMutation.error.message}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}

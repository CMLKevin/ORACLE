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
} from "lucide-react";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  useFormPersistence,
  useUnsavedChangesWarning,
  formatLastSaved,
} from "@/hooks/use-form-persistence";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { ModelSelector } from "@/components/settings/model-selector";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  forecastInputSchema,
  ForecastInputSchema,
  getCharacterCountStatus,
} from "@/lib/validations";
import {
  WEB_RESEARCH_MODELS,
  REASONING_MODELS,
  DEFAULT_WEB_RESEARCH_MODEL,
  DEFAULT_REASONING_MODEL,
  estimateTotalForecastTime,
  estimateTokenUsage,
} from "@/lib/models";
import { useSettingsStore } from "@/lib/store";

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
    },
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = form;

  // Form persistence - auto-save draft to localStorage
  const { hasSavedDraft, lastSavedAt, clearDraft } = useFormPersistence({
    key: "forecast-input",
    form,
    exclude: ["webResearchModel", "reasoningModel"], // Don't persist model settings
  });

  // Warn before leaving with unsaved changes
  useUnsavedChangesWarning(isDirty && !hasSavedDraft);

  const statusQuo = watch("statusQuo");
  const resolutionConditions = watch("resolutionConditions");
  const webResearchModel = watch("webResearchModel");
  const reasoningModel = watch("reasoningModel");
  const enableBlackSwan = watch("enableBlackSwan");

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
        </div>

        {/* Right Column - Model Selection & Submit */}
        <div className="space-y-6">
          {/* Model Configuration */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">
                Model Configuration
              </CardTitle>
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
                Advanced Settings
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>

              {showAdvanced && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
                  <p>
                    Additional settings coming in future versions:
                  </p>
                  <ul className="mt-2 list-disc list-inside space-y-1">
                    <li>Custom temperature settings</li>
                    <li>Number of estimation agents</li>
                    <li>Debate rounds configuration</li>
                    <li>Calibration parameters</li>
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
                    <>The forecast will run through 5 processing layers: Decomposition, Estimation Swarm, Adversarial Debate, Black Swan Detection, and Calibration Synthesis.</>
                  ) : (
                    <>The forecast will run through 4 processing layers: Decomposition, Estimation Swarm, Adversarial Debate, and Calibration Synthesis.</>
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

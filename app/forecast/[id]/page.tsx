"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Loader2,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Layers,
  FileText,
  TrendingUp,
  Zap,
  Play,
  Users,
  RotateCcw,
  ChevronDown,
  RefreshCw,
  SlidersHorizontal,
  Eye,
  EyeOff,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn, formatDate, formatProbability } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";
import { AnimatedPercentage } from "@/components/ui/animated-number";
import { StepsProgress } from "@/components/ui/progress-bar";
import { ForecastDetailSkeleton } from "@/components/ui/loading-skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Forecast, ForecastStatus } from "@/lib/types";
import { DecompositionView } from "@/components/forecast/decomposition-view";
import { ResearchProgress } from "@/components/forecast/research-progress";
import { TimeEstimate } from "@/components/forecast/time-estimate";
import { InterimResults } from "@/components/forecast/interim-results";
import { SwarmResultsView } from "@/components/forecast/swarm-results-view";
import { SwarmProgress } from "@/components/forecast/swarm-progress";
import { DebateResultsView } from "@/components/forecast/debate-results-view";
import { DebateProgress } from "@/components/forecast/debate-progress";
import { BlackSwanProgress } from "@/components/forecast/black-swan-progress";
import { BlackSwanResultsView } from "@/components/forecast/black-swan-results-view";
import { CalibrationProgress } from "@/components/forecast/calibration-progress";
import { CalibrationResultsView } from "@/components/forecast/calibration-results-view";
import { MultiOutcomeCalibrationView } from "@/components/forecast/multi-outcome-calibration-view";
import { MultiOutcomeDistributionView } from "@/components/forecast/multi-outcome-distribution-view";
import { PairwiseDebateView } from "@/components/forecast/pairwise-debate-view";
import { OutcomeTransferView } from "@/components/forecast/outcome-transfer-view";
import { Swords, Calculator, Target } from "lucide-react";
import type { OutcomeDefinition, MultiOutcomeLayer3Output, MultiOutcomeLayer4Output, MultiOutcomeLayer5Output } from "@/lib/oracle/types";

interface ForecastResponse {
  success: boolean;
  data?: Forecast;
  error?: { code: string; message: string };
}

interface RetryOption {
  layer: number;
  label: string;
  description: string;
}

interface RetryEligibilityResponse {
  success: boolean;
  data?: {
    id: string;
    status: ForecastStatus;
    currentLayer: number;
    errorMessage: string | null;
    canRetry: boolean;
    completedLayers: number[];
    retryOptions: RetryOption[];
  };
  error?: { code: string; message: string };
}

const LAYER_NAMES_FULL = [
  "Pending",
  "Decomposition",
  "Estimation Swarm",
  "Adversarial Debate",
  "Black Swan Detection",
  "Calibration",
];

const LAYER_NAMES_NO_BLACKSWAN = [
  "Pending",
  "Decomposition",
  "Estimation Swarm",
  "Adversarial Debate",
  "Calibration",
];

function getLayerNames(enableBlackSwan: boolean) {
  return enableBlackSwan ? LAYER_NAMES_FULL : LAYER_NAMES_NO_BLACKSWAN;
}

function getTotalLayers(enableBlackSwan: boolean) {
  return enableBlackSwan ? 5 : 4;
}

// ============================================================
// Type Guards and Safe Parsing Helpers
// ============================================================

/**
 * Type guard to check if an object is a valid OutcomeDefinition
 */
function isValidOutcome(obj: unknown): obj is OutcomeDefinition {
  if (!obj || typeof obj !== "object") return false;
  const outcome = obj as Record<string, unknown>;
  return (
    typeof outcome.id === "string" &&
    typeof outcome.label === "string" &&
    typeof outcome.order === "number"
  );
}

/**
 * Safely parse outcomes from various input formats
 */
function safeParseOutcomes(outcomes: unknown): OutcomeDefinition[] {
  try {
    // If already an array, validate it
    if (Array.isArray(outcomes)) {
      return outcomes.filter(isValidOutcome);
    }

    // If string, try to parse as JSON
    if (typeof outcomes === "string" && outcomes.trim()) {
      const parsed = JSON.parse(outcomes);
      if (Array.isArray(parsed)) {
        return parsed.filter(isValidOutcome);
      }
    }

    return [];
  } catch (error) {
    console.warn("Failed to parse outcomes:", error);
    return [];
  }
}

/**
 * Check if forecast is multi-outcome type
 */
function isMultiOutcomeForecast(forecast: Forecast): boolean {
  // Check the direct questionType field first (cast through unknown for safety)
  const forecastRecord = forecast as unknown as Record<string, unknown>;
  if (forecastRecord.questionType === "multi_outcome") {
    return true;
  }

  // Fallback: check finalDistribution
  if (
    forecast.finalDistribution &&
    typeof forecast.finalDistribution === "object"
  ) {
    const distRecord = forecast.finalDistribution as unknown as Record<string, unknown>;
    if (distRecord.questionType === "multi_outcome") {
      return true;
    }
  }

  return false;
}

function isMultiOutcomeCalibrationOutput(data: unknown): data is MultiOutcomeLayer5Output {
  if (!data || typeof data !== "object") return false;
  const record = data as Record<string, unknown>;
  return (
    "dirichletParams" in record &&
    "outcomeIntervals" in record &&
    "calibrationMetrics" in record &&
    "finalDistribution" in record
  );
}

function getDisplayLayer(currentLayer: number, enableBlackSwan: boolean) {
  // When black swan is disabled, Layer 5 (calibration) becomes display Layer 4
  if (!enableBlackSwan && currentLayer === 5) {
    return 4;
  }
  return currentLayer;
}

export default function ForecastPage() {
  const params = useParams();
  const id = params.id as string;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showRawJson, setShowRawJson] = useState(false);

  const {
    data: response,
    isLoading,
    error,
    refetch,
  } = useQuery<ForecastResponse>({
    queryKey: ["forecast", id],
    queryFn: async () => {
      const res = await fetch(`/api/forecast/${id}`);
      if (!res.ok) {
        throw new Error("Failed to fetch forecast");
      }
      return res.json();
    },
    refetchInterval: (query) => {
      // Poll every 3 seconds if forecast is running and auto-refresh is enabled.
      if (!autoRefresh) return false;
      const data = query.state.data;
      if (data?.data?.status === "RUNNING") {
        return 3000;
      }
      return false;
    },
  });

  // Mutation to start the forecast
  const startForecast = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/forecast/${id}/run`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || "Failed to start forecast");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Forecast Started",
        description: "The forecast pipeline has begun processing.",
      });
      queryClient.invalidateQueries({ queryKey: ["forecast", id] });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Start Forecast",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Query for retry eligibility (only when forecast is FAILED)
  const { data: retryData } = useQuery<RetryEligibilityResponse>({
    queryKey: ["forecast-retry", id],
    queryFn: async () => {
      const res = await fetch(`/api/forecast/${id}/retry`);
      if (!res.ok) {
        throw new Error("Failed to check retry eligibility");
      }
      return res.json();
    },
    enabled: response?.data?.status === "FAILED",
  });

  // Mutation to retry the forecast
  const retryForecast = useMutation({
    mutationFn: async (resetToLayer?: number) => {
      const res = await fetch(`/api/forecast/${id}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToLayer }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || "Failed to retry forecast");
      }
      return res.json();
    },
    onSuccess: (_, resetToLayer) => {
      toast({
        title: "Retry Started",
        description: resetToLayer !== undefined
          ? `Retrying forecast from layer ${resetToLayer}...`
          : "Retrying forecast from the beginning...",
      });
      queryClient.invalidateQueries({ queryKey: ["forecast", id] });
      queryClient.invalidateQueries({ queryKey: ["forecast-retry", id] });
    },
    onError: (error: Error) => {
      toast({
        title: "Retry Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const forecast = response?.data;
  const retryOptions = retryData?.data?.retryOptions || [];
  const canRetry = retryData?.data?.canRetry ?? false;
  const hasDecomposition = Boolean(
    forecast?.decomposition &&
      typeof forecast.decomposition === "object" &&
      "parsedQuestion" in forecast.decomposition
  );
  const hasSwarmEstimates = Boolean(
    forecast?.swarmEstimates &&
      typeof forecast.swarmEstimates === "object" &&
      "agents" in forecast.swarmEstimates
  );
  const hasDebateTranscript = Boolean(
    forecast?.debateTranscript &&
      typeof forecast.debateTranscript === "object" &&
      "round1" in forecast.debateTranscript
  );
  const hasBlackSwans = Boolean(
    forecast?.blackSwans &&
      typeof forecast.blackSwans === "object" &&
      "scenarios" in forecast.blackSwans
  );
  const hasCalibration = Boolean(
    forecast?.calibration &&
      typeof forecast.calibration === "object" &&
      "finalDistribution" in forecast.calibration
  );
  const isMultiOutcome = forecast ? isMultiOutcomeForecast(forecast) : false;

  const outcomes: OutcomeDefinition[] =
    forecast && isMultiOutcome
      ? safeParseOutcomes((forecast as unknown as Record<string, unknown>).outcomes)
      : [];

  const fallbackOutcomes: OutcomeDefinition[] =
    forecast &&
    isMultiOutcome &&
    outcomes.length === 0 &&
    forecast.finalDistribution &&
    typeof forecast.finalDistribution === "object" &&
    Array.isArray((forecast.finalDistribution as Record<string, unknown>).distribution)
      ? ((
          forecast.finalDistribution as { distribution: Array<{ outcomeId?: string }> }
        ).distribution
          .filter((d) => typeof d.outcomeId === "string")
          .map((d, index) => ({
            id: d.outcomeId as string,
            label: d.outcomeId as string,
            isOther: (d.outcomeId as string).toLowerCase() === "other",
            order: index,
          })))
      : [];

  const displayOutcomes = outcomes.length > 0 ? outcomes : fallbackOutcomes;

  const hasMultiOutcomeDebate =
    isMultiOutcome &&
    Boolean(
      forecast?.debateTranscript &&
        typeof forecast.debateTranscript === "object" &&
        "pairwiseComparisons" in forecast.debateTranscript
    );

  const hasMultiOutcomeBlackSwans =
    isMultiOutcome &&
    Boolean(
      forecast?.blackSwans &&
        typeof forecast.blackSwans === "object" &&
        "outcomeCorrelations" in forecast.blackSwans
    );

  const hasMultiOutcomeCalibration =
    isMultiOutcome && isMultiOutcomeCalibrationOutput(forecast?.calibration);

  const subQuestions =
    forecast && hasDecomposition
      ? (forecast.decomposition as { subQuestions: { id: string; question: string }[] }).subQuestions
      : [];

  const baseRate =
    forecast && hasDecomposition
      ? ((forecast.decomposition as { synthesizedBaseRate?: { estimate?: number } })?.synthesizedBaseRate?.estimate ?? 0)
      : 0;

  const defaultTab = hasCalibration
    ? "calibration"
    : isMultiOutcome
      ? hasMultiOutcomeBlackSwans
        ? "outcome-transfers"
        : hasMultiOutcomeDebate
          ? "pairwise-debate"
          : hasDecomposition
            ? "decomposition"
            : "input"
      : hasBlackSwans
        ? "blackswan"
        : hasDebateTranscript
          ? "debate"
          : hasSwarmEstimates
            ? "swarm"
            : hasDecomposition
            ? "decomposition"
            : "input";

  const availableTabs = useMemo(() => {
    const tabs = new Set<string>(["input"]);
    if (hasDecomposition) tabs.add("decomposition");
    if (hasSwarmEstimates) tabs.add("swarm");
    if (hasDebateTranscript && !isMultiOutcome) tabs.add("debate");
    if (hasMultiOutcomeDebate && isMultiOutcome) tabs.add("pairwise-debate");
    if (hasBlackSwans && !isMultiOutcome) tabs.add("blackswan");
    if (hasMultiOutcomeBlackSwans && isMultiOutcome) tabs.add("outcome-transfers");
    if (hasCalibration) tabs.add("calibration");
    return tabs;
  }, [
    hasCalibration,
    hasDecomposition,
    hasSwarmEstimates,
    hasDebateTranscript,
    hasMultiOutcomeDebate,
    hasBlackSwans,
    hasMultiOutcomeBlackSwans,
    isMultiOutcome,
  ]);

  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    if (!availableTabs.has(activeTab)) {
      setActiveTab(defaultTab);
      return;
    }

    // If pipeline completed while user stayed on Input, push to best available analysis tab.
    if (forecast?.status === "COMPLETED" && activeTab === "input" && defaultTab !== "input") {
      setActiveTab(defaultTab);
    }
  }, [activeTab, availableTabs, defaultTab, forecast?.status]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ForecastDetailSkeleton />
      </div>
    );
  }

  if (error || !forecast) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            {response?.error?.message || "Failed to load forecast"}
          </AlertDescription>
        </Alert>
        <div className="mt-4">
          <Link href="/">
            <Button variant="outline">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Link
              href="/"
              className="mb-2 inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Link>
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              Forecast #{id.slice(0, 8)}
            </h1>
            <p className="text-sm text-muted-foreground">
              Created {formatDate(forecast.createdAt)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                {isMultiOutcome ? "Multi-Outcome" : "Binary"}
              </Badge>
              <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                {getTotalLayers(forecast.enableBlackSwan)} Displayed Layers
              </Badge>
              {!forecast.enableBlackSwan && (
                <Badge variant="warning" className="text-[10px] uppercase tracking-wide">
                  Black Swan Disabled
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isLoading}
              className="gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
              Refresh
            </Button>
            <div className="flex items-center gap-2 rounded-md border bg-muted/20 px-2 py-1.5">
              <Switch
                id="auto-refresh"
                checked={autoRefresh}
                onCheckedChange={setAutoRefresh}
              />
              <Label htmlFor="auto-refresh" className="text-xs text-muted-foreground">
                Auto refresh
              </Label>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setShowRawJson((prev) => !prev)}
            >
              {showRawJson ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              Raw JSON
            </Button>
            {forecast.status === "PENDING" && (
              <Button
                onClick={() => startForecast.mutate()}
                disabled={startForecast.isPending}
              >
                {startForecast.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Play className="mr-2 h-4 w-4" />
                )}
                Start Forecast
              </Button>
            )}
            <StatusBadge status={forecast.status} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Pipeline Status"
            value={forecast.status}
            subValue={`Layer ${getDisplayLayer(forecast.currentLayer, forecast.enableBlackSwan)} / ${getTotalLayers(forecast.enableBlackSwan)}`}
            icon={SlidersHorizontal}
          />
          <MetricTile
            label="Research Model"
            value={formatModelName(forecast.webResearchModel)}
            subValue={forecast.webResearchModel}
            icon={FileText}
          />
          <MetricTile
            label="Reasoning Model"
            value={formatModelName(forecast.reasoningModel)}
            subValue={forecast.reasoningModel}
            icon={Users}
          />
          <MetricTile
            label="Token Usage"
            value={forecast.totalTokensUsed > 0 ? forecast.totalTokensUsed.toLocaleString() : "Pending"}
            subValue={forecast.totalTokensUsed > 0 ? "Total tokens consumed" : "No token usage yet"}
            icon={TrendingUp}
          />
        </div>
      </div>

      {/* Progress Tracker - Show for RUNNING status */}
      {forecast.status === "RUNNING" && (
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Processing Progress</CardTitle>
              <span className="text-sm text-muted-foreground">
                Layer {getDisplayLayer(forecast.currentLayer, forecast.enableBlackSwan)} of {getTotalLayers(forecast.enableBlackSwan)}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <StepsProgress
              steps={getLayerNames(forecast.enableBlackSwan).slice(1)}
              currentStep={getDisplayLayer(forecast.currentLayer, forecast.enableBlackSwan) - 1}
            />
            {forecast.startedAt && (
              <TimeEstimate
                startedAt={forecast.startedAt}
                currentLayer={forecast.currentLayer}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Layer 1 Research Progress - Show during Layer 1 */}
      {forecast.status === "RUNNING" && forecast.currentLayer === 1 && (
        <ResearchProgress className="mb-6" />
      )}

      {/* Layer 2 Swarm Progress - Show during Layer 2 */}
      {forecast.status === "RUNNING" && forecast.currentLayer === 2 && (
        <div className="mb-6">
          <SwarmProgress />
        </div>
      )}

      {/* Layer 3 Debate Progress - Show during Layer 3 */}
      {forecast.status === "RUNNING" && forecast.currentLayer === 3 && (
        <div className="mb-6">
          <DebateProgress currentRound={null} />
        </div>
      )}

      {/* Layer 4 Black Swan Progress - Show during Layer 4 (only if enabled) */}
      {forecast.status === "RUNNING" && forecast.currentLayer === 4 && forecast.enableBlackSwan && (
        <div className="mb-6">
          <BlackSwanProgress
            scenariosGenerated={0}
            searchesCompleted={0}
            totalSearches={0}
            researchRounds={0}
          />
        </div>
      )}

      {/* Layer 5 Calibration Progress - Show during Layer 5 */}
      {forecast.status === "RUNNING" && forecast.currentLayer === 5 && (
        <div className="mb-6">
          <CalibrationProgress
            stepsCompleted={[]}
          />
        </div>
      )}

      {/* Interim Results - Show during running if we have partial data */}
      {!isMultiOutcome && forecast.status === "RUNNING" && (hasDecomposition || hasSwarmEstimates || hasDebateTranscript || hasBlackSwans) && (
        <InterimResults
          className="mb-6"
          currentLayer={forecast.currentLayer}
          decomposition={hasDecomposition ? forecast.decomposition as any : undefined}
          swarmEstimates={hasSwarmEstimates ? forecast.swarmEstimates as any : undefined}
          debateTranscript={hasDebateTranscript ? forecast.debateTranscript as any : undefined}
          blackSwans={hasBlackSwans ? forecast.blackSwans as any : undefined}
        />
      )}

      {/* Error Alert with Comprehensive Retry Options */}
      {forecast.status === "FAILED" && (
        <Card className="mb-6 border-destructive/50 bg-destructive/5">
          <CardHeader className="pb-3">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-destructive/10 p-2">
                <AlertCircle className="h-5 w-5 text-destructive" />
              </div>
              <div className="flex-1">
                <CardTitle className="text-base text-destructive">
                  Forecast Failed
                </CardTitle>
                <CardDescription className="mt-1">
                  {forecast.errorMessage || "An unexpected error occurred during processing."}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Failed Layer Info */}
            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground mb-2">
                <Layers className="h-4 w-4" />
                <span>Failed at Layer {forecast.currentLayer}: {getLayerNames(forecast.enableBlackSwan)[forecast.currentLayer]}</span>
              </div>
              {/* Show completed layers */}
              {retryData?.data?.completedLayers && retryData.data.completedLayers.length > 0 && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <span>
                    Completed: {retryData.data.completedLayers.map(l => getLayerNames(forecast.enableBlackSwan)[l]).join(", ")}
                  </span>
                </div>
              )}
            </div>

            {/* Retry Buttons */}
            <div className="flex flex-wrap gap-3">
              {/* Primary Retry Button */}
              <Button
                onClick={() => retryForecast.mutate(0)}
                disabled={retryForecast.isPending}
                className="gap-2"
              >
                {retryForecast.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Retry from Beginning
              </Button>

              {/* Layer-specific retry options */}
              {retryOptions.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      disabled={retryForecast.isPending}
                      className="gap-2"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Retry from Layer
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-64">
                    {retryOptions.map((option) => (
                      <DropdownMenuItem
                        key={option.layer}
                        onClick={() => retryForecast.mutate(option.layer)}
                        className="flex flex-col items-start py-2"
                      >
                        <span className="font-medium">{option.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {option.description}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {/* Technical Details (collapsible) */}
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer hover:text-foreground transition-colors">
                Technical Details
              </summary>
              <pre className="mt-2 rounded-md bg-muted p-2 overflow-x-auto">
{`Forecast ID: ${id}
Failed at Layer: ${forecast.currentLayer}
Time: ${forecast.completedAt ? formatDate(forecast.completedAt) : "Unknown"}
Error: ${forecast.errorMessage || "Unknown error"}`}
              </pre>
            </details>
          </CardContent>
        </Card>
      )}

      {/* Main Content */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Column - Main Content */}
        <div className="md:col-span-2 space-y-6">
          {/* Results for Completed Forecasts */}
          {forecast.status === "COMPLETED" && forecast.finalDistribution && (
            <>
              {/* Multi-Outcome Distribution View */}
              {isMultiOutcome && displayOutcomes.length > 0 ? (
                <MultiOutcomeDistributionView
                  distribution={{
                    outcomes: ((forecast.finalDistribution as any).distribution || []).map((d: any) => ({
                      outcomeId: d.outcomeId,
                      probability: d.probability,
                      confidence: d.confidence || 0.8,
                    })),
                    entropyScore: (forecast.finalDistribution as any).entropyScore,
                  }}
                  outcomes={displayOutcomes}
                  confidenceIntervals={(forecast.finalDistribution as any).confidenceIntervals}
                  title="Final Probability Distribution"
                  subtitle={hasCalibration
                    ? "Fully calibrated with Dirichlet distribution synthesis"
                    : hasMultiOutcomeBlackSwans
                      ? "Adjusted for probability transfers and tail risks"
                      : hasMultiOutcomeDebate
                        ? "Refined through pairwise Bradley-Terry synthesis"
                        : "Based on multi-agent swarm estimation"}
                />
              ) : (
                /* Binary Forecast Result */
                <Card className="border-2 border-primary/20">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <TrendingUp className="h-4 w-4" />
                      Forecast Result
                    </CardTitle>
                    <CardDescription>
                      {hasCalibration
                        ? "Fully calibrated with distribution synthesis"
                        : hasBlackSwans
                          ? "Adjusted for black swan scenarios and tail risks"
                          : hasDebateTranscript
                            ? "Refined through adversarial debate"
                            : hasSwarmEstimates
                              ? "Aggregated from 5-agent estimation swarm"
                              : "Based on Layer 1 base rate synthesis"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-6">
                      <div className="text-6xl font-bold mb-2">
                        <AnimatedPercentage
                          value={(forecast.finalDistribution.finalDistribution?.pointEstimate || 0) * 100}
                          decimals={1}
                          isDecimal={false}
                        />
                      </div>
                      <p className="text-muted-foreground mb-4">
                        Point Estimate {hasCalibration ? "(Calibrated)" : hasDebateTranscript ? "(Debate Refined)" : hasSwarmEstimates ? "(Swarm Median)" : "(Base Rate)"}
                      </p>
                      {forecast.finalDistribution.finalDistribution?.ci90?.length === 2 && (
                        <div className="flex justify-center gap-8 text-sm">
                          <div>
                            <p className="text-muted-foreground">50% CI</p>
                            <p className="font-medium">
                              {formatProbability(forecast.finalDistribution.finalDistribution.ci50?.[0] ?? 0)} -{" "}
                              {formatProbability(forecast.finalDistribution.finalDistribution.ci50?.[1] ?? 0)}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">90% CI</p>
                            <p className="font-medium">
                              {formatProbability(forecast.finalDistribution.finalDistribution.ci90?.[0] ?? 0)} -{" "}
                              {formatProbability(forecast.finalDistribution.finalDistribution.ci90?.[1] ?? 0)}
                            </p>
                          </div>
                        </div>
                      )}
                      {/* Show swarm-specific stats if available */}
                      {hasSwarmEstimates && (forecast.finalDistribution.finalDistribution?.debateConvergenceScore ?? forecast.finalDistribution.finalDistribution?.convergenceScore) !== undefined && (
                        <div className="mt-4 pt-4 border-t flex justify-center gap-8 text-sm">
                          <div>
                            <p className="text-muted-foreground">Swarm Mean</p>
                            <p className="font-medium">
                              {formatProbability(forecast.finalDistribution.finalDistribution?.swarmMean || 0)}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Convergence</p>
                            <p className="font-medium">
                              {(((forecast.finalDistribution.finalDistribution?.debateConvergenceScore ?? forecast.finalDistribution.finalDistribution?.convergenceScore) || 0) * 100).toFixed(0)}%
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Agents</p>
                            <p className="font-medium">
                              {forecast.finalDistribution.finalDistribution?.successfulAgents || 0}/5
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                    <Alert className="mt-4">
                      <Zap className="h-4 w-4" />
                      <AlertDescription>
                        {hasCalibration
                          ? "This estimate is fully calibrated through all 5 layers: Decomposition, Estimation Swarm, Adversarial Debate, Black Swan Detection, and Calibration & Distribution Synthesis."
                          : hasBlackSwans
                            ? "This estimate is based on Layers 1-4: Decomposition, Estimation Swarm, Adversarial Debate, and Black Swan Detection. CI90 has been adjusted for tail risks."
                            : hasDebateTranscript
                              ? "This estimate is based on Layer 1 (Decomposition) + Layer 2 (Estimation Swarm) + Layer 3 (Adversarial Debate). Layers 4-5 will be available in future phases."
                              : hasSwarmEstimates
                                ? "This estimate is based on Layer 1 (Decomposition) + Layer 2 (Estimation Swarm). Layers 3-5 will be available in future phases."
                                : "This is the base rate from Layer 1 (Decomposition). Full calibration through Layers 2-5 will be available in future phases."}
                      </AlertDescription>
                    </Alert>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Tabs for different views */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 pb-2">
            <TabsList className="inline-flex w-max sm:w-auto">
              <TabsTrigger value="input">Input</TabsTrigger>
              {hasDecomposition && (
                <TabsTrigger value="decomposition">
                  Decomposition
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 1
                  </Badge>
                </TabsTrigger>
              )}
              {hasSwarmEstimates && (
                <TabsTrigger value="swarm">
                  <Users className="h-3 w-3 mr-1" />
                  Estimation Swarm
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 2
                  </Badge>
                </TabsTrigger>
              )}
              {hasDebateTranscript && !isMultiOutcome && (
                <TabsTrigger value="debate">
                  <Swords className="h-3 w-3 mr-1" />
                  Adversarial Debate
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 3
                  </Badge>
                </TabsTrigger>
              )}
              {hasMultiOutcomeDebate && isMultiOutcome && (
                <TabsTrigger value="pairwise-debate">
                  <Target className="h-3 w-3 mr-1" />
                  Pairwise Debate
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 3
                  </Badge>
                </TabsTrigger>
              )}
              {hasBlackSwans && !isMultiOutcome && (
                <TabsTrigger value="blackswan">
                  <Zap className="h-3 w-3 mr-1" />
                  Black Swan Detection
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 4
                  </Badge>
                </TabsTrigger>
              )}
              {hasMultiOutcomeBlackSwans && isMultiOutcome && (
                <TabsTrigger value="outcome-transfers">
                  <Zap className="h-3 w-3 mr-1" />
                  Probability Transfers
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 4
                  </Badge>
                </TabsTrigger>
              )}
              {hasCalibration && (
                <TabsTrigger value="calibration">
                  <Calculator className="h-3 w-3 mr-1" />
                  Calibration
                  <Badge variant="secondary" className="ml-2 text-xs">
                    Layer 5
                  </Badge>
                </TabsTrigger>
              )}
            </TabsList>
            </div>

            <TabsContent value="input" className="mt-4 animate-in fade-in-50 duration-300">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4" />
                    Forecast Input
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium mb-2">Question + Resolution Criteria</h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                      {forecast.resolutionConditions}
                    </p>
                  </div>
                  {hasDecomposition &&
                    (forecast.decomposition as any)?.parsedQuestion && (
                      <>
                        <Separator />
                        <div>
                          <h4 className="text-sm font-medium mb-2">Auto-Discovered Current Context</h4>
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                            {((forecast.decomposition as any).parsedQuestion?.currentState as string) ||
                              "Current-state context is inferred dynamically from decomposition and reference-class research."}
                          </p>
                        </div>
                      </>
                    )}
                </CardContent>
              </Card>
            </TabsContent>

            {hasDecomposition && (
              <TabsContent value="decomposition" className="mt-4">
                <DecompositionView data={forecast.decomposition as any} />
              </TabsContent>
            )}

            {hasSwarmEstimates && (
              <TabsContent value="swarm" className="mt-4">
                <SwarmResultsView
                  output={forecast.swarmEstimates as any}
                  baseRate={baseRate}
                  subQuestions={subQuestions}
                />
              </TabsContent>
            )}

            {hasDebateTranscript && hasSwarmEstimates && !isMultiOutcome && (
              <TabsContent value="debate" className="mt-4">
                <DebateResultsView
                  output={forecast.debateTranscript as any}
                  layer2Output={forecast.swarmEstimates as any}
                />
              </TabsContent>
            )}

            {hasMultiOutcomeDebate && isMultiOutcome && displayOutcomes.length > 0 && (
              <TabsContent value="pairwise-debate" className="mt-4">
                <PairwiseDebateView
                  debateOutput={forecast.debateTranscript as MultiOutcomeLayer3Output}
                  outcomes={displayOutcomes}
                />
              </TabsContent>
            )}

            {hasBlackSwans && hasDebateTranscript && !isMultiOutcome && (
              <TabsContent value="blackswan" className="mt-4">
                <BlackSwanResultsView
                  output={forecast.blackSwans as any}
                  layer3Estimate={
                    (forecast.debateTranscript as any)?.round3?.finalEstimates?.length > 0
                      ? (forecast.debateTranscript as any).round3.finalEstimates.reduce(
                          (sum: number, e: { finalEstimate: number }) => sum + e.finalEstimate,
                          0
                        ) / (forecast.debateTranscript as any).round3.finalEstimates.length
                      : 0.5
                  }
                />
              </TabsContent>
            )}

            {hasMultiOutcomeBlackSwans && isMultiOutcome && displayOutcomes.length > 0 && (
              <TabsContent value="outcome-transfers" className="mt-4">
                <OutcomeTransferView
                  blackSwanOutput={forecast.blackSwans as MultiOutcomeLayer4Output}
                  outcomes={displayOutcomes}
                />
              </TabsContent>
            )}

            {hasCalibration && (
              <TabsContent value="calibration" className="mt-4">
                {hasMultiOutcomeCalibration && displayOutcomes.length > 0 ? (
                  <MultiOutcomeCalibrationView
                    output={forecast.calibration as MultiOutcomeLayer5Output}
                    outcomes={displayOutcomes}
                  />
                ) : (
                  <CalibrationResultsView
                    output={forecast.calibration as any}
                    question={
                      hasDecomposition
                        ? (forecast.decomposition as any).parsedQuestion?.target || forecast.resolutionConditions
                        : forecast.resolutionConditions
                    }
                  />
                )}
              </TabsContent>
            )}
          </Tabs>

          {showRawJson && (
            <Card className="border-dashed">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Raw Forecast Payload</CardTitle>
                <CardDescription>
                  Debug snapshot for collaborator-level inspection.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <pre className="max-h-[400px] overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed">
                  {JSON.stringify(
                    {
                      id: forecast.id,
                      status: forecast.status,
                      currentLayer: forecast.currentLayer,
                      questionType: forecast.questionType,
                      decomposition: forecast.decomposition,
                      swarmEstimates: forecast.swarmEstimates,
                      debateTranscript: forecast.debateTranscript,
                      blackSwans: forecast.blackSwans,
                      calibration: forecast.calibration,
                      finalDistribution: forecast.finalDistribution,
                    },
                    null,
                    2
                  )}
                </pre>
              </CardContent>
            </Card>
          )}

          {/* Pending/Running Placeholder */}
          {forecast.status === "PENDING" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Layers className="h-4 w-4" />
                  Results
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="h-8 w-8 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground mb-4">
                    Click "Start Forecast" to begin processing
                  </p>
                  <Button
                    onClick={() => startForecast.mutate()}
                    disabled={startForecast.isPending}
                  >
                    {startForecast.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="mr-2 h-4 w-4" />
                    )}
                    Start Forecast
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {forecast.status === "RUNNING" && !hasDecomposition && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Layers className="h-4 w-4" />
                  Results
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">
                    Forecast is being processed...
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Current layer: {getLayerNames(forecast.enableBlackSwan)[getDisplayLayer(forecast.currentLayer, forecast.enableBlackSwan)]}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column - Metadata */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Web Research Model</span>
                <span className="font-medium truncate max-w-[180px]">
                  {formatModelName(forecast.webResearchModel)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Reasoning Model</span>
                <span className="font-medium truncate max-w-[180px]">
                  {formatModelName(forecast.reasoningModel)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Black Swan Detection</span>
                <Badge variant={forecast.enableBlackSwan ? "default" : "secondary"} className="text-xs">
                  {forecast.enableBlackSwan ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Question Type</span>
                <span className="font-medium">
                  {isMultiOutcome ? "Multi-outcome" : "Binary"}
                </span>
              </div>
              {isMultiOutcome && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Configured Outcomes</span>
                  <span>{displayOutcomes.length || (forecast.outcomeCount ?? 0)}</span>
                </div>
              )}
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <StatusBadge status={forecast.status} size="sm" />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Current Layer</span>
                <span>{getDisplayLayer(forecast.currentLayer, forecast.enableBlackSwan)} / {getTotalLayers(forecast.enableBlackSwan)}</span>
              </div>
              {forecast.totalTokensUsed > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tokens Used</span>
                  <span>{forecast.totalTokensUsed.toLocaleString()}</span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created</span>
                <span>{formatDate(forecast.createdAt)}</span>
              </div>
              {forecast.startedAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Started</span>
                  <span>{formatDate(forecast.startedAt)}</span>
                </div>
              )}
              {forecast.completedAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Completed</span>
                  <span>{formatDate(forecast.completedAt)}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Coming Soon Card - All 5 layers now implemented */}
          <Card className="bg-muted/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">
                Coming Soon
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-xs text-muted-foreground space-y-1">
                <li>- Export & share options</li>
                <li>- Forecast comparison tools</li>
                <li>- Historical accuracy tracking</li>
                <li>- Custom model configurations</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function formatModelName(modelId: string): string {
  if (!modelId) return "Unknown";
  const segments = modelId.split("/");
  return segments.length > 1 ? segments[1] : modelId;
}

function MetricTile({
  label,
  value,
  subValue,
  icon: Icon,
}: {
  label: string;
  value: string;
  subValue: string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-1 text-sm font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground line-clamp-1">{subValue}</p>
    </div>
  );
}

function StatusBadge({
  status,
  size = "default",
}: {
  status: ForecastStatus;
  size?: "default" | "sm";
}) {
  const config: Record<
    ForecastStatus,
    { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: typeof CheckCircle2 }
  > = {
    PENDING: { label: "Pending", variant: "secondary", icon: Clock },
    RUNNING: { label: "Running", variant: "default", icon: Loader2 },
    COMPLETED: { label: "Completed", variant: "outline", icon: CheckCircle2 },
    FAILED: { label: "Failed", variant: "destructive", icon: AlertCircle },
  };

  const { label, variant, icon: Icon } = config[status];

  return (
    <Badge
      variant={variant}
      className={cn(
        "gap-1",
        size === "sm" && "text-xs px-2 py-0",
        status === "COMPLETED" && "border-green-500 text-green-600"
      )}
    >
      <Icon
        className={cn(
          "h-3 w-3",
          status === "RUNNING" && "animate-spin"
        )}
      />
      {label}
    </Badge>
  );
}

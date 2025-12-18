"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn, formatProbability } from "@/lib/utils";
import { AnimatedPercentage } from "@/components/ui/animated-number";

interface InterimResultsProps {
  currentLayer: number;
  decomposition?: {
    synthesizedBaseRate?: {
      estimate: number;
      confidence: number;
    };
    parsedQuestion?: {
      target: string;
    };
    subQuestions?: { id: string; question: string }[];
  };
  swarmEstimates?: {
    aggregation?: {
      mean: number;
      median: number;
      std: number;
      convergenceScore: number;
    };
    successfulAgents?: number;
  };
  debateTranscript?: {
    round3?: {
      synthesis?: {
        finalEstimate: number;
        confidence: number;
        convergenceAchieved: boolean;
      };
    };
  };
  blackSwans?: {
    scenarios?: Array<{
      description: string;
      estimatedProbability: number;
    }>;
    estimateAdjustment?: number;
  };
  className?: string;
}

interface LayerResult {
  layer: number;
  label: string;
  estimate: number | null;
  details?: string;
  status: "completed" | "running" | "pending";
}

export function InterimResults({
  currentLayer,
  decomposition,
  swarmEstimates,
  debateTranscript,
  blackSwans,
  className,
}: InterimResultsProps) {
  // Build layer results
  const results: LayerResult[] = [
    {
      layer: 1,
      label: "Base Rate (Decomposition)",
      estimate: decomposition?.synthesizedBaseRate?.estimate ?? null,
      details: decomposition?.synthesizedBaseRate
        ? `Confidence: ${formatProbability(decomposition.synthesizedBaseRate.confidence)}`
        : undefined,
      status:
        currentLayer > 1
          ? "completed"
          : currentLayer === 1
            ? "running"
            : "pending",
    },
    {
      layer: 2,
      label: "Swarm Estimate",
      estimate: swarmEstimates?.aggregation?.median ?? null,
      details: swarmEstimates?.aggregation
        ? `Mean: ${formatProbability(swarmEstimates.aggregation.mean)} | Convergence: ${(swarmEstimates.aggregation.convergenceScore * 100).toFixed(0)}%`
        : undefined,
      status:
        currentLayer > 2
          ? "completed"
          : currentLayer === 2
            ? "running"
            : "pending",
    },
    {
      layer: 3,
      label: "Post-Debate Estimate",
      estimate: debateTranscript?.round3?.synthesis?.finalEstimate ?? null,
      details: debateTranscript?.round3?.synthesis
        ? `Convergence: ${debateTranscript.round3.synthesis.convergenceAchieved ? "Yes" : "No"}`
        : undefined,
      status:
        currentLayer > 3
          ? "completed"
          : currentLayer === 3
            ? "running"
            : "pending",
    },
    {
      layer: 4,
      label: "Black Swan Adjusted",
      estimate:
        blackSwans?.estimateAdjustment !== undefined
          ? (debateTranscript?.round3?.synthesis?.finalEstimate ?? 0.5) +
            blackSwans.estimateAdjustment
          : null,
      details:
        blackSwans?.scenarios && blackSwans.scenarios.length > 0
          ? `${blackSwans.scenarios.length} tail risk${blackSwans.scenarios.length > 1 ? "s" : ""} identified`
          : undefined,
      status:
        currentLayer > 4
          ? "completed"
          : currentLayer === 4
            ? "running"
            : "pending",
    },
  ];

  // Only show results up to and including current layer
  const visibleResults = results.filter((r) => r.layer <= currentLayer + 1);

  // Don't show if still on layer 1 with no data yet
  if (currentLayer === 1 && !decomposition?.synthesizedBaseRate) {
    return null;
  }

  return (
    <Card className={cn("", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          Interim Results
          <Badge variant="secondary" className="text-xs font-normal">
            Partial
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {visibleResults.map((result) => (
            <InterimResultRow key={result.layer} result={result} />
          ))}
        </div>

        {/* Note about final estimate */}
        <p className="text-xs text-muted-foreground mt-4 text-center">
          Final calibrated estimate available after Layer 5 completes
        </p>
      </CardContent>
    </Card>
  );
}

function InterimResultRow({ result }: { result: LayerResult }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between py-2 px-3 rounded-lg transition-colors",
        result.status === "completed" && "bg-green-50 dark:bg-green-900/10",
        result.status === "running" && "bg-blue-50 dark:bg-blue-900/10",
        result.status === "pending" && "bg-muted/50 opacity-50"
      )}
    >
      <div className="flex items-center gap-2">
        {result.status === "completed" && (
          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
        )}
        {result.status === "running" && (
          <Loader2 className="h-4 w-4 text-blue-600 dark:text-blue-400 animate-spin" />
        )}
        {result.status === "pending" && (
          <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30" />
        )}
        <div>
          <p className="text-sm font-medium">{result.label}</p>
          {result.details && result.status === "completed" && (
            <p className="text-xs text-muted-foreground">{result.details}</p>
          )}
        </div>
      </div>

      <div className="text-right">
        {result.estimate !== null ? (
          <span className="text-lg font-bold tabular-nums">
            <AnimatedPercentage
              value={result.estimate * 100}
              decimals={0}
              isDecimal={false}
            />
          </span>
        ) : result.status === "running" ? (
          <span className="text-sm text-muted-foreground">Processing...</span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </div>
    </div>
  );
}

export default InterimResults;

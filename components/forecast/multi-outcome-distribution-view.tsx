"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type {
  ProbabilityDistribution,
  OutcomeDefinition,
  OutcomeInterval,
} from "@/lib/oracle/types";

interface MultiOutcomeDistributionViewProps {
  distribution: ProbabilityDistribution;
  outcomes: OutcomeDefinition[];
  confidenceIntervals?: OutcomeInterval[];
  showCI?: boolean;
  title?: string;
  subtitle?: string;
}

// Color palette for outcomes (up to 8)
const OUTCOME_COLORS = [
  { bg: "bg-blue-500", text: "text-blue-700", light: "bg-blue-100" },
  { bg: "bg-emerald-500", text: "text-emerald-700", light: "bg-emerald-100" },
  { bg: "bg-amber-500", text: "text-amber-700", light: "bg-amber-100" },
  { bg: "bg-sky-500", text: "text-sky-700", light: "bg-sky-100" },
  { bg: "bg-rose-500", text: "text-rose-700", light: "bg-rose-100" },
  { bg: "bg-cyan-500", text: "text-cyan-700", light: "bg-cyan-100" },
  { bg: "bg-orange-500", text: "text-orange-700", light: "bg-orange-100" },
  { bg: "bg-slate-500", text: "text-slate-700", light: "bg-slate-100" }, // "Other" always last
];

/**
 * MultiOutcomeDistributionView - Displays probability distribution across multiple outcomes
 *
 * Features:
 * - Horizontal bar chart with color-coded outcomes
 * - Optional confidence interval overlays
 * - Sorted by probability (highest first, "Other" always last)
 * - Entropy score indicator
 * - Responsive design
 */
export function MultiOutcomeDistributionView({
  distribution,
  outcomes,
  confidenceIntervals,
  showCI = true,
  title = "Probability Distribution",
  subtitle,
}: MultiOutcomeDistributionViewProps) {
  // Merge outcome definitions with probabilities and sort
  const sortedOutcomes = useMemo(() => {
    const merged = distribution.outcomes.map((prob, index) => {
      const outcomeDef = outcomes.find((o) => o.id === prob.outcomeId) || {
        id: prob.outcomeId,
        label: prob.outcomeId,
        isOther: false,
        order: index,
      };
      const ci = confidenceIntervals?.find((c) => c.outcomeId === prob.outcomeId);
      return {
        ...prob,
        ...outcomeDef,
        ci,
      };
    });

    // Sort by probability descending, but keep "Other" at the end
    const sorted = merged.sort((a, b) => {
      if (a.isOther) return 1;
      if (b.isOther) return -1;
      return b.probability - a.probability;
    });

    // Assign colorIndex AFTER sorting so colors match display order
    // "Other" always gets the last color (slate)
    return sorted.map((outcome, sortedIndex) => ({
      ...outcome,
      colorIndex: outcome.isOther ? OUTCOME_COLORS.length - 1 : sortedIndex,
    }));
  }, [distribution.outcomes, outcomes, confidenceIntervals]);

  // Calculate entropy score interpretation
  const entropyInterpretation = useMemo(() => {
    if (distribution.entropyScore === undefined || outcomes.length < 2) return null;
    const maxEntropy = Math.log2(outcomes.length);
    const normalizedEntropy = distribution.entropyScore / maxEntropy;

    if (normalizedEntropy < 0.3) return { label: "High Confidence", color: "text-emerald-600" };
    if (normalizedEntropy < 0.6) return { label: "Moderate Uncertainty", color: "text-amber-600" };
    return { label: "High Uncertainty", color: "text-rose-600" };
  }, [distribution.entropyScore, outcomes.length]);

  const totalProbability = useMemo(
    () => sortedOutcomes.reduce((sum, o) => sum + o.probability, 0),
    [sortedOutcomes]
  );
  const totalDeviation = Math.abs(totalProbability - 1);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-medium">{title}</CardTitle>
            {subtitle && (
              <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
            )}
          </div>
          {entropyInterpretation && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className={cn("text-xs", entropyInterpretation.color)}>
                    {entropyInterpretation.label}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Entropy: {distribution.entropyScore?.toFixed(3)} bits</p>
                  <p className="text-xs text-muted-foreground">
                    Higher entropy = more uncertainty
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {sortedOutcomes.map((outcome, index) => {
          const color = OUTCOME_COLORS[outcome.colorIndex % OUTCOME_COLORS.length];
          const percentage = (outcome.probability * 100).toFixed(1);

          return (
            <div key={outcome.id} className="space-y-1.5">
              {/* Label and Percentage */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={cn("w-3 h-3 rounded-full", color.bg)} />
                  <span className="w-5 text-xs font-medium tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="text-sm font-medium">
                    {outcome.label}
                    {outcome.isOther && (
                      <span className="text-xs text-muted-foreground ml-1">(catch-all)</span>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">{percentage}%</span>
                  {showCI && outcome.ci && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="secondary" className="text-xs">
                            ±{((outcome.ci.ci90.upper - outcome.ci.ci90.lower) * 50).toFixed(1)}%
                          </Badge>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-mono text-xs">
                            90% CI: [{(outcome.ci.ci90.lower * 100).toFixed(1)}%, {(outcome.ci.ci90.upper * 100).toFixed(1)}%]
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
              </div>

              {/* Progress Bar with CI overlay */}
              <div className="relative">
                <Progress
                  value={outcome.probability * 100}
                  className="h-2"
                  indicatorClassName={color.bg}
                />

                {/* CI Overlay */}
                {showCI && outcome.ci && (
                  <div
                    className="absolute top-0 h-2 border-l-2 border-r-2 border-slate-400/50"
                    style={{
                      left: `${outcome.ci.ci90.lower * 100}%`,
                      width: `${(outcome.ci.ci90.upper - outcome.ci.ci90.lower) * 100}%`,
                    }}
                  />
                )}
              </div>

              {/* Outcome description if available */}
              {outcome.reasoning && (
                <p className="text-xs text-muted-foreground pl-5 line-clamp-2">
                  {outcome.reasoning}
                </p>
              )}
            </div>
          );
        })}

        {/* Sum check */}
        <div className="pt-2 border-t">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total</span>
            <span
              className={cn(
                "font-mono",
                totalDeviation > 0.005 && "font-semibold text-amber-600"
              )}
            >
              {(totalProbability * 100).toFixed(1)}%
            </span>
          </div>
          {totalDeviation > 0.005 && (
            <p className="mt-1 text-[11px] text-amber-600">
              Distribution normalization drift detected; values may have rounding or synthesis variance.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Compact inline distribution display (for use in progress views)
 */
export function CompactDistributionBar({
  distribution,
  outcomes,
}: {
  distribution: ProbabilityDistribution;
  outcomes: OutcomeDefinition[];
}) {
  const sortedOutcomes = useMemo(() => {
    const merged = distribution.outcomes.map((prob) => {
      const def = outcomes.find((o) => o.id === prob.outcomeId);
      return {
        ...prob,
        label: def?.label || prob.outcomeId,
        isOther: def?.isOther ?? false,
      };
    });

    // Sort by probability descending, "Other" last
    const sorted = merged.sort((a, b) => {
      if (a.isOther) return 1;
      if (b.isOther) return -1;
      return b.probability - a.probability;
    });

    // Assign colorIndex after sorting
    return sorted.map((outcome, sortedIndex) => ({
      ...outcome,
      colorIndex: outcome.isOther ? OUTCOME_COLORS.length - 1 : sortedIndex,
    }));
  }, [distribution.outcomes, outcomes]);

  return (
    <div className="flex h-6 rounded-md overflow-hidden">
      {sortedOutcomes.map((outcome) => {
        const color = OUTCOME_COLORS[outcome.colorIndex % OUTCOME_COLORS.length];
        const widthPercent = outcome.probability * 100;

        return (
          <TooltipProvider key={outcome.outcomeId}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className={cn("h-full transition-all", color.bg)}
                  style={{ width: `${widthPercent}%` }}
                />
              </TooltipTrigger>
              <TooltipContent>
                <p>
                  {outcome.label}: {(outcome.probability * 100).toFixed(1)}%
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      })}
    </div>
  );
}

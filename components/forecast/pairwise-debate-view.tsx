"use client";

import { useState, useMemo } from "react";
import { ChevronDown, ChevronRight, Scale, Users, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type {
  MultiOutcomeLayer3Output,
  PairwiseComparison,
  OutcomeDefinition,
} from "@/lib/oracle/types";

interface PairwiseDebateViewProps {
  debateOutput: MultiOutcomeLayer3Output;
  outcomes: OutcomeDefinition[];
}

/**
 * PairwiseDebateView - Displays pairwise debate results with odds matrix
 *
 * Features:
 * - Interactive odds matrix heatmap
 * - Collapsible debate transcripts
 * - Convergence indicators
 * - Consistency score display
 */
export function PairwiseDebateView({ debateOutput, outcomes }: PairwiseDebateViewProps) {
  const [expandedDebate, setExpandedDebate] = useState<string | null>(null);

  // Build odds matrix for display
  const oddsMatrix = useMemo(() => {
    const matrix: Record<string, Record<string, number>> = {};

    // Initialize matrix
    outcomes.forEach((o) => {
      matrix[o.id] = {};
      outcomes.forEach((other) => {
        matrix[o.id][other.id] = o.id === other.id ? 1 : 0;
      });
    });

    // Fill in from pairwise comparisons
    debateOutput.pairwiseComparisons.forEach((comparison) => {
      matrix[comparison.outcomeA][comparison.outcomeB] = comparison.finalRelativeOdds;
      matrix[comparison.outcomeB][comparison.outcomeA] = 1 / comparison.finalRelativeOdds;
    });

    return matrix;
  }, [debateOutput.pairwiseComparisons, outcomes]);

  // Get label for outcome ID
  const getLabel = (id: string) => outcomes.find((o) => o.id === id)?.label || id;

  // Format odds ratio for display
  const formatOdds = (odds: number): string => {
    if (odds === 1) return "1:1";
    if (odds >= 1) return `${odds.toFixed(1)}:1`;
    return `1:${(1 / odds).toFixed(1)}`;
  };

  // Get color based on odds ratio
  const getOddsColor = (odds: number): string => {
    if (odds === 1) return "bg-gray-100 text-gray-600";
    if (odds >= 3) return "bg-emerald-100 text-emerald-700";
    if (odds >= 1.5) return "bg-emerald-50 text-emerald-600";
    if (odds <= 0.33) return "bg-rose-100 text-rose-700";
    if (odds <= 0.67) return "bg-rose-50 text-rose-600";
    return "bg-gray-50 text-gray-600";
  };

  const synthesizedLeaders = useMemo(() => {
    return [...debateOutput.synthesizedDistribution.outcomes]
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 3)
      .map((outcome) => ({
        ...outcome,
        label:
          outcomes.find((candidate) => candidate.id === outcome.outcomeId)?.label ||
          outcome.outcomeId,
      }));
  }, [debateOutput.synthesizedDistribution.outcomes, outcomes]);

  return (
    <div className="space-y-6">
      {/* Summary Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Scale className="h-4 w-4" />
              Pairwise Debate Results
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {debateOutput.pairwiseComparisons.length} comparisons
              </Badge>
              <Badge variant="secondary" className="text-xs uppercase tracking-wide">
                {debateOutput.synthesisMethod}
              </Badge>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge
                      variant={debateOutput.consistencyScore >= 0.8 ? "default" : "secondary"}
                      className="text-xs"
                    >
                      Consistency: {(debateOutput.consistencyScore * 100).toFixed(0)}%
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Measures transitivity of pairwise odds</p>
                    <p className="text-xs text-muted-foreground">
                      Higher = more coherent comparisons
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {/* Odds Matrix */}
          <div className="overflow-x-auto">
            <div className="inline-block min-w-full">
              <div className="text-xs text-muted-foreground mb-2">
                Odds Matrix (row:column odds ratio)
              </div>
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left text-xs font-medium p-2 border bg-muted/50"></th>
                    {outcomes.map((o) => (
                      <th
                        key={o.id}
                        className="text-center text-xs font-medium p-2 border bg-muted/50 max-w-[80px] truncate"
                        title={o.label}
                      >
                        {o.label.length > 10 ? `${o.label.slice(0, 10)}...` : o.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {outcomes.map((rowOutcome) => (
                    <tr key={rowOutcome.id}>
                      <td className="text-left text-xs font-medium p-2 border bg-muted/50 max-w-[80px] truncate">
                        {rowOutcome.label.length > 10
                          ? `${rowOutcome.label.slice(0, 10)}...`
                          : rowOutcome.label}
                      </td>
                      {outcomes.map((colOutcome) => {
                        const odds = oddsMatrix[rowOutcome.id]?.[colOutcome.id] || 1;
                        const isDiagonal = rowOutcome.id === colOutcome.id;

                        return (
                          <td
                            key={colOutcome.id}
                            className={cn(
                              "text-center text-xs font-mono p-2 border transition-colors",
                              isDiagonal ? "bg-gray-200" : getOddsColor(odds)
                            )}
                          >
                            {isDiagonal ? "-" : formatOdds(odds)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {synthesizedLeaders.length > 0 && (
            <div className="mt-4 rounded-md border bg-muted/20 p-3">
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                Synthesized Leaders
              </p>
              <div className="flex flex-wrap gap-2">
                {synthesizedLeaders.map((leader) => (
                  <Badge key={leader.outcomeId} variant="outline">
                    {leader.label}: {(leader.probability * 100).toFixed(1)}%
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
            <span>Row favored:</span>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-emerald-100" />
              <span>Strongly</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-emerald-50" />
              <span>Moderately</span>
            </div>
            <span className="mx-2">|</span>
            <span>Column favored:</span>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-rose-50" />
              <span>Moderately</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-rose-100" />
              <span>Strongly</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Individual Debates */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Users className="h-4 w-4" />
            Debate Transcripts
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {debateOutput.pairwiseComparisons.map((comparison) => (
            <DebateTranscript
              key={comparison.id}
              comparison={comparison}
              labelA={getLabel(comparison.outcomeA)}
              labelB={getLabel(comparison.outcomeB)}
              isExpanded={expandedDebate === comparison.id}
              onToggle={() =>
                setExpandedDebate(expandedDebate === comparison.id ? null : comparison.id)
              }
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Individual debate transcript component
 */
function DebateTranscript({
  comparison,
  labelA,
  labelB,
  isExpanded,
  onToggle,
}: {
  comparison: PairwiseComparison;
  labelA: string;
  labelB: string;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const winner =
    comparison.finalRelativeOdds > 1
      ? labelA
      : comparison.finalRelativeOdds < 1
        ? labelB
        : "Tie";

  return (
    <Collapsible open={isExpanded} onOpenChange={onToggle}>
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          className="w-full justify-between p-3 h-auto hover:bg-muted/50"
        >
          <div className="flex items-center gap-3">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            <span className="font-medium">
              {labelA} vs {labelB}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={comparison.convergenceAchieved ? "default" : "secondary"}>
              {comparison.convergenceAchieved ? (
                <CheckCircle2 className="h-3 w-3 mr-1" />
              ) : (
                <XCircle className="h-3 w-3 mr-1" />
              )}
              {comparison.convergenceAchieved ? "Converged" : "No convergence"}
            </Badge>
            <Badge variant="outline" className="font-mono">
              {comparison.finalRelativeOdds.toFixed(2)}:1
            </Badge>
          </div>
        </Button>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="px-4 pb-4 space-y-4">
          {/* Iterate through debate rounds */}
          {comparison.rounds.map((round, roundIndex) => (
            <div key={round.roundNumber} className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">
                Round {round.roundNumber}
                {roundIndex > 0 && " (Rebuttal)"}
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                <AdvocateCard
                  label={labelA}
                  argument={round.advocateA?.argument || "No argument provided"}
                  isWinner={comparison.finalRelativeOdds > 1}
                />
                <AdvocateCard
                  label={labelB}
                  argument={round.advocateB?.argument || "No argument provided"}
                  isWinner={comparison.finalRelativeOdds < 1}
                />
              </div>

              {/* Judge Assessment for this round */}
              {round.judgeAssessment && (
                <div className="rounded-md border p-3 bg-muted/30 mt-2">
                  <p className="text-sm">{round.judgeAssessment.reasoning || "No assessment"}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="outline">
                      Odds: {round.judgeAssessment.relativeOdds?.toFixed(2) || "1.00"}:1
                    </Badge>
                    <Badge variant="outline">
                      Confidence: {((round.judgeAssessment.confidence || 0.5) * 100).toFixed(0)}%
                    </Badge>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Final summary */}
          <div className="pt-2 border-t">
            <div className="text-xs font-medium text-muted-foreground mb-2">Final Result</div>
            <div className="flex items-center gap-2">
              <Badge variant="default">
                {comparison.finalRelativeOdds.toFixed(2)}:1 in favor of {winner}
              </Badge>
              {comparison.convergenceAchieved && (
                <span className="text-xs text-muted-foreground">
                  (Advocates converged)
                </span>
              )}
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Advocate argument card
 */
function AdvocateCard({
  label,
  argument,
  isWinner,
}: {
  label: string;
  argument: string;
  isWinner: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-md border p-3",
        isWinner ? "border-emerald-200 bg-emerald-50/50" : "bg-muted/30"
      )}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">{label}</span>
        {isWinner && (
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        )}
      </div>
      <p className="text-xs text-muted-foreground line-clamp-4">{argument}</p>
    </div>
  );
}

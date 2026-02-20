"use client";

import { useMemo } from "react";
import { ArrowRight, AlertTriangle, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type {
  MultiOutcomeLayer4Output,
  OutcomeDefinition,
  ProbabilityTransfer,
  OutcomeCorrelation,
} from "@/lib/oracle/types";

interface OutcomeTransferViewProps {
  blackSwanOutput: MultiOutcomeLayer4Output;
  outcomes: OutcomeDefinition[];
}

/**
 * OutcomeTransferView - Displays black swan probability transfers and correlations
 *
 * Features:
 * - Probability transfer flows between outcomes
 * - Outcome correlation matrix
 * - Scenario-based transfer visualization
 * - Impact assessment
 */
export function OutcomeTransferView({ blackSwanOutput, outcomes }: OutcomeTransferViewProps) {
  // Get label for outcome ID
  const getLabel = (id: string) => outcomes.find((o) => o.id === id)?.label || id;

  // Aggregate all transfers across scenarios
  const allTransfers = useMemo(() => {
    const transfers: ProbabilityTransfer[] = [];
    blackSwanOutput.scenarios.forEach((scenario) => {
      if (scenario.probabilityTransfers) {
        transfers.push(...scenario.probabilityTransfers);
      }
    });
    return transfers;
  }, [blackSwanOutput.scenarios]);

  // Sort correlations by absolute strength
  const sortedCorrelations = useMemo(() => {
    return [...blackSwanOutput.outcomeCorrelations].sort(
      (a, b) => Math.abs(b.correlation) - Math.abs(a.correlation)
    );
  }, [blackSwanOutput.outcomeCorrelations]);

  const netTransferByOutcome = useMemo(() => {
    const accumulator = new Map<string, number>();

    allTransfers.forEach((transfer) => {
      accumulator.set(
        transfer.fromOutcome,
        (accumulator.get(transfer.fromOutcome) || 0) - transfer.transferAmount
      );
      accumulator.set(
        transfer.toOutcome,
        (accumulator.get(transfer.toOutcome) || 0) + transfer.transferAmount
      );
    });

    return Array.from(accumulator.entries())
      .map(([outcomeId, netTransfer]) => ({
        outcomeId,
        label: outcomes.find((o) => o.id === outcomeId)?.label || outcomeId,
        netTransfer,
      }))
      .sort((a, b) => b.netTransfer - a.netTransfer);
  }, [allTransfers, outcomes]);

  return (
    <div className="space-y-6">
      {/* Probability Transfers */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Black Swan Probability Transfers
            </CardTitle>
            <Badge variant="outline" className="text-xs">
              {allTransfers.length} identified
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          {allTransfers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No significant probability transfers identified in black swan scenarios.
            </p>
          ) : (
            <div className="space-y-3">
              {allTransfers.map((transfer, index) => (
                <TransferCard
                  key={index}
                  transfer={transfer}
                  fromLabel={getLabel(transfer.fromOutcome)}
                  toLabel={getLabel(transfer.toOutcome)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {netTransferByOutcome.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium">Net Transfer Impact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {netTransferByOutcome.map((item) => (
              <div key={item.outcomeId} className="flex items-center justify-between rounded-md border bg-muted/20 p-2.5 text-sm">
                <span>{item.label}</span>
                <Badge
                  variant={item.netTransfer >= 0 ? "default" : "secondary"}
                  className={cn(item.netTransfer >= 0 ? "" : "border-rose-300 text-rose-700")}
                >
                  {item.netTransfer >= 0 ? "+" : ""}
                  {(item.netTransfer * 100).toFixed(1)}%
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Outcome Correlations */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Outcome Correlations</CardTitle>
        </CardHeader>

        <CardContent>
          {sortedCorrelations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No significant correlations between outcomes identified.
            </p>
          ) : (
            <div className="space-y-3">
              {sortedCorrelations.map((correlation, index) => (
                <CorrelationCard
                  key={index}
                  correlation={correlation}
                  labelA={getLabel(correlation.outcome1)}
                  labelB={getLabel(correlation.outcome2)}
                />
              ))}
            </div>
          )}

          {/* Correlation Legend */}
          <div className="flex items-center gap-6 mt-4 pt-3 border-t text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-rose-500" />
              <span>Negative (competitive)</span>
            </div>
            <div className="flex items-center gap-1">
              <TrendingDown className="h-3 w-3 text-emerald-500" />
              <span>Positive (complementary)</span>
            </div>
            <div className="flex items-center gap-1">
              <Minus className="h-3 w-3 text-gray-400" />
              <span>Neutral</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Scenarios with Transfers */}
      {blackSwanOutput.scenarios.some((s) => s.probabilityTransfers && s.probabilityTransfers.length > 0) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium">Scenario Details</CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            {blackSwanOutput.scenarios
              .filter((s) => s.probabilityTransfers && s.probabilityTransfers.length > 0)
              .map((scenario, index) => (
                <div key={index} className="rounded-md border p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{scenario.name}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {scenario.category}
                      </Badge>
                      <Badge
                        variant={
                          scenario.probability < 0.05
                            ? "secondary"
                            : scenario.probability < 0.15
                              ? "default"
                              : "destructive"
                        }
                        className="text-xs"
                      >
                        {(scenario.probability * 100).toFixed(1)}%
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">{scenario.description}</p>

                  {/* Scenario transfers */}
                  <div className="flex flex-wrap gap-2">
                    {scenario.probabilityTransfers?.map((transfer, tIndex) => (
                      <TooltipProvider key={tIndex}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge variant="outline" className="text-xs">
                              {getLabel(transfer.fromOutcome)} → {getLabel(transfer.toOutcome)}: +
                              {(transfer.transferAmount * 100).toFixed(0)}%
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Trigger: {transfer.triggerCondition}</p>
                            <p>Likelihood: {(transfer.likelihood * 100).toFixed(0)}%</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ))}
                  </div>
                </div>
              ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/**
 * Individual transfer card
 */
function TransferCard({
  transfer,
  fromLabel,
  toLabel,
}: {
  transfer: ProbabilityTransfer;
  fromLabel: string;
  toLabel: string;
}) {
  const impactLevel =
    transfer.transferAmount > 0.2
      ? "high"
      : transfer.transferAmount > 0.1
        ? "medium"
        : "low";

  return (
    <div className="flex items-center justify-between rounded-md border p-3">
      <div className="flex items-center gap-2">
        {/* From outcome */}
        <Badge variant="secondary" className="text-xs">
          {fromLabel}
        </Badge>

        {/* Arrow with transfer amount */}
        <div className="flex items-center gap-1 px-2">
          <ArrowRight className="h-4 w-4 text-muted-foreground" />
          <span
            className={cn(
              "text-xs font-medium",
              impactLevel === "high"
                ? "text-rose-600"
                : impactLevel === "medium"
                  ? "text-amber-600"
                  : "text-muted-foreground"
            )}
          >
            +{(transfer.transferAmount * 100).toFixed(0)}%
          </span>
        </div>

        {/* To outcome */}
        <Badge variant="default" className="text-xs">
          {toLabel}
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge
                variant="outline"
                className={cn(
                  "text-xs",
                  impactLevel === "high"
                    ? "border-rose-300"
                    : impactLevel === "medium"
                      ? "border-amber-300"
                      : ""
                )}
              >
                {impactLevel} impact
              </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              <p className="text-xs">{transfer.triggerCondition}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Likelihood: {(transfer.likelihood * 100).toFixed(0)}%
              </p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
}

/**
 * Correlation card
 */
function CorrelationCard({
  correlation,
  labelA,
  labelB,
}: {
  correlation: OutcomeCorrelation;
  labelA: string;
  labelB: string;
}) {
  const correlationType =
    correlation.correlation < -0.3
      ? "competitive"
      : correlation.correlation > 0.3
        ? "complementary"
        : "neutral";

  const CorrelationIcon =
    correlationType === "competitive"
      ? TrendingUp
      : correlationType === "complementary"
        ? TrendingDown
        : Minus;

  return (
    <div className="flex items-center justify-between rounded-md border p-3">
      <div className="flex items-center gap-2">
        <CorrelationIcon
          className={cn(
            "h-4 w-4",
            correlationType === "competitive"
              ? "text-rose-500"
              : correlationType === "complementary"
                ? "text-emerald-500"
                : "text-gray-400"
          )}
        />
        <span className="text-sm">
          {labelA} ↔ {labelB}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Badge
          variant={
            correlationType === "competitive"
              ? "destructive"
              : correlationType === "complementary"
                ? "default"
                : "secondary"
          }
          className="text-xs"
        >
          {correlationType}
        </Badge>
        <span className="text-xs font-mono text-muted-foreground">
          r = {correlation.correlation.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MultiOutcomeDistributionView } from "@/components/forecast/multi-outcome-distribution-view";
import type { MultiOutcomeLayer5Output, OutcomeDefinition } from "@/lib/oracle/types";

interface MultiOutcomeCalibrationViewProps {
  output: MultiOutcomeLayer5Output;
  outcomes: OutcomeDefinition[];
}

function getOutcomeLabel(id: string, outcomes: OutcomeDefinition[]): string {
  return outcomes.find((o) => o.id === id)?.label || id;
}

export function MultiOutcomeCalibrationView({
  output,
  outcomes,
}: MultiOutcomeCalibrationViewProps) {
  const sortedAlphas = useMemo(
    () => [...output.dirichletParams.alphas].sort((a, b) => b.alpha - a.alpha),
    [output.dirichletParams.alphas]
  );

  const sortedIntervals = useMemo(
    () => [...output.outcomeIntervals].sort((a, b) => b.pointEstimate - a.pointEstimate),
    [output.outcomeIntervals]
  );

  const layerProgression = useMemo(() => {
    return output.layerProgression.map((layer) => {
      const top = [...layer.distribution.outcomes].sort((a, b) => b.probability - a.probability)[0];
      return {
        layer: layer.layer,
        topOutcomeId: top?.outcomeId ?? "unknown",
        topProbability: top?.probability ?? 0,
        entropy: layer.distribution.entropyScore,
        majorShift: layer.majorShift,
      };
    });
  }, [output.layerProgression]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Dirichlet Calibration</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Card className="bg-muted/30">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Effective Sample Size</p>
              <p className="text-2xl font-semibold">
                {output.calibrationMetrics.effectiveSampleSize.toFixed(1)}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-muted/30">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Entropy Ratio</p>
              <p className="text-2xl font-semibold">
                {(output.calibrationMetrics.entropyRatio * 100).toFixed(0)}%
              </p>
            </CardContent>
          </Card>
          <Card className="bg-muted/30">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Overconfidence Adjustment</p>
              <p className="text-2xl font-semibold">
                {(output.calibrationMetrics.overconfidenceAdjustment * 100).toFixed(1)}%
              </p>
            </CardContent>
          </Card>
        </CardContent>
      </Card>

      <MultiOutcomeDistributionView
        distribution={output.finalDistribution}
        outcomes={outcomes}
        confidenceIntervals={output.outcomeIntervals}
        title="Calibrated Distribution"
        subtitle="Final distribution after Dirichlet calibration and uncertainty adjustment"
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Dirichlet Parameters</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Concentration Sum: {output.dirichletParams.concentrationSum.toFixed(2)}
          </p>
          {sortedAlphas.map((alpha) => (
            <div
              key={alpha.outcomeId}
              className="flex items-center justify-between rounded-md border p-2 text-sm"
            >
              <span>{getOutcomeLabel(alpha.outcomeId, outcomes)}</span>
              <Badge variant="outline">alpha = {alpha.alpha.toFixed(2)}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Outcome Intervals (90% CI)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sortedIntervals.map((interval) => (
            <div
              key={interval.outcomeId}
              className="flex items-center justify-between rounded-md border p-2 text-sm"
            >
              <span>{getOutcomeLabel(interval.outcomeId, outcomes)}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {(interval.ci90.lower * 100).toFixed(1)}% - {(interval.ci90.upper * 100).toFixed(1)}%
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {layerProgression.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Layer Progression Trace</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {layerProgression.map((layer, index) => (
              <div key={`${layer.layer}-${index}`} className="rounded-md border bg-muted/20 p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{layer.layer}</span>
                  <Badge variant="outline">
                    Leader: {getOutcomeLabel(layer.topOutcomeId, outcomes)} ({(layer.topProbability * 100).toFixed(1)}%)
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Entropy: {layer.entropy?.toFixed(3) ?? "n/a"} bits</span>
                  {layer.majorShift ? <span>Shift: {layer.majorShift}</span> : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Synthesis Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm leading-relaxed">{output.synthesis.methodologySummary}</p>
          <p className="text-sm text-muted-foreground">{output.synthesis.confidenceStatement}</p>
          {output.synthesis.caveats.length > 0 && (
            <div className="space-y-1">
              {output.synthesis.caveats.map((caveat, index) => (
                <p key={index} className="text-xs text-muted-foreground">
                  • {caveat}
                </p>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Calculator,
  Target,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Info,
  BarChart3,
  Thermometer,
  Clock,
  Coins,
  Gauge,
  ArrowRight,
} from "lucide-react";
import { cn, formatProbability } from "@/lib/utils";
import {
  ProbabilityDistributionChart,
  MiniDistributionChart,
} from "./probability-distribution-chart";
import type { Layer5Output, ConfidenceInterval } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export interface CalibrationResultsViewProps {
  output: Layer5Output;
  question: string;
}

// ============================================================
// Final Forecast Card
// ============================================================

function FinalForecastCard({
  pointEstimate,
  ci50,
  ci90,
}: {
  pointEstimate: number;
  ci50: ConfidenceInterval;
  ci90: ConfidenceInterval;
}) {
  return (
    <Card className="bg-gradient-to-br from-purple-50 to-blue-50 border-purple-200">
      <CardContent className="pt-6">
        <div className="text-center space-y-4">
          {/* Point Estimate */}
          <div>
            <div className="text-5xl font-bold text-purple-700">
              {(pointEstimate * 100).toFixed(0)}%
            </div>
            <div className="text-sm text-muted-foreground mt-1">
              Point Estimate
            </div>
          </div>

          {/* Confidence Intervals */}
          <div className="grid grid-cols-2 gap-4 pt-4 border-t">
            <div className="text-center">
              <div className="text-lg font-semibold text-blue-600">
                {(ci50.lower * 100).toFixed(0)}% - {(ci50.upper * 100).toFixed(0)}%
              </div>
              <div className="text-xs text-muted-foreground">50% Confidence</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-blue-400">
                {(ci90.lower * 100).toFixed(0)}% - {(ci90.upper * 100).toFixed(0)}%
              </div>
              <div className="text-xs text-muted-foreground">90% Confidence</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Summary Cards
// ============================================================

function SummaryCards({ output }: { output: Layer5Output }) {
  const { aggregation, qualityMetrics, extremization, tailIntegration } = output;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Card className="bg-slate-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Calculator className="h-4 w-4 text-slate-600" />
            <span className="text-xs text-muted-foreground">Raw Median</span>
          </div>
          <div className="text-2xl font-bold">
            {(aggregation.rawMedian * 100).toFixed(0)}%
          </div>
        </CardContent>
      </Card>

      <Card className="bg-purple-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Target className="h-4 w-4 text-purple-600" />
            <span className="text-xs text-muted-foreground">Calibrated</span>
          </div>
          <div className="text-2xl font-bold text-purple-600">
            {(extremization.extremizedEstimate * 100).toFixed(0)}%
          </div>
        </CardContent>
      </Card>

      <Card className="bg-blue-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Gauge className="h-4 w-4 text-blue-600" />
            <span className="text-xs text-muted-foreground">Agreement</span>
          </div>
          <div className="text-2xl font-bold text-blue-600">
            {(qualityMetrics.agentAgreement * 100).toFixed(0)}%
          </div>
        </CardContent>
      </Card>

      <Card className={cn(
        tailIntegration.blackSwanScenarioCount > 0 ? "bg-amber-50" : "bg-green-50"
      )}>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className={cn(
              "h-4 w-4",
              tailIntegration.blackSwanScenarioCount > 0 ? "text-amber-600" : "text-green-600"
            )} />
            <span className="text-xs text-muted-foreground">Tail Risks</span>
          </div>
          <div className={cn(
            "text-2xl font-bold",
            tailIntegration.blackSwanScenarioCount > 0 ? "text-amber-600" : "text-green-600"
          )}>
            {tailIntegration.highImpactScenarioCount}
          </div>
          <div className="text-xs text-muted-foreground">
            of {tailIntegration.blackSwanScenarioCount} scenarios
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// Summary Tab
// ============================================================

function SummaryTab({ output }: { output: Layer5Output }) {
  const { synthesis } = output;

  return (
    <div className="space-y-6">
      {/* Methodology Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Info className="h-4 w-4" />
            Methodology Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed">{synthesis.methodologySummary}</p>
        </CardContent>
      </Card>

      {/* Confidence Statement */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-sm">{synthesis.confidenceStatement}</p>
          </div>
        </CardContent>
      </Card>

      {/* Key Factors */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Key Factors</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {synthesis.keyFactors.map((factor, i) => (
              <div
                key={i}
                className={cn(
                  "flex items-start gap-3 p-3 rounded-lg",
                  factor.direction === "increases" && "bg-green-50",
                  factor.direction === "decreases" && "bg-red-50",
                  factor.direction === "uncertain" && "bg-amber-50"
                )}
              >
                {factor.direction === "increases" && (
                  <TrendingUp className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                )}
                {factor.direction === "decreases" && (
                  <TrendingDown className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                )}
                {factor.direction === "uncertain" && (
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <p className="text-sm">{factor.factor}</p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 text-xs",
                      factor.strength === "strong" && "border-current",
                      factor.strength === "weak" && "opacity-60"
                    )}
                  >
                    {factor.strength}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Uncertainty Sources & Caveats */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Uncertainty Sources</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {synthesis.uncertaintySources.map((source, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <span className="text-muted-foreground">•</span>
                  {source}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Caveats</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {synthesis.caveats.map((caveat, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0 mt-1" />
                  {caveat}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ============================================================
// Methodology Tab
// ============================================================

function MethodologyTab({ output }: { output: Layer5Output }) {
  const {
    aggregation,
    temperatureScaling,
    extremization,
    tailIntegration,
    confidenceIntervals,
  } = output;

  return (
    <div className="space-y-6">
      {/* Calibration Steps */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Calculator className="h-4 w-4" />
            Calibration Steps Applied
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Step 1: Raw Median */}
            <div className="flex items-center gap-4">
              <Badge variant="outline" className="shrink-0">1</Badge>
              <div className="flex-1">
                <div className="text-sm font-medium">Raw Median</div>
                <div className="text-xs text-muted-foreground">
                  Median of {aggregation.agentEstimates.length} agent estimates
                </div>
              </div>
              <div className="text-lg font-semibold">
                {(aggregation.rawMedian * 100).toFixed(1)}%
              </div>
            </div>

            <div className="flex items-center gap-2 pl-8">
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>

            {/* Step 2: Temperature Scaling */}
            <div className="flex items-center gap-4">
              <Badge variant="outline" className="shrink-0">2</Badge>
              <div className="flex-1">
                <div className="text-sm font-medium flex items-center gap-2">
                  <Thermometer className="h-3 w-3" />
                  Temperature Scaling
                </div>
                <div className="text-xs text-muted-foreground">
                  Temperature = {temperatureScaling.temperature.toFixed(3)},
                  Shrinkage = {(temperatureScaling.shrinkageApplied * 100).toFixed(1)}pp
                </div>
              </div>
              <div className="text-lg font-semibold">
                {(temperatureScaling.scaledEstimate * 100).toFixed(1)}%
              </div>
            </div>

            <div className="flex items-center gap-2 pl-8">
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>

            {/* Step 3: Extremization */}
            <div className="flex items-center gap-4">
              <Badge variant="outline" className="shrink-0">3</Badge>
              <div className="flex-1">
                <div className="text-sm font-medium flex items-center gap-2">
                  <TrendingUp className="h-3 w-3" />
                  Extremization
                </div>
                <div className="text-xs text-muted-foreground">
                  d = {extremization.extremizationD.toFixed(3)},
                  Direction: {extremization.direction.replace("_", " ")}
                </div>
              </div>
              <div className="text-lg font-semibold text-purple-600">
                {(extremization.extremizedEstimate * 100).toFixed(1)}%
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tail Integration */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Tail Risk Integration
          </CardTitle>
          <CardDescription>{tailIntegration.tailRiskSummary}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-3 bg-amber-50 rounded-lg">
              <div className="text-xs text-muted-foreground mb-1">Left Tail Adjustment</div>
              <div className="text-lg font-semibold text-amber-600">
                -{(tailIntegration.leftTailAdjustment * 100).toFixed(1)}pp
              </div>
              <div className="text-xs text-muted-foreground">
                CI90 lower: {(tailIntegration.originalCI90.lower * 100).toFixed(0)}% → {(tailIntegration.adjustedCI90.lower * 100).toFixed(0)}%
              </div>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <div className="text-xs text-muted-foreground mb-1">Right Tail Adjustment</div>
              <div className="text-lg font-semibold text-green-600">
                +{(tailIntegration.rightTailAdjustment * 100).toFixed(1)}pp
              </div>
              <div className="text-xs text-muted-foreground">
                CI90 upper: {(tailIntegration.originalCI90.upper * 100).toFixed(0)}% → {(tailIntegration.adjustedCI90.upper * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Agent Estimates */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Agent Estimates</CardTitle>
          <CardDescription>
            {aggregation.agentEstimates.length} agents,
            {aggregation.outlierAgents.length > 0
              ? ` ${aggregation.outlierAgents.length} outlier(s) detected`
              : " no outliers"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {aggregation.agentEstimates.map((agent) => (
              <Badge
                key={agent.agentId}
                variant={aggregation.outlierAgents.includes(agent.agentId) ? "destructive" : "outline"}
                className="text-xs"
              >
                {agent.agentId}: {(agent.estimate * 100).toFixed(0)}%
              </Badge>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4 text-center text-sm">
            <div>
              <div className="text-muted-foreground">Mean</div>
              <div className="font-medium">{(aggregation.rawMean * 100).toFixed(1)}%</div>
            </div>
            <div>
              <div className="text-muted-foreground">Std Dev</div>
              <div className="font-medium">{(aggregation.rawStdDev * 100).toFixed(1)}pp</div>
            </div>
            <div>
              <div className="text-muted-foreground">Effective N</div>
              <div className="font-medium">{aggregation.effectiveSampleSize.toFixed(1)}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Beta Distribution Parameters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            Beta Distribution Parameters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-muted-foreground text-xs">Alpha (α)</div>
              <div className="font-medium">{output.distributionCurve.betaParams.alpha.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Beta (β)</div>
              <div className="font-medium">{output.distributionCurve.betaParams.beta.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Mode</div>
              <div className="font-medium">
                {output.distributionCurve.betaParams.mode
                  ? `${(output.distributionCurve.betaParams.mode * 100).toFixed(0)}%`
                  : "N/A"}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Variance</div>
              <div className="font-medium">{output.distributionCurve.betaParams.variance.toFixed(4)}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// Quality Tab
// ============================================================

function QualityTab({ output }: { output: Layer5Output }) {
  const { qualityMetrics, confidenceIntervals } = output;

  const confidenceColor = {
    high: "text-green-600",
    medium: "text-amber-600",
    low: "text-red-600",
  };

  const dataQualityColor = {
    excellent: "text-green-600",
    good: "text-blue-600",
    fair: "text-amber-600",
    poor: "text-red-600",
  };

  return (
    <div className="space-y-6">
      {/* Quality Metrics */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Quality Metrics</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Agent Agreement */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm">Agent Agreement</span>
              <span className="text-sm font-medium">
                {(qualityMetrics.agentAgreement * 100).toFixed(0)}%
              </span>
            </div>
            <Progress value={qualityMetrics.agentAgreement * 100} className="h-2" />
          </div>

          {/* Estimate Stability */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm">Estimate Stability</span>
              <span className="text-sm font-medium">
                {(qualityMetrics.estimateStability * 100).toFixed(0)}%
              </span>
            </div>
            <Progress value={qualityMetrics.estimateStability * 100} className="h-2" />
          </div>

          {/* Calibration Confidence */}
          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
            <span className="text-sm">Calibration Confidence</span>
            <Badge className={cn("capitalize", confidenceColor[qualityMetrics.calibrationConfidence])}>
              {qualityMetrics.calibrationConfidence}
            </Badge>
          </div>

          {/* Data Quality */}
          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
            <span className="text-sm">Data Quality</span>
            <Badge className={cn("capitalize", dataQualityColor[qualityMetrics.dataQuality])}>
              {qualityMetrics.dataQuality}
            </Badge>
          </div>

          {/* Agent Agreement Level */}
          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
            <span className="text-sm">Agent Agreement Level</span>
            <Badge variant="outline" className="capitalize">
              {confidenceIntervals.agentAgreementLevel}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Warnings */}
      {qualityMetrics.warnings.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Warnings ({qualityMetrics.warnings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {qualityMetrics.warnings.map((warning, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0 mt-1" />
                  {warning}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Confidence Intervals Detail */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Confidence Intervals</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
              <div>
                <div className="text-sm font-medium">50% Confidence Interval</div>
                <div className="text-xs text-muted-foreground">
                  IQR: {(confidenceIntervals.interquartileRange * 100).toFixed(1)}pp
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-blue-600">
                  {(confidenceIntervals.ci50.lower * 100).toFixed(0)}% - {(confidenceIntervals.ci50.upper * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-blue-50/50 rounded-lg">
              <div>
                <div className="text-sm font-medium">90% Confidence Interval</div>
                <div className="text-xs text-muted-foreground">After tail adjustment</div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-blue-500">
                  {(confidenceIntervals.ci90.lower * 100).toFixed(0)}% - {(confidenceIntervals.ci90.upper * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            {confidenceIntervals.ci95 && (
              <div className="flex items-center justify-between p-3 bg-blue-50/30 rounded-lg">
                <div>
                  <div className="text-sm font-medium">95% Confidence Interval</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold text-blue-400">
                    {(confidenceIntervals.ci95.lower * 100).toFixed(0)}% - {(confidenceIntervals.ci95.upper * 100).toFixed(0)}%
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// Metadata Footer
// ============================================================

function MetadataFooter({ metadata }: { metadata: Layer5Output["metadata"] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground">
      <div className="flex items-center gap-1">
        <Clock className="h-3 w-3" />
        <span>{(metadata.totalDurationMs / 1000).toFixed(1)}s total</span>
      </div>
      <div className="flex items-center gap-1">
        <Calculator className="h-3 w-3" />
        <span>{(metadata.calibrationDurationMs / 1000).toFixed(2)}s calibration</span>
      </div>
      <div className="flex items-center gap-1">
        <Coins className="h-3 w-3" />
        <span>{metadata.synthesisTokensUsed.toLocaleString()} tokens</span>
      </div>
      <div className="flex items-center gap-1">
        <CheckCircle2 className="h-3 w-3" />
        <span>{metadata.stepsCompleted.length} steps</span>
      </div>
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function CalibrationResultsView({
  output,
  question,
}: CalibrationResultsViewProps) {
  return (
    <div className="space-y-6">
      {/* Final Forecast Card */}
      <FinalForecastCard
        pointEstimate={output.finalDistribution.pointEstimate}
        ci50={output.finalDistribution.ci50}
        ci90={output.finalDistribution.ci90}
      />

      {/* Summary Cards */}
      <SummaryCards output={output} />

      {/* Probability Distribution Chart */}
      <ProbabilityDistributionChart
        distributionCurve={output.distributionCurve}
        pointEstimate={output.finalDistribution.pointEstimate}
        ci50={output.finalDistribution.ci50}
        ci90={output.finalDistribution.ci90}
        showPercentiles={true}
      />

      {/* Tabbed Content */}
      <Tabs defaultValue="summary" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="methodology">Methodology</TabsTrigger>
          <TabsTrigger value="quality">Quality</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="mt-4">
          <SummaryTab output={output} />
        </TabsContent>

        <TabsContent value="methodology" className="mt-4">
          <MethodologyTab output={output} />
        </TabsContent>

        <TabsContent value="quality" className="mt-4">
          <QualityTab output={output} />
        </TabsContent>
      </Tabs>

      {/* Metadata Footer */}
      <MetadataFooter metadata={output.metadata} />
    </div>
  );
}

export default CalibrationResultsView;

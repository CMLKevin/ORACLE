"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Scale,
  ShieldQuestion,
  Lightbulb,
  History,
  Calculator,
  TrendingUp,
  TrendingDown,
  Minus,
  Clock,
  Zap,
  CheckCircle2,
  XCircle,
  Target,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Swords,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import { DebateExchangeCard } from "./debate-exchange-card";
import type {
  AgentPersonaId,
  Layer3Output,
  Layer2Output,
  ConvergenceMetrics,
} from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

interface DebateResultsViewProps {
  output: Layer3Output;
  layer2Output: Layer2Output;
}

// ============================================================
// Agent Configuration
// ============================================================

const AGENT_CONFIG: Record<
  AgentPersonaId,
  {
    icon: typeof Scale;
    color: string;
    bgColor: string;
    displayName: string;
  }
> = {
  base_analyst: {
    icon: Scale,
    color: "text-slate-600",
    bgColor: "bg-slate-100",
    displayName: "Base Analyst",
  },
  skeptical_analyst: {
    icon: ShieldQuestion,
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    displayName: "Skeptical Analyst",
  },
  constructive_analyst: {
    icon: Lightbulb,
    color: "text-green-600",
    bgColor: "bg-green-100",
    displayName: "Constructive Analyst",
  },
  historical_analyst: {
    icon: History,
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    displayName: "Historical Analyst",
  },
  quantitative_analyst: {
    icon: Calculator,
    color: "text-purple-600",
    bgColor: "bg-purple-100",
    displayName: "Quantitative Analyst",
  },
};

// ============================================================
// Helper Components
// ============================================================

function ConvergenceBadge({
  interpretation,
}: {
  interpretation: ConvergenceMetrics["convergenceInterpretation"];
}) {
  const config = {
    strong_convergence: {
      label: "Strong Convergence",
      icon: TrendingUp,
      className: "bg-green-100 text-green-700 border-green-200",
    },
    moderate_convergence: {
      label: "Moderate Convergence",
      icon: TrendingUp,
      className: "bg-blue-100 text-blue-700 border-blue-200",
    },
    no_change: {
      label: "No Change",
      icon: Minus,
      className: "bg-gray-100 text-gray-700 border-gray-200",
    },
    divergence: {
      label: "Divergence",
      icon: TrendingDown,
      className: "bg-amber-100 text-amber-700 border-amber-200",
    },
  }[interpretation];

  const Icon = config.icon;

  return (
    <Badge variant="outline" className={cn("gap-1", config.className)}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

function MetricCard({
  label,
  value,
  subValue,
  icon: Icon,
  trend,
}: {
  label: string;
  value: string;
  subValue?: string;
  icon: typeof Clock;
  trend?: "up" | "down" | "neutral";
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
      <div className="p-2 rounded-full bg-background">
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold">{value}</p>
          {trend && (
            <>
              {trend === "up" && (
                <TrendingUp className="h-3 w-3 text-green-500" />
              )}
              {trend === "down" && (
                <TrendingDown className="h-3 w-3 text-red-500" />
              )}
              {trend === "neutral" && (
                <Minus className="h-3 w-3 text-gray-400" />
              )}
            </>
          )}
        </div>
        {subValue && (
          <p className="text-xs text-muted-foreground">{subValue}</p>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Convergence Summary Card
// ============================================================

function ConvergenceSummary({
  metrics,
  layer2Stats,
  layer3FinalEstimates,
}: {
  metrics: ConvergenceMetrics;
  layer2Stats: Layer2Output["aggregateStats"];
  layer3FinalEstimates: number[];
}) {
  // Calculate Layer 3 final median with null guards
  const sorted = [...layer3FinalEstimates].sort((a, b) => a - b);
  const layer3Median = (() => {
    if (sorted.length === 0) return layer2Stats?.median ?? 0.5;
    if (sorted.length === 1) return sorted[0];
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  })();

  const layer2Median = layer2Stats?.median ?? 0.5;
  const estimateChange = layer3Median - layer2Median;
  const percentageChange = (metrics.convergenceScore * 100).toFixed(0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Convergence Summary</CardTitle>
            <CardDescription>
              How estimates changed through debate
            </CardDescription>
          </div>
          <ConvergenceBadge interpretation={metrics.convergenceInterpretation} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Estimate Evolution */}
        <div className="flex items-center justify-center gap-4 p-4 rounded-lg bg-muted/30">
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Layer 2 Median</p>
            <p className="text-2xl font-bold">
              {formatProbability(layer2Median)}
            </p>
          </div>
          <ArrowRight className="h-6 w-6 text-muted-foreground" />
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Layer 3 Final</p>
            <p className="text-2xl font-bold text-primary">
              {formatProbability(layer3Median)}
            </p>
          </div>
          <div className="text-center pl-4 border-l">
            <p className="text-xs text-muted-foreground mb-1">Change</p>
            <p
              className={cn(
                "text-lg font-semibold",
                Math.abs(estimateChange) < 0.01
                  ? "text-gray-500"
                  : estimateChange > 0
                    ? "text-green-600"
                    : "text-red-600"
              )}
            >
              {estimateChange >= 0 ? "+" : ""}
              {(estimateChange * 100).toFixed(1)}%
            </p>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricCard
            label="Convergence Score"
            value={`${percentageChange}%`}
            icon={Target}
            trend={
              metrics.convergenceScore > 0.5
                ? "up"
                : metrics.convergenceScore < 0
                  ? "down"
                  : "neutral"
            }
          />
          <MetricCard
            label="Initial Variance"
            value={metrics.initialVariance.toFixed(4)}
            icon={Scale}
          />
          <MetricCard
            label="Final Variance"
            value={metrics.finalVariance.toFixed(4)}
            subValue={`${metrics.varianceChange > 0 ? "-" : "+"}${Math.abs(metrics.varianceChange * 100).toFixed(1)}%`}
            icon={Scale}
            trend={metrics.varianceChange > 0 ? "up" : "down"}
          />
          <MetricCard
            label="Range Compression"
            value={(() => {
              const layer2Range = layer2Stats?.range ?? [0.5, 0.5];
              const layer3Range = layer3FinalEstimates.length > 0
                ? [Math.min(...layer3FinalEstimates), Math.max(...layer3FinalEstimates)]
                : [0.5, 0.5];
              return `${(layer2Range[1] - layer2Range[0]).toFixed(2)} -> ${(layer3Range[1] - layer3Range[0]).toFixed(2)}`;
            })()}
            icon={Zap}
          />
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Estimate Evolution Chart (Simple Version)
// ============================================================

function EstimateEvolutionChart({
  layer2Estimates,
  round1Estimates,
  round3Estimates,
}: {
  layer2Estimates: Array<{ agentId: AgentPersonaId; estimate: number }>;
  round1Estimates: Partial<Record<AgentPersonaId, number>>;
  round3Estimates: Array<{ agentId: AgentPersonaId; estimate: number }>;
}) {
  // Build data for each agent
  const agentData = layer2Estimates.map((l2) => {
    const r1 = round1Estimates[l2.agentId] || l2.estimate;
    const r3 = round3Estimates.find((e) => e.agentId === l2.agentId);
    return {
      agentId: l2.agentId,
      layer2: l2.estimate,
      round1: r1,
      round3: r3?.estimate || r1,
    };
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Estimate Evolution</CardTitle>
        <CardDescription>
          How each agent&apos;s estimate changed through the debate
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {agentData.map((data) => {
            const config = AGENT_CONFIG[data.agentId];
            const Icon = config.icon;
            const totalChange = data.round3 - data.layer2;

            return (
              <div key={data.agentId} className="flex items-center gap-3">
                <div className={cn("p-1.5 rounded-full", config.bgColor)}>
                  <Icon className={cn("h-3 w-3", config.color)} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium truncate">
                      {config.displayName}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">
                        {formatProbability(data.layer2)}
                      </span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="font-semibold">
                        {formatProbability(data.round3)}
                      </span>
                      <span
                        className={cn(
                          "ml-1",
                          Math.abs(totalChange) < 0.01
                            ? "text-gray-400"
                            : totalChange > 0
                              ? "text-green-600"
                              : "text-red-600"
                        )}
                      >
                        ({totalChange >= 0 ? "+" : ""}
                        {(totalChange * 100).toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                  {/* Simple bar showing the range */}
                  <div className="mt-1 h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={cn("h-full rounded-full", config.bgColor)}
                      style={{
                        width: `${data.round3 * 100}%`,
                        transition: "width 0.5s ease",
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Metadata Summary
// ============================================================

function MetadataSummary({ output }: { output: Layer3Output }) {
  const { metadata } = output;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Debate Metadata</CardTitle>
        <CardDescription>Performance and execution details</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricCard
            label="Total Duration"
            value={`${(metadata.totalDurationMs / 1000).toFixed(1)}s`}
            icon={Clock}
          />
          <MetricCard
            label="Round 1 Duration"
            value={`${(metadata.round1DurationMs / 1000).toFixed(1)}s`}
            subValue="Sequential"
            icon={Clock}
          />
          <MetricCard
            label="Round 2 Duration"
            value={`${(metadata.round2DurationMs / 1000).toFixed(1)}s`}
            subValue="Parallel"
            icon={Clock}
          />
          <MetricCard
            label="Round 3 Duration"
            value={`${(metadata.round3DurationMs / 1000).toFixed(1)}s`}
            subValue="Parallel"
            icon={Clock}
          />
        </div>

        <div className="mt-4 flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <span>
              {metadata.successfulAgents} successful agents
            </span>
          </div>
          {metadata.failedAgents > 0 && (
            <div className="flex items-center gap-2">
              <XCircle className="h-4 w-4 text-red-500" />
              <span>
                {metadata.failedAgents} failed
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-500" />
            <span>{metadata.tokensUsed.toLocaleString()} tokens</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Key Insights Summary
// ============================================================

function KeyInsights({ output }: { output: Layer3Output }) {
  const { round2 } = output;

  // Find biggest movers
  const biggestMovers = [...output.round3.finalEstimates]
    .map((update) => ({
      ...update,
      absDelta: Math.abs(update.delta),
    }))
    .sort((a, b) => b.absDelta - a.absDelta)
    .slice(0, 2);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Key Insights</CardTitle>
        <CardDescription>
          Important findings from the adversarial debate
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Most Dangerous Assumption */}
        <div className="p-3 rounded-lg bg-red-50 border border-red-200">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span className="text-sm font-medium text-red-700">
              Most Dangerous Assumption
            </span>
          </div>
          <p className="text-sm text-red-600">
            {round2.devilsAdvocate.mostDangerousAssumption}
          </p>
        </div>

        {/* Most Vulnerable Assumption */}
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
          <div className="flex items-center gap-2 mb-2">
            <Target className="h-4 w-4 text-amber-600" />
            <span className="text-sm font-medium text-amber-700">
              Most Vulnerable Assumption
            </span>
          </div>
          <p className="text-sm text-amber-600">
            {round2.preMortem.mostVulnerableAssumption}
          </p>
        </div>

        {/* Biggest Movers */}
        {biggestMovers.length > 0 && biggestMovers[0].absDelta > 0.01 && (
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-medium text-blue-700">
                Biggest Estimate Changes
              </span>
            </div>
            <div className="space-y-2">
              {biggestMovers.map((mover) => {
                const config = AGENT_CONFIG[mover.agentId];
                return (
                  <div
                    key={mover.agentId}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-blue-600">{config.displayName}</span>
                    <span className="font-mono">
                      {mover.delta >= 0 ? "+" : ""}
                      {(mover.delta * 100).toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Key Blind Spots */}
        {round2.devilsAdvocate.blindSpots.length > 0 && (
          <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
            <div className="flex items-center gap-2 mb-2">
              <ShieldQuestion className="h-4 w-4 text-purple-600" />
              <span className="text-sm font-medium text-purple-700">
                Identified Blind Spots
              </span>
            </div>
            <ul className="space-y-1">
              {round2.devilsAdvocate.blindSpots.slice(0, 3).map((spot, i) => (
                <li key={i} className="text-sm text-purple-600 list-disc ml-4">
                  {spot}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// Main Component
// ============================================================

export function DebateResultsView({
  output,
  layer2Output,
}: DebateResultsViewProps) {
  const [activeTab, setActiveTab] = useState("summary");

  // Extract data for charts
  const layer2Estimates = layer2Output.agents.map((a) => ({
    agentId: a.agentId,
    estimate: a.mainEstimate,
  }));

  const round3Estimates = output.round3.finalEstimates.map((e) => ({
    agentId: e.agentId,
    estimate: e.finalEstimate,
  }));

  return (
    <div className="space-y-6">
      {/* Top Summary Cards */}
      <ConvergenceSummary
        metrics={output.convergenceMetrics}
        layer2Stats={layer2Output.aggregateStats}
        layer3FinalEstimates={output.round3.finalEstimates.map(
          (e) => e.finalEstimate
        )}
      />

      {/* Estimate Evolution */}
      <EstimateEvolutionChart
        layer2Estimates={layer2Estimates}
        round1Estimates={output.round1.estimatesAfterRound}
        round3Estimates={round3Estimates}
      />

      {/* Tabbed Content */}
      <Card>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <CardHeader className="pb-0">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="summary">Summary</TabsTrigger>
              <TabsTrigger value="round1">Round 1</TabsTrigger>
              <TabsTrigger value="round2">Round 2</TabsTrigger>
              <TabsTrigger value="round3">Round 3</TabsTrigger>
            </TabsList>
          </CardHeader>

          <CardContent className="pt-6">
            {/* Summary Tab */}
            <TabsContent value="summary" className="mt-0 space-y-4">
              <KeyInsights output={output} />
              <MetadataSummary output={output} />
            </TabsContent>

            {/* Round 1: Steel-Manning */}
            <TabsContent value="round1" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 mb-4">
                <Swords className="h-5 w-5 text-blue-600" />
                <h3 className="font-semibold">Round 1: Steel-Manning</h3>
                <Badge variant="secondary">
                  {output.round1.exchanges.length} exchanges
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Each agent steel-manned the position most different from their
                own, then defended their original estimate against the
                counterargument.
              </p>
              <div className="space-y-3">
                {output.round1.exchanges.map((exchange) => (
                  <DebateExchangeCard
                    key={exchange.agentId}
                    type="steel_man"
                    exchange={exchange}
                  />
                ))}
              </div>
            </TabsContent>

            {/* Round 2: Adversarial Injection */}
            <TabsContent value="round2" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="h-5 w-5 text-red-600" />
                <h3 className="font-semibold">Round 2: Adversarial Injection</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Two specialized analyses stress-tested the emerging consensus:
                Devil&apos;s Advocate attacked from both directions while Pre-Mortem
                analyzed failure scenarios.
              </p>
              <div className="grid md:grid-cols-2 gap-4">
                <DebateExchangeCard
                  type="devils_advocate"
                  devilsAdvocate={output.round2.devilsAdvocate}
                />
                <DebateExchangeCard
                  type="pre_mortem"
                  preMortem={output.round2.preMortem}
                />
              </div>
            </TabsContent>

            {/* Round 3: Bayesian Update */}
            <TabsContent value="round3" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 mb-4">
                <Target className="h-5 w-5 text-green-600" />
                <h3 className="font-semibold">Round 3: Bayesian Update</h3>
                <Badge variant="secondary">
                  {output.round3.finalEstimates.length} updates
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Each agent reviewed the full debate transcript and made their
                final probability update, explaining what arguments influenced
                them most.
              </p>
              <div className="space-y-3">
                {output.round3.finalEstimates.map((update) => (
                  <DebateExchangeCard
                    key={update.agentId}
                    type="bayesian_update"
                    bayesianUpdate={update}
                  />
                ))}
              </div>
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>
    </div>
  );
}

export default DebateResultsView;

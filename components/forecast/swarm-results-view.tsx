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
import { Separator } from "@/components/ui/separator";
import {
  Users,
  TrendingUp,
  Activity,
  Target,
  Clock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { formatProbability, formatDuration, cn } from "@/lib/utils";
import { AgentEstimateCard } from "./agent-estimate-card";
import type { AgentPersonaId } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

interface AgentEstimate {
  agentId: AgentPersonaId;
  agentName: string;
  mainEstimate: number;
  subQuestionEstimates: Record<string, number>;
  reasoning: string;
  confidence: number;
  keyUncertainties: string[];
  wouldUpdateIf: string[];
}

interface AggregateStats {
  mean: number;
  median: number;
  standardDeviation: number;
  range: [number, number];
  outliers: AgentPersonaId[];
  convergenceScore: number;
}

interface Layer2Metadata {
  totalAgentsAttempted: number;
  successfulAgents: number;
  failedAgents: number;
  failedAgentIds?: string[];
  tokensUsed: number;
  durationMs: number;
}

interface Layer2Output {
  agents: AgentEstimate[];
  aggregateStats: AggregateStats;
  metadata: Layer2Metadata;
}

interface SubQuestion {
  id: string;
  question: string;
}

interface SwarmResultsViewProps {
  output: Layer2Output;
  baseRate: number;
  subQuestions?: SubQuestion[];
}

// ============================================================
// Helper Components
// ============================================================

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = "default",
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: typeof TrendingUp;
  variant?: "default" | "primary" | "success" | "warning";
}) {
  const bgClass = {
    default: "bg-card",
    primary: "bg-primary/5 border-primary/20 dark:bg-primary/10",
    success: "bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-800",
    warning: "bg-amber-50 border-amber-200 dark:bg-amber-950 dark:border-amber-800",
  }[variant];

  const iconClass = {
    default: "text-muted-foreground",
    primary: "text-primary",
    success: "text-green-600",
    warning: "text-amber-600",
  }[variant];

  return (
    <Card className={cn("flex-1 min-w-[140px]", bgClass)}>
      <CardContent className="pt-4 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-foreground/60">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
            )}
          </div>
          <Icon className={cn("h-4 w-4 mt-1", iconClass)} />
        </div>
      </CardContent>
    </Card>
  );
}

function ConvergenceBadge({ score }: { score: number }) {
  const label = score >= 0.7 ? "High" : score >= 0.4 ? "Medium" : "Low";
  const variant = score >= 0.7 ? "default" : score >= 0.4 ? "secondary" : "destructive";

  return (
    <Badge variant={variant}>
      {label} Agreement
    </Badge>
  );
}

function DistributionPlot({
  estimates,
  stats,
}: {
  estimates: AgentEstimate[];
  stats: AggregateStats;
}) {
  const { mean, standardDeviation, range, outliers } = stats;
  const [min, max] = range;

  // Calculate positions on a 0-100 scale
  const toPosition = (value: number) => value * 100;

  // Calculate confidence interval regions
  const ci1Low = Math.max(0, mean - standardDeviation);
  const ci1High = Math.min(1, mean + standardDeviation);
  const ci2Low = Math.max(0, mean - 2 * standardDeviation);
  const ci2High = Math.min(1, mean + 2 * standardDeviation);

  return (
    <div className="relative h-24 mt-4 mb-2">
      {/* Background scale */}
      <div className="absolute inset-x-0 top-1/2 h-1 bg-secondary rounded-full" />

      {/* ±2σ region (lighter) */}
      <div
        className="absolute top-1/2 -translate-y-1/2 h-6 bg-primary/5 rounded"
        style={{
          left: `${toPosition(ci2Low)}%`,
          width: `${toPosition(ci2High - ci2Low)}%`,
        }}
      />

      {/* ±1σ region (darker) */}
      <div
        className="absolute top-1/2 -translate-y-1/2 h-4 bg-primary/10 rounded"
        style={{
          left: `${toPosition(ci1Low)}%`,
          width: `${toPosition(ci1High - ci1Low)}%`,
        }}
      />

      {/* Mean line */}
      <div
        className="absolute top-1/2 -translate-y-1/2 w-0.5 h-8 bg-primary"
        style={{ left: `${toPosition(mean)}%` }}
      />

      {/* Agent estimate dots */}
      {estimates.map((agent) => {
        const isOutlier = outliers.includes(agent.agentId);
        return (
          <div
            key={agent.agentId}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 transition-all duration-200",
              isOutlier
                ? "bg-amber-100 border-amber-500 ring-2 ring-amber-200 dark:bg-amber-900 dark:border-amber-400 dark:ring-amber-700"
                : "bg-white dark:bg-background border-primary hover:scale-125"
            )}
            style={{ left: `${toPosition(agent.mainEstimate)}%` }}
            title={`${agent.agentName}: ${formatProbability(agent.mainEstimate)}`}
          />
        );
      })}

      {/* Scale labels */}
      <div className="absolute inset-x-0 bottom-0 flex justify-between text-xs text-muted-foreground">
        <span>0%</span>
        <span>25%</span>
        <span>50%</span>
        <span>75%</span>
        <span>100%</span>
      </div>
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function SwarmResultsView({
  output,
  baseRate,
  subQuestions = [],
}: SwarmResultsViewProps) {
  const [expandedAgentId, setExpandedAgentId] = useState<AgentPersonaId | null>(null);

  const { agents, aggregateStats, metadata } = output;

  // Determine variant for convergence stat
  const convergenceVariant =
    aggregateStats.convergenceScore >= 0.7
      ? "success"
      : aggregateStats.convergenceScore >= 0.4
        ? "default"
        : "warning";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Estimation Swarm Results</h2>
        </div>
        <ConvergenceBadge score={aggregateStats.convergenceScore} />
      </div>

      {/* Summary Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
        <StatCard
          title="Mean Estimate"
          value={formatProbability(aggregateStats.mean)}
          icon={TrendingUp}
          variant="primary"
        />
        <StatCard
          title="Median Estimate"
          value={formatProbability(aggregateStats.median)}
          subtitle="(Point estimate)"
          icon={Target}
          variant="primary"
        />
        <StatCard
          title="Std Deviation"
          value={formatProbability(aggregateStats.standardDeviation, 1)}
          subtitle={`Range: ${formatProbability(aggregateStats.range[0])} - ${formatProbability(aggregateStats.range[1])}`}
          icon={Activity}
        />
        <StatCard
          title="Convergence"
          value={`${(aggregateStats.convergenceScore * 100).toFixed(0)}%`}
          subtitle={
            aggregateStats.outliers.length > 0
              ? `${aggregateStats.outliers.length} outlier${aggregateStats.outliers.length > 1 ? "s" : ""}`
              : "No outliers"
          }
          icon={CheckCircle2}
          variant={convergenceVariant}
        />
      </div>

      {/* Distribution Visualization */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">
            Estimate Distribution
          </CardTitle>
          <CardDescription>
            Each dot represents one agent&apos;s estimate. Shaded regions show ±1σ (dark) and ±2σ (light).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DistributionPlot estimates={agents} stats={aggregateStats} />
          <div className="flex items-center justify-center gap-6 mt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-white dark:bg-background border-2 border-primary" />
              <span>Agent estimate</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-amber-100 dark:bg-amber-900 border-2 border-amber-500 dark:border-amber-400" />
              <span>Outlier</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 bg-primary" />
              <span>Mean</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Base Rate Comparison */}
      <Card className="bg-muted/50">
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Layer 1 Base Rate:
              </span>
              <span className="font-semibold">{formatProbability(baseRate)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                Swarm Adjustment:
              </span>
              <span
                className={cn(
                  "font-semibold",
                  aggregateStats.median > baseRate
                    ? "text-green-600"
                    : aggregateStats.median < baseRate
                      ? "text-red-600"
                      : "text-muted-foreground"
                )}
              >
                {aggregateStats.median > baseRate && "+"}
                {formatProbability(aggregateStats.median - baseRate, 1)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Agent Cards Grid */}
      <div>
        <h3 className="text-sm font-medium mb-4 flex items-center gap-2">
          <Users className="h-4 w-4" />
          Individual Agent Estimates ({agents.length})
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentEstimateCard
              key={agent.agentId}
              estimate={agent}
              baseRate={baseRate}
              isOutlier={aggregateStats.outliers.includes(agent.agentId)}
              subQuestions={subQuestions}
              isExpanded={expandedAgentId === agent.agentId}
              onToggleExpand={() =>
                setExpandedAgentId(
                  expandedAgentId === agent.agentId ? null : agent.agentId
                )
              }
            />
          ))}
        </div>
      </div>

      <Separator />

      {/* Metadata Footer */}
      <Card className="bg-muted/30">
        <CardContent className="py-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Duration:</span>
                <span className="font-medium">
                  {formatDuration(metadata.durationMs)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-muted-foreground">Success:</span>
                <span className="font-medium">
                  {metadata.successfulAgents}/{metadata.totalAgentsAttempted} agents
                </span>
              </div>
              {metadata.failedAgents > 0 && (
                <div className="flex items-center gap-1.5">
                  <XCircle className="h-4 w-4 text-red-500" />
                  <span className="text-muted-foreground">Failed:</span>
                  <span className="font-medium text-red-600">
                    {metadata.failedAgents}
                  </span>
                </div>
              )}
            </div>
            {metadata.tokensUsed > 0 && (
              <div className="text-muted-foreground">
                Tokens: {metadata.tokensUsed.toLocaleString()}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default SwarmResultsView;

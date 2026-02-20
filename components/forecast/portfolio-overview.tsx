"use client";

import Link from "next/link";
import { useMemo, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Clock,
  GitBranch,
  AlertTriangle,
  ArrowUpRight,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, formatProbability, formatRelativeTime } from "@/lib/utils";
import type { ForecastStatus } from "@/lib/types";

interface ForecastListResponse {
  success: boolean;
  data?: Array<{
    id: string;
    createdAt: string;
    status: ForecastStatus;
    questionType?: "binary" | "multi_outcome";
    pointEstimate: number | null;
    topOutcome?: {
      id: string;
      label: string;
      probability: number;
    } | null;
  }>;
}

function StatTile({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: ComponentType<{ className?: string }>;
  tone?: "neutral" | "good" | "warn";
}) {
  return (
    <div className="quant-surface rounded-lg p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <Icon
          className={cn(
            "h-4 w-4",
            tone === "good" && "text-emerald-600",
            tone === "warn" && "text-amber-600",
            tone !== "good" && tone !== "warn" && "text-muted-foreground"
          )}
        />
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function PortfolioOverview() {
  const { data, isLoading } = useQuery<ForecastListResponse>({
    queryKey: ["portfolio-overview"],
    queryFn: async () => {
      const response = await fetch("/api/forecast?limit=100");
      if (!response.ok) {
        throw new Error("Failed to load portfolio overview");
      }
      return response.json();
    },
    staleTime: 60_000,
  });

  const metrics = useMemo(() => {
    const forecasts = data?.data ?? [];
    const total = forecasts.length;
    const running = forecasts.filter((f) => f.status === "RUNNING").length;
    const completed = forecasts.filter((f) => f.status === "COMPLETED").length;
    const failed = forecasts.filter((f) => f.status === "FAILED").length;
    const multiOutcome = forecasts.filter((f) => f.questionType === "multi_outcome").length;
    const completionRate = total > 0 ? (completed / total) * 100 : 0;

    const latest = [...forecasts].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0];

    return {
      total,
      running,
      completed,
      failed,
      multiOutcome,
      completionRate,
      latest,
    };
  }, [data?.data]);

  return (
    <Card className="quant-surface">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold">Portfolio Snapshot</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Live execution and quality signals across your recent forecasts.
            </p>
          </div>
          <Badge variant="outline" className="text-xs">
            {isLoading ? "Updating" : "Live"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatTile
            label="Total"
            value={isLoading ? "--" : metrics.total.toString()}
            icon={Activity}
          />
          <StatTile
            label="Running"
            value={isLoading ? "--" : metrics.running.toString()}
            icon={Clock}
          />
          <StatTile
            label="Completed"
            value={isLoading ? "--" : metrics.completed.toString()}
            icon={CheckCircle2}
            tone="good"
          />
          <StatTile
            label="Failed"
            value={isLoading ? "--" : metrics.failed.toString()}
            icon={AlertTriangle}
            tone="warn"
          />
          <StatTile
            label="Completion"
            value={isLoading ? "--" : `${metrics.completionRate.toFixed(0)}%`}
            icon={GitBranch}
          />
        </div>

        {!isLoading && metrics.latest && (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Most Recent Forecast</p>
              <p className="text-sm font-medium">#{metrics.latest.id.slice(0, 8)}</p>
              <p className="text-xs text-muted-foreground">
                Created {formatRelativeTime(metrics.latest.createdAt)}
                {metrics.latest.status === "COMPLETED" && metrics.latest.pointEstimate !== null
                  ? ` · ${formatProbability(metrics.latest.pointEstimate)} point estimate`
                  : ""}
                {metrics.latest.status === "COMPLETED" && metrics.latest.topOutcome
                  ? ` · ${metrics.latest.topOutcome.label} leads`
                  : ""}
              </p>
            </div>
            <Link href={`/forecast/${metrics.latest.id}`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                Open
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        )}

        {!isLoading && metrics.multiOutcome > 0 && (
          <p className="text-xs text-muted-foreground">
            Multi-outcome utilization: <span className="font-medium text-foreground">{metrics.multiOutcome}</span> forecasts
            include explicit scenario outcome sets.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

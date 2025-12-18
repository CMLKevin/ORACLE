"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Scale,
  ShieldQuestion,
  Lightbulb,
  History,
  Calculator,
  Loader2,
  CheckCircle2,
  XCircle,
  Circle,
  Users,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import type { AgentPersonaId } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export type AgentStatus = "pending" | "running" | "completed" | "failed";

export interface AgentProgressState {
  agentId: AgentPersonaId;
  agentName: string;
  status: AgentStatus;
  estimate?: number;
  error?: string;
}

interface SwarmProgressProps {
  agentStatuses?: AgentProgressState[];
  overallStatus?: string;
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
  }
> = {
  base_analyst: {
    icon: Scale,
    color: "text-slate-600",
    bgColor: "bg-slate-100",
  },
  skeptical_analyst: {
    icon: ShieldQuestion,
    color: "text-amber-600",
    bgColor: "bg-amber-100",
  },
  constructive_analyst: {
    icon: Lightbulb,
    color: "text-green-600",
    bgColor: "bg-green-100",
  },
  historical_analyst: {
    icon: History,
    color: "text-blue-600",
    bgColor: "bg-blue-100",
  },
  quantitative_analyst: {
    icon: Calculator,
    color: "text-purple-600",
    bgColor: "bg-purple-100",
  },
};

// Default agent order
const DEFAULT_AGENTS: AgentProgressState[] = [
  { agentId: "base_analyst", agentName: "Base Analyst", status: "pending" },
  { agentId: "skeptical_analyst", agentName: "Skeptical Analyst", status: "pending" },
  { agentId: "constructive_analyst", agentName: "Constructive Analyst", status: "pending" },
  { agentId: "historical_analyst", agentName: "Historical Analyst", status: "pending" },
  { agentId: "quantitative_analyst", agentName: "Quantitative Analyst", status: "pending" },
];

// ============================================================
// Helper Components
// ============================================================

function StatusIndicator({ status, estimate }: { status: AgentStatus; estimate?: number }) {
  switch (status) {
    case "pending":
      return (
        <div className="flex items-center justify-center w-8 h-8">
          <Circle className="h-5 w-5 text-muted-foreground" />
        </div>
      );
    case "running":
      return (
        <div className="flex items-center justify-center w-8 h-8">
          <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
        </div>
      );
    case "completed":
      return (
        <div className="flex flex-col items-center">
          <CheckCircle2 className="h-5 w-5 text-green-500" />
          {estimate !== undefined && (
            <span className="text-xs font-semibold text-green-600 mt-0.5">
              {formatProbability(estimate)}
            </span>
          )}
        </div>
      );
    case "failed":
      return (
        <div className="flex items-center justify-center w-8 h-8">
          <XCircle className="h-5 w-5 text-red-500" />
        </div>
      );
  }
}

function AgentSlot({ agent }: { agent: AgentProgressState }) {
  const config = AGENT_CONFIG[agent.agentId];
  const Icon = config.icon;

  const isActive = agent.status === "running";
  const isComplete = agent.status === "completed";
  const isFailed = agent.status === "failed";

  return (
    <div
      className={cn(
        "flex flex-col items-center p-3 rounded-lg transition-all duration-300 min-w-[100px]",
        isActive && "bg-blue-50 ring-2 ring-blue-200 scale-105",
        isComplete && "bg-green-50",
        isFailed && "bg-red-50",
        !isActive && !isComplete && !isFailed && "bg-muted/50"
      )}
    >
      {/* Agent Icon */}
      <div
        className={cn(
          "p-2 rounded-full mb-2 transition-colors",
          isActive ? "bg-blue-100" : config.bgColor
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 transition-colors",
            isActive ? "text-blue-600" : config.color
          )}
        />
      </div>

      {/* Agent Name */}
      <span
        className={cn(
          "text-xs font-medium text-center leading-tight mb-2",
          isActive && "text-blue-700",
          isComplete && "text-green-700",
          isFailed && "text-red-700",
          !isActive && !isComplete && !isFailed && "text-muted-foreground"
        )}
      >
        {agent.agentName.replace(" Analyst", "")}
      </span>

      {/* Status Indicator */}
      <StatusIndicator status={agent.status} estimate={agent.estimate} />
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function SwarmProgress({
  agentStatuses = DEFAULT_AGENTS,
  overallStatus,
}: SwarmProgressProps) {
  // Merge provided statuses with defaults
  const agents = DEFAULT_AGENTS.map((defaultAgent) => {
    const providedAgent = agentStatuses.find(
      (a) => a.agentId === defaultAgent.agentId
    );
    return providedAgent || defaultAgent;
  });

  // Calculate progress
  const completedCount = agents.filter(
    (a) => a.status === "completed" || a.status === "failed"
  ).length;
  const runningCount = agents.filter((a) => a.status === "running").length;
  const successCount = agents.filter((a) => a.status === "completed").length;
  const failedCount = agents.filter((a) => a.status === "failed").length;

  const progressPercent = (completedCount / agents.length) * 100;

  // Determine overall status text
  let statusText = overallStatus;
  if (!statusText) {
    if (runningCount > 0) {
      statusText = `Running ${runningCount} agent${runningCount > 1 ? "s" : ""} in parallel...`;
    } else if (completedCount === agents.length) {
      statusText = `All agents complete (${successCount} succeeded, ${failedCount} failed)`;
    } else if (completedCount > 0) {
      statusText = `${completedCount}/${agents.length} agents complete`;
    } else {
      statusText = "Preparing estimation swarm...";
    }
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4" />
          Estimation Swarm
        </CardTitle>
        <CardDescription>{statusText}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Agent Slots Row */}
        <div className="flex flex-wrap justify-center gap-2 md:gap-4">
          {agents.map((agent) => (
            <AgentSlot key={agent.agentId} agent={agent} />
          ))}
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">
              {completedCount}/{agents.length} complete
            </span>
          </div>
          <Progress value={progressPercent} className="h-2" />
        </div>

        {/* Success/Failure Summary */}
        {completedCount > 0 && (
          <div className="flex items-center justify-center gap-6 text-sm">
            {successCount > 0 && (
              <div className="flex items-center gap-1.5 text-green-600">
                <CheckCircle2 className="h-4 w-4" />
                <span>{successCount} succeeded</span>
              </div>
            )}
            {failedCount > 0 && (
              <div className="flex items-center gap-1.5 text-red-500">
                <XCircle className="h-4 w-4" />
                <span>{failedCount} failed</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// Utility function to parse progress messages
// ============================================================

export function parseSwarmProgressMessage(
  message: string
): Partial<AgentProgressState> | null {
  // Parse messages like "Base Analyst: 62%"
  const completedMatch = message.match(/^(.+?):\s*(\d+(?:\.\d+)?)\s*%$/);
  if (completedMatch) {
    const agentName = completedMatch[1].trim();
    const estimate = parseFloat(completedMatch[2]) / 100;

    const agentIdMap: Record<string, AgentPersonaId> = {
      "Base Analyst": "base_analyst",
      "Skeptical Analyst": "skeptical_analyst",
      "Constructive Analyst": "constructive_analyst",
      "Historical Analyst": "historical_analyst",
      "Quantitative Analyst": "quantitative_analyst",
    };

    const agentId = agentIdMap[agentName];
    if (agentId) {
      return {
        agentId,
        agentName,
        status: "completed",
        estimate,
      };
    }
  }

  // Parse messages like "Base Analyst: FAILED"
  const failedMatch = message.match(/^(.+?):\s*FAILED$/);
  if (failedMatch) {
    const agentName = failedMatch[1].trim();

    const agentIdMap: Record<string, AgentPersonaId> = {
      "Base Analyst": "base_analyst",
      "Skeptical Analyst": "skeptical_analyst",
      "Constructive Analyst": "constructive_analyst",
      "Historical Analyst": "historical_analyst",
      "Quantitative Analyst": "quantitative_analyst",
    };

    const agentId = agentIdMap[agentName];
    if (agentId) {
      return {
        agentId,
        agentName,
        status: "failed",
      };
    }
  }

  return null;
}

export default SwarmProgress;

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
  Swords,
  Brain,
  Target,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  AgentPersonaId,
  Layer3Step,
  SteelManExchange,
  BayesianUpdate,
} from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export type RoundStatus = "pending" | "running" | "completed" | "failed";

export interface Round2Status {
  devilsAdvocate: RoundStatus;
  preMortem: RoundStatus;
}

export interface DebateProgressProps {
  currentRound: 1 | 2 | 3 | null;
  currentStep?: Layer3Step;
  round1Exchanges?: SteelManExchange[];
  round2Status?: Round2Status;
  round3Updates?: BayesianUpdate[];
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
    shortName: string;
  }
> = {
  base_analyst: {
    icon: Scale,
    color: "text-slate-600",
    bgColor: "bg-slate-100",
    shortName: "Base",
  },
  skeptical_analyst: {
    icon: ShieldQuestion,
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    shortName: "Skeptical",
  },
  constructive_analyst: {
    icon: Lightbulb,
    color: "text-green-600",
    bgColor: "bg-green-100",
    shortName: "Constructive",
  },
  historical_analyst: {
    icon: History,
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    shortName: "Historical",
  },
  quantitative_analyst: {
    icon: Calculator,
    color: "text-purple-600",
    bgColor: "bg-purple-100",
    shortName: "Quantitative",
  },
};

const DEFAULT_AGENTS: AgentPersonaId[] = [
  "base_analyst",
  "skeptical_analyst",
  "constructive_analyst",
  "historical_analyst",
  "quantitative_analyst",
];

// ============================================================
// Helper Components
// ============================================================

function StatusIcon({ status }: { status: RoundStatus }) {
  switch (status) {
    case "pending":
      return <Circle className="h-4 w-4 text-muted-foreground" />;
    case "running":
      return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
    case "completed":
      return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    case "failed":
      return <XCircle className="h-4 w-4 text-red-500" />;
  }
}

function AgentStatusDot({
  agentId,
  status,
  isActive,
}: {
  agentId: AgentPersonaId;
  status: RoundStatus;
  isActive: boolean;
}) {
  const config = AGENT_CONFIG[agentId];
  const Icon = config.icon;

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1 p-2 rounded-lg transition-all duration-300",
        isActive && "bg-blue-50 ring-2 ring-blue-200 scale-105",
        status === "completed" && !isActive && "bg-green-50",
        status === "failed" && "bg-red-50",
        status === "pending" && !isActive && "bg-muted/50"
      )}
    >
      <div
        className={cn(
          "p-1.5 rounded-full transition-colors",
          isActive ? "bg-blue-100" : config.bgColor
        )}
      >
        <Icon
          className={cn(
            "h-3 w-3 transition-colors",
            isActive ? "text-blue-600" : config.color
          )}
        />
      </div>
      <span className="text-[10px] font-medium text-muted-foreground">
        {config.shortName}
      </span>
      <StatusIcon status={status} />
    </div>
  );
}

function RoundHeader({
  roundNumber,
  title,
  icon: Icon,
  status,
  description,
}: {
  roundNumber: number;
  title: string;
  icon: typeof Swords;
  status: RoundStatus;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex items-center justify-center w-8 h-8 rounded-full",
            status === "running" && "bg-blue-100",
            status === "completed" && "bg-green-100",
            status === "failed" && "bg-red-100",
            status === "pending" && "bg-muted"
          )}
        >
          <Icon
            className={cn(
              "h-4 w-4",
              status === "running" && "text-blue-600",
              status === "completed" && "text-green-600",
              status === "failed" && "text-red-600",
              status === "pending" && "text-muted-foreground"
            )}
          />
        </div>
        <div>
          <h4 className="text-sm font-medium">
            Round {roundNumber}: {title}
          </h4>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      <StatusIcon status={status} />
    </div>
  );
}

// ============================================================
// Round Components
// ============================================================

function Round1Progress({
  status,
  exchanges,
  currentAgentId,
}: {
  status: RoundStatus;
  exchanges: SteelManExchange[];
  currentAgentId?: AgentPersonaId;
}) {
  const completedAgents = new Set(exchanges.map((e) => e.agentId));

  const getAgentStatus = (agentId: AgentPersonaId): RoundStatus => {
    if (completedAgents.has(agentId)) return "completed";
    if (agentId === currentAgentId) return "running";
    return "pending";
  };

  return (
    <div className="space-y-3">
      <RoundHeader
        roundNumber={1}
        title="Steel-Manning"
        icon={Swords}
        status={status}
        description="Each agent defends opposing views"
      />
      <div className="flex justify-center gap-1 flex-wrap">
        {DEFAULT_AGENTS.map((agentId) => (
          <AgentStatusDot
            key={agentId}
            agentId={agentId}
            status={getAgentStatus(agentId)}
            isActive={agentId === currentAgentId}
          />
        ))}
      </div>
      {exchanges.length > 0 && (
        <div className="text-xs text-center text-muted-foreground">
          {exchanges.length}/5 exchanges complete
        </div>
      )}
    </div>
  );
}

function Round2Progress({
  status,
  round2Status,
}: {
  status: RoundStatus;
  round2Status?: Round2Status;
}) {
  const devilStatus = round2Status?.devilsAdvocate || "pending";
  const premortemStatus = round2Status?.preMortem || "pending";

  return (
    <div className="space-y-3">
      <RoundHeader
        roundNumber={2}
        title="Adversarial Injection"
        icon={AlertTriangle}
        status={status}
        description="Stress-testing the consensus"
      />
      <div className="grid grid-cols-2 gap-3">
        {/* Devil's Advocate */}
        <div
          className={cn(
            "p-3 rounded-lg border transition-colors",
            devilStatus === "running" && "bg-blue-50 border-blue-200",
            devilStatus === "completed" && "bg-green-50 border-green-200",
            devilStatus === "failed" && "bg-red-50 border-red-200",
            devilStatus === "pending" && "bg-muted/50"
          )}
        >
          <div className="flex items-center gap-2 mb-1">
            <Target className="h-4 w-4 text-red-500" />
            <span className="text-xs font-medium">Devil&apos;s Advocate</span>
          </div>
          <div className="flex items-center gap-1">
            <StatusIcon status={devilStatus} />
            <span className="text-[10px] text-muted-foreground">
              {devilStatus === "running"
                ? "Attacking consensus..."
                : devilStatus === "completed"
                  ? "Complete"
                  : devilStatus === "failed"
                    ? "Failed"
                    : "Waiting..."}
            </span>
          </div>
        </div>

        {/* Pre-Mortem */}
        <div
          className={cn(
            "p-3 rounded-lg border transition-colors",
            premortemStatus === "running" && "bg-blue-50 border-blue-200",
            premortemStatus === "completed" && "bg-green-50 border-green-200",
            premortemStatus === "failed" && "bg-red-50 border-red-200",
            premortemStatus === "pending" && "bg-muted/50"
          )}
        >
          <div className="flex items-center gap-2 mb-1">
            <Brain className="h-4 w-4 text-orange-500" />
            <span className="text-xs font-medium">Pre-Mortem</span>
          </div>
          <div className="flex items-center gap-1">
            <StatusIcon status={premortemStatus} />
            <span className="text-[10px] text-muted-foreground">
              {premortemStatus === "running"
                ? "Analyzing failure modes..."
                : premortemStatus === "completed"
                  ? "Complete"
                  : premortemStatus === "failed"
                    ? "Failed"
                    : "Waiting..."}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Round3Progress({
  status,
  updates,
  currentAgentId,
}: {
  status: RoundStatus;
  updates: BayesianUpdate[];
  currentAgentId?: AgentPersonaId;
}) {
  const completedAgents = new Set(updates.map((u) => u.agentId));

  const getAgentStatus = (agentId: AgentPersonaId): RoundStatus => {
    if (completedAgents.has(agentId)) return "completed";
    if (agentId === currentAgentId) return "running";
    return "pending";
  };

  return (
    <div className="space-y-3">
      <RoundHeader
        roundNumber={3}
        title="Bayesian Update"
        icon={Brain}
        status={status}
        description="Final estimate adjustments"
      />
      <div className="flex justify-center gap-1 flex-wrap">
        {DEFAULT_AGENTS.map((agentId) => (
          <AgentStatusDot
            key={agentId}
            agentId={agentId}
            status={getAgentStatus(agentId)}
            isActive={agentId === currentAgentId}
          />
        ))}
      </div>
      {updates.length > 0 && (
        <div className="text-xs text-center text-muted-foreground">
          {updates.length}/5 updates complete
        </div>
      )}
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function DebateProgress({
  currentRound,
  currentStep,
  round1Exchanges = [],
  round2Status,
  round3Updates = [],
  overallStatus,
}: DebateProgressProps) {
  // Determine round statuses
  const getRoundStatus = (round: 1 | 2 | 3): RoundStatus => {
    if (!currentRound) return "pending";
    if (round < currentRound) return "completed";
    if (round > currentRound) return "pending";
    return "running";
  };

  // Extract current agent from step detail
  const getCurrentAgent = (): AgentPersonaId | undefined => {
    if (
      currentStep === "round1_agent" ||
      currentStep === "round3_agent"
    ) {
      // Would need to pass detail from progress callback to determine which agent
      return undefined;
    }
    return undefined;
  };

  // Calculate overall progress
  const calculateProgress = (): number => {
    if (!currentRound) return 0;

    let progress = 0;

    // Round 1: 33% of total, each agent is ~6.6%
    if (currentRound > 1) {
      progress += 33;
    } else if (currentRound === 1) {
      progress += (round1Exchanges.length / 5) * 33;
    }

    // Round 2: 33% of total
    if (currentRound > 2) {
      progress += 33;
    } else if (currentRound === 2) {
      const r2Complete =
        (round2Status?.devilsAdvocate === "completed" ? 1 : 0) +
        (round2Status?.preMortem === "completed" ? 1 : 0);
      progress += (r2Complete / 2) * 33;
    }

    // Round 3: 34% of total
    if (currentRound === 3) {
      progress += (round3Updates.length / 5) * 34;
    }

    return Math.min(100, progress);
  };

  // Determine status text
  let statusText = overallStatus;
  if (!statusText) {
    if (!currentRound) {
      statusText = "Preparing adversarial debate...";
    } else if (currentRound === 1) {
      statusText = `Round 1: Steel-manning in progress (${round1Exchanges.length}/5)...`;
    } else if (currentRound === 2) {
      statusText = "Round 2: Adversarial injection in progress...";
    } else if (currentRound === 3) {
      statusText = `Round 3: Bayesian updates in progress (${round3Updates.length}/5)...`;
    }
  }

  const progressPercent = calculateProgress();
  const currentAgentId = getCurrentAgent();

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Swords className="h-4 w-4" />
          Adversarial Debate
        </CardTitle>
        <CardDescription>{statusText}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Round 1: Steel-Manning */}
        <Round1Progress
          status={getRoundStatus(1)}
          exchanges={round1Exchanges}
          currentAgentId={currentRound === 1 ? currentAgentId : undefined}
        />

        {/* Divider */}
        <div className="border-t" />

        {/* Round 2: Adversarial Injection */}
        <Round2Progress status={getRoundStatus(2)} round2Status={round2Status} />

        {/* Divider */}
        <div className="border-t" />

        {/* Round 3: Bayesian Update */}
        <Round3Progress
          status={getRoundStatus(3)}
          updates={round3Updates}
          currentAgentId={currentRound === 3 ? currentAgentId : undefined}
        />

        {/* Overall Progress Bar */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Overall Progress</span>
            <span className="font-medium">{Math.round(progressPercent)}%</span>
          </div>
          <Progress value={progressPercent} className="h-2" />
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Utility function to parse progress messages
// ============================================================

export function parseDebateProgressMessage(
  message: string
): { round: 1 | 2 | 3; detail?: string } | null {
  // Parse round indicators
  if (message.includes("Round 1") || message.includes("Steel-Man")) {
    return { round: 1, detail: message };
  }
  if (
    message.includes("Round 2") ||
    message.includes("Devil") ||
    message.includes("Pre-Mortem")
  ) {
    return { round: 2, detail: message };
  }
  if (message.includes("Round 3") || message.includes("Bayesian")) {
    return { round: 3, detail: message };
  }

  return null;
}

export default DebateProgress;

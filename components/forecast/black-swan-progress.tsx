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
  Loader2,
  CheckCircle2,
  Circle,
  Zap,
  Search,
  BookOpen,
  Target,
  GitBranch,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Layer4Step } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export type PhaseStatus = "pending" | "running" | "completed";

export interface BlackSwanProgressProps {
  currentStep?: Layer4Step;
  scenariosGenerated: number;
  searchesCompleted: number;
  totalSearches: number;
  researchRounds: number;
  currentSearch?: string;
  overallStatus?: string;
}

// ============================================================
// Phase Configuration
// ============================================================

interface PhaseConfig {
  id: string;
  name: string;
  description: string;
  icon: typeof Zap;
  steps: Layer4Step[];
}

const PHASES: PhaseConfig[] = [
  {
    id: "scenario_gen",
    name: "Scenario Generation",
    description: "Generating black swan scenarios across risk categories",
    icon: Zap,
    steps: ["blackswan_start", "scenario_generation"],
  },
  {
    id: "research_planning",
    name: "Research Planning",
    description: "Planning targeted searches for historical precedents",
    icon: BookOpen,
    steps: ["research_planning"],
  },
  {
    id: "research_execution",
    name: "Historical Research",
    description: "Searching for black swan events and expert analyses",
    icon: Search,
    steps: ["research_batch", "research_search"],
  },
  {
    id: "gap_evaluation",
    name: "Gap Evaluation",
    description: "Evaluating research coverage and filling gaps",
    icon: Target,
    steps: ["gap_evaluation", "gap_filling"],
  },
  {
    id: "tail_risk",
    name: "Tail Risk Assessment",
    description: "Assigning probabilities and impacts to scenarios",
    icon: Shield,
    steps: ["tail_risk_assessment"],
  },
  {
    id: "cascade_analysis",
    name: "Cascade Analysis",
    description: "Tracing second-order effects and chain reactions",
    icon: GitBranch,
    steps: ["cascade_analysis", "integration_prep", "layer4_complete"],
  },
];

// ============================================================
// Helper Components
// ============================================================

function StatusIcon({ status }: { status: PhaseStatus }) {
  switch (status) {
    case "pending":
      return <Circle className="h-4 w-4 text-muted-foreground" />;
    case "running":
      return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
    case "completed":
      return <CheckCircle2 className="h-4 w-4 text-green-500" />;
  }
}

function PhaseItem({
  phase,
  status,
  detail,
}: {
  phase: PhaseConfig;
  status: PhaseStatus;
  detail?: string;
}) {
  const Icon = phase.icon;

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-3 rounded-lg transition-all duration-300",
        status === "running" && "bg-blue-50 border border-blue-200",
        status === "completed" && "bg-green-50/50",
        status === "pending" && "bg-muted/30"
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center w-8 h-8 rounded-full shrink-0",
          status === "running" && "bg-blue-100",
          status === "completed" && "bg-green-100",
          status === "pending" && "bg-muted"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4",
            status === "running" && "text-blue-600",
            status === "completed" && "text-green-600",
            status === "pending" && "text-muted-foreground"
          )}
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium">{phase.name}</h4>
          <StatusIcon status={status} />
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {status === "running" && detail ? detail : phase.description}
        </p>
      </div>
    </div>
  );
}

function ResearchProgress({
  searchesCompleted,
  totalSearches,
  currentSearch,
  researchRounds,
}: {
  searchesCompleted: number;
  totalSearches: number;
  currentSearch?: string;
  researchRounds: number;
}) {
  const progressPercent = totalSearches > 0
    ? (searchesCompleted / totalSearches) * 100
    : 0;

  return (
    <div className="space-y-2 pl-11">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          Round {researchRounds}: {searchesCompleted}/{totalSearches} searches
        </span>
        <span className="font-medium">{Math.round(progressPercent)}%</span>
      </div>
      <Progress value={progressPercent} className="h-1.5" />
      {currentSearch && (
        <p className="text-xs text-muted-foreground truncate">
          {currentSearch}
        </p>
      )}
    </div>
  );
}

function ScenarioCounter({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <div className="pl-11 text-xs text-muted-foreground">
      {count} scenarios generated
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function BlackSwanProgress({
  currentStep,
  scenariosGenerated,
  searchesCompleted,
  totalSearches,
  researchRounds,
  currentSearch,
  overallStatus,
}: BlackSwanProgressProps) {
  // Determine phase status based on current step
  const getPhaseStatus = (phase: PhaseConfig): PhaseStatus => {
    if (!currentStep) return "pending";

    // Find which phase the current step belongs to
    const currentPhaseIndex = PHASES.findIndex((p) =>
      p.steps.includes(currentStep)
    );
    const thisPhaseIndex = PHASES.indexOf(phase);

    if (thisPhaseIndex < currentPhaseIndex) return "completed";
    if (thisPhaseIndex > currentPhaseIndex) return "pending";
    return "running";
  };

  // Get detail for current phase
  const getPhaseDetail = (phase: PhaseConfig): string | undefined => {
    if (getPhaseStatus(phase) !== "running") return undefined;

    if (phase.id === "research_execution" && currentSearch) {
      return `Searching: ${currentSearch}`;
    }
    if (phase.id === "scenario_gen" && scenariosGenerated > 0) {
      return `${scenariosGenerated} scenarios generated`;
    }

    return undefined;
  };

  // Calculate overall progress
  const calculateProgress = (): number => {
    if (!currentStep) return 0;
    if (currentStep === "layer4_complete") return 100;

    const currentPhaseIndex = PHASES.findIndex((p) =>
      p.steps.includes(currentStep)
    );

    // Base progress from completed phases
    const phaseProgress = (currentPhaseIndex / PHASES.length) * 100;

    // Add partial progress for research phase
    if (currentStep === "research_search" || currentStep === "research_batch") {
      const searchProgress = totalSearches > 0
        ? (searchesCompleted / totalSearches) * (100 / PHASES.length)
        : 0;
      return Math.min(100, phaseProgress + searchProgress * 0.5);
    }

    return Math.min(100, phaseProgress + (100 / PHASES.length) * 0.5);
  };

  // Determine status text
  let statusText = overallStatus;
  if (!statusText) {
    if (!currentStep) {
      statusText = "Preparing black swan detection...";
    } else if (currentStep === "layer4_complete") {
      statusText = "Black swan detection complete";
    } else {
      const currentPhase = PHASES.find((p) => p.steps.includes(currentStep));
      statusText = currentPhase?.description || "Processing...";
    }
  }

  const progressPercent = calculateProgress();
  const isResearchPhase = currentStep === "research_search" || currentStep === "research_batch";

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Zap className="h-4 w-4" />
          Black Swan Detection
        </CardTitle>
        <CardDescription>{statusText}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Phase List */}
        {PHASES.map((phase, index) => (
          <div key={phase.id}>
            <PhaseItem
              phase={phase}
              status={getPhaseStatus(phase)}
              detail={getPhaseDetail(phase)}
            />

            {/* Show scenario counter after scenario generation */}
            {phase.id === "scenario_gen" && getPhaseStatus(phase) === "completed" && (
              <ScenarioCounter count={scenariosGenerated} />
            )}

            {/* Show research progress during research phase */}
            {phase.id === "research_execution" && isResearchPhase && (
              <ResearchProgress
                searchesCompleted={searchesCompleted}
                totalSearches={totalSearches}
                currentSearch={currentSearch}
                researchRounds={researchRounds}
              />
            )}

            {/* Connector line between phases */}
            {index < PHASES.length - 1 && (
              <div className="ml-[19px] h-2 border-l-2 border-dashed border-muted-foreground/30" />
            )}
          </div>
        ))}

        {/* Overall Progress Bar */}
        <div className="space-y-2 pt-4 border-t">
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

export function parseBlackSwanProgressMessage(
  message: string
): { phase: string; detail?: string } | null {
  if (message.includes("scenario")) {
    return { phase: "scenario_gen", detail: message };
  }
  if (message.includes("planning") || message.includes("Planning")) {
    return { phase: "research_planning", detail: message };
  }
  if (message.includes("search") || message.includes("Search")) {
    return { phase: "research_execution", detail: message };
  }
  if (message.includes("gap") || message.includes("Gap")) {
    return { phase: "gap_evaluation", detail: message };
  }
  if (message.includes("risk") || message.includes("Risk")) {
    return { phase: "tail_risk", detail: message };
  }
  if (message.includes("cascade") || message.includes("Cascade")) {
    return { phase: "cascade_analysis", detail: message };
  }

  return null;
}

export default BlackSwanProgress;

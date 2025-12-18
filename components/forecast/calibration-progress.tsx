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
  Calculator,
  Thermometer,
  TrendingUp,
  BarChart3,
  AlertTriangle,
  LineChart,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Layer5Step } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export type PhaseStatus = "pending" | "running" | "completed";

export interface CalibrationProgressProps {
  currentStep?: Layer5Step;
  stepsCompleted: string[];
  overallStatus?: string;
}

// ============================================================
// Phase Configuration
// ============================================================

interface PhaseConfig {
  id: string;
  name: string;
  description: string;
  icon: typeof Calculator;
  steps: Layer5Step[];
}

const PHASES: PhaseConfig[] = [
  {
    id: "aggregation",
    name: "Median Aggregation",
    description: "Combining agent estimates using robust median",
    icon: Calculator,
    steps: ["calibration_start", "median_aggregation"],
  },
  {
    id: "temperature",
    name: "Temperature Scaling",
    description: "Applying calibration shrinkage toward 50%",
    icon: Thermometer,
    steps: ["temperature_scaling"],
  },
  {
    id: "extremization",
    name: "Extremization",
    description: "Adjusting based on agent convergence",
    icon: TrendingUp,
    steps: ["extremization"],
  },
  {
    id: "confidence",
    name: "Confidence Intervals",
    description: "Generating CI50/CI90 from agent disagreement",
    icon: BarChart3,
    steps: ["confidence_intervals"],
  },
  {
    id: "tail",
    name: "Tail Integration",
    description: "Incorporating black swan risk adjustments",
    icon: AlertTriangle,
    steps: ["tail_integration"],
  },
  {
    id: "distribution",
    name: "Distribution Curve",
    description: "Fitting beta distribution for visualization",
    icon: LineChart,
    steps: ["distribution_curve"],
  },
  {
    id: "synthesis",
    name: "Calibration Synthesis",
    description: "Generating methodology summary",
    icon: FileText,
    steps: ["synthesis", "layer5_complete"],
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
      return <Loader2 className="h-4 w-4 text-purple-500 animate-spin" />;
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
        status === "running" && "bg-purple-50 border border-purple-200",
        status === "completed" && "bg-green-50/50",
        status === "pending" && "bg-muted/30"
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center w-8 h-8 rounded-full shrink-0",
          status === "running" && "bg-purple-100",
          status === "completed" && "bg-green-100",
          status === "pending" && "bg-muted"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4",
            status === "running" && "text-purple-600",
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

// ============================================================
// Main Component
// ============================================================

export function CalibrationProgress({
  currentStep,
  stepsCompleted,
  overallStatus,
}: CalibrationProgressProps) {
  // Determine phase status based on current step and completed steps
  const getPhaseStatus = (phase: PhaseConfig): PhaseStatus => {
    // Check if any step in this phase is completed
    const anyCompleted = phase.steps.some(step => stepsCompleted.includes(step));

    // Check if current step is in this phase
    const isCurrent = currentStep && phase.steps.includes(currentStep);

    if (isCurrent) return "running";

    // If all steps for this phase are completed
    if (anyCompleted && !isCurrent) {
      // Check if there's a later phase that's running or completed
      const thisPhaseIndex = PHASES.indexOf(phase);
      const laterPhaseActive = PHASES.slice(thisPhaseIndex + 1).some(p =>
        p.steps.some(s => stepsCompleted.includes(s)) ||
        (currentStep && p.steps.includes(currentStep))
      );
      if (laterPhaseActive) return "completed";
    }

    // Check if all steps in this phase are in stepsCompleted
    const allCompleted = phase.steps.every(step => stepsCompleted.includes(step));
    if (allCompleted) return "completed";

    if (anyCompleted) return "completed";

    return "pending";
  };

  // Calculate overall progress
  const calculateProgress = (): number => {
    if (!currentStep) return 0;
    if (currentStep === "layer5_complete") return 100;

    const currentPhaseIndex = PHASES.findIndex((p) =>
      p.steps.includes(currentStep)
    );

    if (currentPhaseIndex === -1) return 0;

    // Base progress from completed phases
    const phaseProgress = (currentPhaseIndex / PHASES.length) * 100;

    // Add partial progress for current phase
    return Math.min(100, phaseProgress + (100 / PHASES.length) * 0.5);
  };

  // Determine status text
  let statusText = overallStatus;
  if (!statusText) {
    if (!currentStep) {
      statusText = "Preparing calibration...";
    } else if (currentStep === "layer5_complete") {
      statusText = "Calibration complete";
    } else {
      const currentPhase = PHASES.find((p) => p.steps.includes(currentStep));
      statusText = currentPhase?.description || "Processing...";
    }
  }

  const progressPercent = calculateProgress();
  const completedCount = PHASES.filter(p => getPhaseStatus(p) === "completed").length;

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Calculator className="h-4 w-4" />
          Calibration & Distribution Synthesis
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
            />

            {/* Connector line between phases */}
            {index < PHASES.length - 1 && (
              <div className="ml-[19px] h-2 border-l-2 border-dashed border-muted-foreground/30" />
            )}
          </div>
        ))}

        {/* Overall Progress Bar */}
        <div className="space-y-2 pt-4 border-t">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Steps Completed: {completedCount}/{PHASES.length}
            </span>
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

export function parseCalibrationProgressMessage(
  message: string
): { phase: string; detail?: string } | null {
  if (message.includes("aggregat") || message.includes("median")) {
    return { phase: "aggregation", detail: message };
  }
  if (message.includes("temperature") || message.includes("scaling")) {
    return { phase: "temperature", detail: message };
  }
  if (message.includes("extremiz")) {
    return { phase: "extremization", detail: message };
  }
  if (message.includes("confidence") || message.includes("interval")) {
    return { phase: "confidence", detail: message };
  }
  if (message.includes("tail") || message.includes("black swan")) {
    return { phase: "tail", detail: message };
  }
  if (message.includes("distribution") || message.includes("curve") || message.includes("beta")) {
    return { phase: "distribution", detail: message };
  }
  if (message.includes("synthesis") || message.includes("summary")) {
    return { phase: "synthesis", detail: message };
  }

  return null;
}

export default CalibrationProgress;

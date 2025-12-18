"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  CheckCircle2,
  Circle,
  Loader2,
  AlertCircle,
  FileQuestion,
  Network,
  ListChecks,
  BookOpen,
  Scale,
  Target,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ResearchStep {
  id: string;
  name: string;
  icon: React.ReactNode;
  status: "pending" | "running" | "completed" | "failed";
  detail?: string;
}

interface ResearchProgressProps {
  currentStep?: string;
  currentDetail?: string;
  className?: string;
}

const LAYER1_STEPS: Omit<ResearchStep, "status" | "detail">[] = [
  { id: "parsing", name: "Question Parsing", icon: <FileQuestion className="h-4 w-4" /> },
  { id: "decomposition", name: "Fermi Decomposition", icon: <Network className="h-4 w-4" /> },
  { id: "research_planning", name: "Research Planning", icon: <ListChecks className="h-4 w-4" /> },
  { id: "research_search", name: "Web Research", icon: <BookOpen className="h-4 w-4" /> },
  { id: "gap_evaluation", name: "Gap Evaluation", icon: <Scale className="h-4 w-4" /> },
  { id: "base_rate_synthesis", name: "Base Rate Synthesis", icon: <Target className="h-4 w-4" /> },
];

// Map research_round and layer1_complete to their display steps
function mapStepId(stepId: string): string {
  if (stepId === "research_round") return "research_search";
  if (stepId === "layer1_complete") return "base_rate_synthesis";
  return stepId;
}

export function ResearchProgress({
  currentStep,
  currentDetail,
  className,
}: ResearchProgressProps) {
  const mappedCurrentStep = currentStep ? mapStepId(currentStep) : undefined;
  const currentIndex = LAYER1_STEPS.findIndex((s) => s.id === mappedCurrentStep);

  const steps: ResearchStep[] = LAYER1_STEPS.map((step, index) => {
    let status: ResearchStep["status"] = "pending";
    let detail: string | undefined;

    if (currentIndex === -1) {
      // No current step - all pending
      status = "pending";
    } else if (index < currentIndex) {
      status = "completed";
    } else if (index === currentIndex) {
      status = "running";
      detail = currentDetail;
    }

    return {
      ...step,
      status,
      detail,
    };
  });

  const completedCount = steps.filter((s) => s.status === "completed").length;
  const isRunning = steps.some((s) => s.status === "running");
  const progressPercent = isRunning
    ? ((completedCount + 0.5) / steps.length) * 100
    : (completedCount / steps.length) * 100;

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Search className="h-4 w-4" />
          Layer 1: Decomposition Progress
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={progressPercent} className="h-2" />

        <div className="space-y-1">
          {steps.map((step) => (
            <div
              key={step.id}
              className={cn(
                "flex items-center gap-3 py-2 px-3 rounded-lg transition-colors",
                step.status === "running" && "bg-primary/5",
                step.status === "completed" && "text-muted-foreground"
              )}
            >
              <StepIcon status={step.status} icon={step.icon} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{step.name}</div>
                {step.status === "running" && step.detail && (
                  <div className="text-xs text-muted-foreground truncate">
                    {step.detail}
                  </div>
                )}
              </div>
              {step.status === "completed" && (
                <Badge variant="secondary" className="text-xs">
                  Done
                </Badge>
              )}
              {step.status === "running" && (
                <Badge variant="default" className="text-xs animate-pulse">
                  Running
                </Badge>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function StepIcon({
  status,
  icon,
}: {
  status: ResearchStep["status"];
  icon: React.ReactNode;
}) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    case "running":
      return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
    case "failed":
      return <AlertCircle className="h-4 w-4 text-destructive" />;
    default:
      return <Circle className="h-4 w-4 text-muted-foreground/30" />;
  }
}

export default ResearchProgress;

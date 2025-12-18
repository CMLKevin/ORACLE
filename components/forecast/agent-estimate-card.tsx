"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Scale,
  ShieldQuestion,
  Lightbulb,
  History,
  Calculator,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Minus,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import { AnimatedPercentage } from "@/components/ui/animated-number";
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

interface SubQuestion {
  id: string;
  question: string;
}

interface AgentEstimateCardProps {
  estimate: AgentEstimate;
  baseRate: number;
  isOutlier: boolean;
  subQuestions?: SubQuestion[];
  isExpanded?: boolean;
  onToggleExpand?: () => void;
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
    borderColor: string;
    description: string;
  }
> = {
  base_analyst: {
    icon: Scale,
    color: "text-slate-600 dark:text-slate-400",
    bgColor: "bg-slate-50 dark:bg-slate-900/50",
    borderColor: "border-slate-200 dark:border-slate-700",
    description: "Balanced, neutral perspective",
  },
  skeptical_analyst: {
    icon: ShieldQuestion,
    color: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-50 dark:bg-amber-900/30",
    borderColor: "border-amber-200 dark:border-amber-800",
    description: "Emphasizes failure modes and regression to mean",
  },
  constructive_analyst: {
    icon: Lightbulb,
    color: "text-green-600 dark:text-green-400",
    bgColor: "bg-green-50 dark:bg-green-900/30",
    borderColor: "border-green-200 dark:border-green-800",
    description: "Focuses on mechanisms and pathways",
  },
  historical_analyst: {
    icon: History,
    color: "text-blue-600 dark:text-blue-400",
    bgColor: "bg-blue-50 dark:bg-blue-900/30",
    borderColor: "border-blue-200 dark:border-blue-800",
    description: "Heavy emphasis on base rates and patterns",
  },
  quantitative_analyst: {
    icon: Calculator,
    color: "text-purple-600 dark:text-purple-400",
    bgColor: "bg-purple-50 dark:bg-purple-900/30",
    borderColor: "border-purple-200 dark:border-purple-800",
    description: "Explicit probability models",
  },
};

// ============================================================
// Helper Components
// ============================================================

function DeltaIndicator({ delta }: { delta: number }) {
  const absDelta = Math.abs(delta);
  const formattedDelta = `${absDelta >= 0.01 ? (delta > 0 ? "+" : "") : ""}${(delta * 100).toFixed(0)}%`;

  if (Math.abs(delta) < 0.01) {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Minus className="h-3 w-3" />
        <span>Same as base</span>
      </span>
    );
  }

  if (delta > 0) {
    return (
      <span className="flex items-center gap-1 text-xs text-green-600">
        <ArrowUp className="h-3 w-3" />
        <span>{formattedDelta} from base</span>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1 text-xs text-red-600">
      <ArrowDown className="h-3 w-3" />
      <span>{formattedDelta} from base</span>
    </span>
  );
}

function ConfidenceBar({ confidence }: { confidence: number }) {
  const label =
    confidence >= 0.7 ? "High" : confidence >= 0.4 ? "Medium" : "Low";
  const colorClass =
    confidence >= 0.7
      ? "bg-green-500"
      : confidence >= 0.4
        ? "bg-amber-500"
        : "bg-red-500";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Confidence</span>
        <span className="text-xs font-medium">
          {label} ({formatProbability(confidence)})
        </span>
      </div>
      <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
        <div
          className={cn("h-full transition-all duration-300", colorClass)}
          style={{ width: `${confidence * 100}%` }}
        />
      </div>
    </div>
  );
}

function EstimateDisplay({
  estimate,
  delta,
  isLarge = false,
}: {
  estimate: number;
  delta: number;
  isLarge?: boolean;
}) {
  // Color based on probability value
  const colorClass =
    estimate < 0.33
      ? "text-red-500"
      : estimate < 0.67
        ? "text-amber-500"
        : "text-green-500";

  return (
    <div className="flex flex-col items-center">
      <div className={cn("font-bold", isLarge ? "text-4xl" : "text-2xl", colorClass)}>
        <AnimatedPercentage
          value={estimate * 100}
          decimals={0}
          isDecimal={false}
        />
      </div>
      <DeltaIndicator delta={delta} />
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function AgentEstimateCard({
  estimate,
  baseRate,
  isOutlier,
  subQuestions = [],
  isExpanded = false,
  onToggleExpand,
}: AgentEstimateCardProps) {
  const [localExpanded, setLocalExpanded] = useState(isExpanded);
  const expanded = onToggleExpand ? isExpanded : localExpanded;
  const toggleExpand = onToggleExpand || (() => setLocalExpanded(!localExpanded));

  const config = AGENT_CONFIG[estimate.agentId];
  const Icon = config.icon;
  const delta = estimate.mainEstimate - baseRate;

  // Build sub-question estimates table data
  const subQuestionData = subQuestions
    .filter((sq) => estimate.subQuestionEstimates[sq.id] !== undefined)
    .map((sq) => ({
      id: sq.id,
      question: sq.question,
      estimate: estimate.subQuestionEstimates[sq.id],
    }));

  return (
    <Card
      className={cn(
        "transition-all duration-200",
        config.borderColor,
        isOutlier && "ring-2 ring-amber-400 ring-offset-2"
      )}
    >
      <CardHeader className={cn("pb-3", config.bgColor)}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className={cn("p-1.5 rounded-md", config.bgColor)}>
              <Icon className={cn("h-4 w-4", config.color)} />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">
                {estimate.agentName}
              </CardTitle>
              <p className="text-xs text-muted-foreground">{config.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isOutlier && (
              <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-300">
                <AlertTriangle className="h-3 w-3 mr-1" />
                Outlier
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {/* Main Estimate */}
        <div className="flex items-center justify-between">
          <EstimateDisplay estimate={estimate.mainEstimate} delta={delta} isLarge />
          <button
            onClick={toggleExpand}
            className="p-2.5 hover:bg-secondary rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={expanded ? "Collapse details" : "Expand details"}
          >
            {expanded ? (
              <ChevronUp className="h-5 w-5 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-5 w-5 text-muted-foreground" />
            )}
          </button>
        </div>

        {/* Confidence Bar */}
        <ConfidenceBar confidence={estimate.confidence} />

        {/* Expandable Details */}
        {expanded && (
          <div className="space-y-4 pt-2">
            <Separator />

            <Accordion type="multiple" defaultValue={["reasoning"]} className="w-full">
              {/* Reasoning */}
              <AccordionItem value="reasoning">
                <AccordionTrigger className="text-sm font-medium">
                  Reasoning
                </AccordionTrigger>
                <AccordionContent>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {estimate.reasoning}
                  </p>
                </AccordionContent>
              </AccordionItem>

              {/* Sub-Question Estimates */}
              {subQuestionData.length > 0 && (
                <AccordionItem value="sub-questions">
                  <AccordionTrigger className="text-sm font-medium">
                    Sub-Question Estimates ({subQuestionData.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-0 rounded-md overflow-hidden border">
                      {subQuestionData.map((sq, index) => (
                        <div
                          key={sq.id}
                          className={cn(
                            "flex items-center justify-between py-2.5 px-3",
                            index % 2 === 0 ? "bg-muted/30" : "bg-background"
                          )}
                        >
                          <span className="text-sm text-muted-foreground flex-1 pr-4 leading-relaxed">
                            {sq.question}
                          </span>
                          <span className="text-sm font-medium tabular-nums">
                            {formatProbability(sq.estimate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              )}

              {/* Key Uncertainties */}
              {estimate.keyUncertainties.length > 0 && (
                <AccordionItem value="uncertainties">
                  <AccordionTrigger className="text-sm font-medium">
                    Key Uncertainties ({estimate.keyUncertainties.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="list-disc list-inside space-y-1">
                      {estimate.keyUncertainties.map((uncertainty, i) => (
                        <li key={i} className="text-sm text-muted-foreground">
                          {uncertainty}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}

              {/* Would Update If */}
              {estimate.wouldUpdateIf.length > 0 && (
                <AccordionItem value="would-update">
                  <AccordionTrigger className="text-sm font-medium">
                    Would Update If ({estimate.wouldUpdateIf.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="list-disc list-inside space-y-1">
                      {estimate.wouldUpdateIf.map((condition, i) => (
                        <li key={i} className="text-sm text-muted-foreground">
                          {condition}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default AgentEstimateCard;

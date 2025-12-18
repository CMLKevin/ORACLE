"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Ban,
  Globe,
  DollarSign,
  Cpu,
  Cloud,
  Users,
  HelpCircle,
  AlertTriangle,
  Search,
  Zap,
  GitBranch,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import type { BlackSwanScenario, BlackSwanCategory } from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export interface BlackSwanScenarioCardProps {
  scenario: BlackSwanScenario;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  showRank?: number;
}

// ============================================================
// Category Configuration
// ============================================================

const CATEGORY_CONFIG: Record<
  BlackSwanCategory,
  {
    icon: typeof Globe;
    color: string;
    bgColor: string;
    borderColor: string;
    label: string;
  }
> = {
  geopolitical: {
    icon: Globe,
    color: "text-red-600",
    bgColor: "bg-red-50",
    borderColor: "border-red-200",
    label: "Geopolitical",
  },
  economic: {
    icon: DollarSign,
    color: "text-amber-600",
    bgColor: "bg-amber-50",
    borderColor: "border-amber-200",
    label: "Economic",
  },
  technological: {
    icon: Cpu,
    color: "text-blue-600",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-200",
    label: "Technological",
  },
  natural: {
    icon: Cloud,
    color: "text-green-600",
    bgColor: "bg-green-50",
    borderColor: "border-green-200",
    label: "Natural",
  },
  social: {
    icon: Users,
    color: "text-purple-600",
    bgColor: "bg-purple-50",
    borderColor: "border-purple-200",
    label: "Social",
  },
  other: {
    icon: HelpCircle,
    color: "text-slate-600",
    bgColor: "bg-slate-50",
    borderColor: "border-slate-200",
    label: "Other",
  },
};

const SOURCE_CONFIG: Record<
  string,
  { icon: typeof Zap; label: string; color: string }
> = {
  scenario_generation: {
    icon: Zap,
    label: "Generated",
    color: "text-blue-600",
  },
  web_research: {
    icon: Search,
    label: "Research",
    color: "text-green-600",
  },
  cascade_analysis: {
    icon: GitBranch,
    label: "Cascade",
    color: "text-purple-600",
  },
};

// ============================================================
// Helper Components
// ============================================================

function ImpactDirectionBadge({
  direction,
  magnitude,
}: {
  direction: string;
  magnitude: number;
}) {
  const magnitudePercent = Math.round(magnitude * 100);

  if (direction === "increase") {
    return (
      <Badge
        variant="outline"
        className="bg-green-50 text-green-700 border-green-300"
      >
        <ArrowUp className="h-3 w-3 mr-1" />
        +{magnitudePercent}pp
      </Badge>
    );
  }

  if (direction === "decrease") {
    return (
      <Badge
        variant="outline"
        className="bg-red-50 text-red-700 border-red-300"
      >
        <ArrowDown className="h-3 w-3 mr-1" />
        -{magnitudePercent}pp
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="bg-amber-50 text-amber-700 border-amber-300"
    >
      <Ban className="h-3 w-3 mr-1" />
      Invalidate
    </Badge>
  );
}

function ConfidenceBadge({ confidence }: { confidence: string }) {
  const colorMap: Record<string, string> = {
    very_low: "bg-red-100 text-red-700 border-red-300",
    low: "bg-amber-100 text-amber-700 border-amber-300",
    medium: "bg-green-100 text-green-700 border-green-300",
  };

  const labelMap: Record<string, string> = {
    very_low: "Very Low",
    low: "Low",
    medium: "Medium",
  };

  return (
    <Badge variant="outline" className={colorMap[confidence] || colorMap.very_low}>
      {labelMap[confidence] || "Unknown"} Confidence
    </Badge>
  );
}

function ProbabilityDisplay({ probability }: { probability: number }) {
  // Color based on probability (higher = more concerning for black swans)
  const colorClass =
    probability >= 0.1
      ? "text-red-600"
      : probability >= 0.05
        ? "text-amber-600"
        : "text-green-600";

  return (
    <div className="flex flex-col items-center">
      <div className={cn("text-2xl font-bold", colorClass)}>
        {formatProbability(probability)}
      </div>
      <span className="text-xs text-muted-foreground">Probability</span>
    </div>
  );
}

function ExpectedImpactDisplay({
  probability,
  magnitude,
}: {
  probability: number;
  magnitude: number;
}) {
  const expectedImpact = probability * magnitude;
  const impactPercent = (expectedImpact * 100).toFixed(1);

  // Color based on expected impact
  const colorClass =
    expectedImpact >= 0.02
      ? "text-red-600"
      : expectedImpact >= 0.01
        ? "text-amber-600"
        : "text-muted-foreground";

  return (
    <div className="flex flex-col items-center">
      <div className={cn("text-lg font-semibold", colorClass)}>
        {impactPercent}%
      </div>
      <span className="text-xs text-muted-foreground">Expected Impact</span>
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function BlackSwanScenarioCard({
  scenario,
  isExpanded = false,
  onToggleExpand,
  showRank,
}: BlackSwanScenarioCardProps) {
  const [localExpanded, setLocalExpanded] = useState(isExpanded);
  const expanded = onToggleExpand ? isExpanded : localExpanded;
  const toggleExpand = onToggleExpand || (() => setLocalExpanded(!localExpanded));

  const categoryConfig = CATEGORY_CONFIG[scenario.category] || CATEGORY_CONFIG.other;
  const sourceConfig = SOURCE_CONFIG[scenario.source] || SOURCE_CONFIG.scenario_generation;
  const CategoryIcon = categoryConfig.icon;
  const SourceIcon = sourceConfig.icon;

  const isHighImpact = scenario.probability * scenario.impactMagnitude >= 0.02;

  return (
    <Card
      className={cn(
        "transition-all duration-200",
        categoryConfig.borderColor,
        isHighImpact && "ring-2 ring-red-300 ring-offset-1"
      )}
    >
      <CardHeader className={cn("pb-3", categoryConfig.bgColor)}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            {/* Rank indicator */}
            {showRank && (
              <div className="flex items-center justify-center w-6 h-6 rounded-full bg-background text-xs font-bold shrink-0">
                #{showRank}
              </div>
            )}

            {/* Category icon */}
            <div className={cn("p-1.5 rounded-md shrink-0", categoryConfig.bgColor)}>
              <CategoryIcon className={cn("h-4 w-4", categoryConfig.color)} />
            </div>

            {/* Title and badges */}
            <div className="flex-1 min-w-0">
              <CardTitle className="text-sm font-semibold leading-tight">
                {scenario.id}: {scenario.description.substring(0, 80)}
                {scenario.description.length > 80 && "..."}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  {categoryConfig.label}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn("text-[10px] px-1.5 py-0", sourceConfig.color)}
                >
                  <SourceIcon className="h-2.5 w-2.5 mr-0.5" />
                  {sourceConfig.label}
                </Badge>
              </div>
            </div>
          </div>

          {/* High impact warning */}
          {isHighImpact && (
            <Badge
              variant="destructive"
              className="shrink-0"
            >
              <AlertTriangle className="h-3 w-3 mr-1" />
              High Impact
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {/* Key Metrics Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <ProbabilityDisplay probability={scenario.probability} />
            <ExpectedImpactDisplay
              probability={scenario.probability}
              magnitude={scenario.impactMagnitude}
            />
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <ImpactDirectionBadge
              direction={scenario.impactDirection}
              magnitude={scenario.impactMagnitude}
            />
            <ConfidenceBadge confidence={scenario.probabilityConfidence} />
          </div>
        </div>

        {/* Expand/Collapse Button */}
        <button
          onClick={toggleExpand}
          className="w-full p-2 hover:bg-secondary rounded-md transition-colors flex items-center justify-center gap-1 text-sm text-muted-foreground"
          aria-label={expanded ? "Collapse details" : "Expand details"}
        >
          {expanded ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Hide details
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" />
              Show details
            </>
          )}
        </button>

        {/* Expandable Details */}
        {expanded && (
          <div className="space-y-4">
            <Separator />

            {/* Full Description */}
            <div>
              <h5 className="text-xs font-medium text-muted-foreground mb-1">
                Scenario Description
              </h5>
              <p className="text-sm">{scenario.description}</p>
            </div>

            <Accordion type="multiple" defaultValue={["reasoning"]} className="w-full">
              {/* Reasoning */}
              <AccordionItem value="reasoning">
                <AccordionTrigger className="text-sm font-medium">
                  Assessment Reasoning
                </AccordionTrigger>
                <AccordionContent>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {scenario.reasoning}
                  </p>
                </AccordionContent>
              </AccordionItem>

              {/* Why Often Missed */}
              {scenario.whyOftenMissed && (
                <AccordionItem value="missed">
                  <AccordionTrigger className="text-sm font-medium">
                    Why Forecasters Miss This
                  </AccordionTrigger>
                  <AccordionContent>
                    <p className="text-sm text-muted-foreground">
                      {scenario.whyOftenMissed}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              )}

              {/* Historical Precedents */}
              {scenario.historicalPrecedents && scenario.historicalPrecedents.length > 0 && (
                <AccordionItem value="precedents">
                  <AccordionTrigger className="text-sm font-medium">
                    Historical Precedents ({scenario.historicalPrecedents.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="list-disc list-inside space-y-1">
                      {scenario.historicalPrecedents.map((precedent, i) => (
                        <li key={i} className="text-sm text-muted-foreground">
                          {precedent}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>

            {/* Metrics Summary */}
            <div className="grid grid-cols-3 gap-2 p-3 bg-muted/50 rounded-lg">
              <div className="text-center">
                <div className="text-xs text-muted-foreground">Probability</div>
                <div className="text-sm font-medium">
                  {formatProbability(scenario.probability)}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-muted-foreground">Impact</div>
                <div className="text-sm font-medium">
                  {scenario.impactDirection === "increase" ? "+" : scenario.impactDirection === "decrease" ? "-" : ""}
                  {Math.round(scenario.impactMagnitude * 100)}pp
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-muted-foreground">Expected</div>
                <div className="text-sm font-medium">
                  {(scenario.probability * scenario.impactMagnitude * 100).toFixed(2)}%
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default BlackSwanScenarioCard;

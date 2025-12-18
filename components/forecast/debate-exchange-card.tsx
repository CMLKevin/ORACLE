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
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Scale,
  ShieldQuestion,
  Lightbulb,
  History,
  Calculator,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Minus,
  Target,
  Brain,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import type {
  AgentPersonaId,
  SteelManExchange,
  DevilsAdvocateOutput,
  PreMortemOutput,
  BayesianUpdate,
} from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

type ExchangeType =
  | "steel_man"
  | "devils_advocate"
  | "pre_mortem"
  | "bayesian_update";

interface DebateExchangeCardProps {
  type: ExchangeType;
  exchange?: SteelManExchange;
  devilsAdvocate?: DevilsAdvocateOutput;
  preMortem?: PreMortemOutput;
  bayesianUpdate?: BayesianUpdate;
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

function DeltaIndicator({ delta }: { delta: number }) {
  const absDelta = Math.abs(delta);
  const percentage = (absDelta * 100).toFixed(1);

  if (Math.abs(delta) < 0.001) {
    return (
      <Badge variant="outline" className="gap-1">
        <Minus className="h-3 w-3" />
        No change
      </Badge>
    );
  }

  if (delta > 0) {
    return (
      <Badge variant="outline" className="gap-1 text-green-600 border-green-200 bg-green-50">
        <ArrowUp className="h-3 w-3" />+{percentage}%
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="gap-1 text-red-600 border-red-200 bg-red-50">
      <ArrowDown className="h-3 w-3" />-{percentage}%
    </Badge>
  );
}

function EstimateTransition({
  from,
  to,
  label,
}: {
  from: number;
  to: number;
  label?: string;
}) {
  const delta = to - from;

  return (
    <div className="flex items-center gap-2 text-sm">
      {label && <span className="text-muted-foreground">{label}:</span>}
      <span className="font-mono">{formatProbability(from)}</span>
      <ArrowRight className="h-3 w-3 text-muted-foreground" />
      <span className="font-mono font-semibold">{formatProbability(to)}</span>
      <DeltaIndicator delta={delta} />
    </div>
  );
}

// ============================================================
// Steel-Man Exchange Card
// ============================================================

function SteelManCard({
  exchange,
  isExpanded,
  onToggle,
}: {
  exchange: SteelManExchange;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const config = AGENT_CONFIG[exchange.agentId];
  const targetConfig = AGENT_CONFIG[exchange.steelMan.targetAgent];
  const Icon = config.icon;
  const TargetIcon = targetConfig.icon;

  const delta = exchange.defense.updatedEstimate - exchange.originalEstimate;

  return (
    <Card>
      <Collapsible open={isExpanded} onOpenChange={onToggle}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-full", config.bgColor)}>
                <Icon className={cn("h-4 w-4", config.color)} />
              </div>
              <div>
                <CardTitle className="text-base">{config.displayName}</CardTitle>
                <CardDescription className="flex items-center gap-2">
                  Steel-manning
                  <TargetIcon className={cn("h-3 w-3", targetConfig.color)} />
                  {targetConfig.displayName}
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <EstimateTransition
                from={exchange.originalEstimate}
                to={exchange.defense.updatedEstimate}
              />
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm">
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-4 pt-0">
            {/* Steel-Man Argument */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                  Steel-Man Argument
                </Badge>
                <span className="text-xs text-muted-foreground">
                  (for {formatProbability(exchange.steelMan.theirEstimate)})
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed pl-2 border-l-2 border-blue-200">
                {exchange.steelMan.strongestCase}
              </p>
            </div>

            {/* Defense */}
            <div className="space-y-2">
              <Badge variant="secondary" className="bg-green-100 text-green-700">
                Defense
              </Badge>
              <p className="text-sm text-muted-foreground leading-relaxed pl-2 border-l-2 border-green-200">
                {exchange.defense.responseToSteelMan}
              </p>
            </div>

            {/* Update Reason */}
            <div className="space-y-2">
              <Badge variant="outline">Update Reasoning</Badge>
              <p className="text-sm text-muted-foreground pl-2">
                {exchange.defense.updateReason}
              </p>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

// ============================================================
// Devil's Advocate Card
// ============================================================

function DevilsAdvocateCard({
  data,
  isExpanded,
  onToggle,
}: {
  data: DevilsAdvocateOutput;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <Card className="border-red-200">
      <Collapsible open={isExpanded} onOpenChange={onToggle}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-red-100">
                <Target className="h-4 w-4 text-red-600" />
              </div>
              <div>
                <CardTitle className="text-base">Devil&apos;s Advocate</CardTitle>
                <CardDescription>
                  Attacking consensus: {formatProbability(data.consensusValue)}
                </CardDescription>
              </div>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm">
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-4 pt-0">
            {/* Too High Arguments */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-red-500" />
                <span className="text-sm font-medium">Why It Might Be Too High</span>
              </div>
              <ul className="space-y-1 pl-6">
                {data.tooHighArguments.map((arg, i) => (
                  <li key={i} className="text-sm text-muted-foreground list-disc">
                    {arg}
                  </li>
                ))}
              </ul>
            </div>

            {/* Too Low Arguments */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-500" />
                <span className="text-sm font-medium">Why It Might Be Too Low</span>
              </div>
              <ul className="space-y-1 pl-6">
                {data.tooLowArguments.map((arg, i) => (
                  <li key={i} className="text-sm text-muted-foreground list-disc">
                    {arg}
                  </li>
                ))}
              </ul>
            </div>

            {/* Blind Spots */}
            {data.blindSpots.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  <span className="text-sm font-medium">Blind Spots</span>
                </div>
                <ul className="space-y-1 pl-6">
                  {data.blindSpots.map((spot, i) => (
                    <li key={i} className="text-sm text-muted-foreground list-disc">
                      {spot}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Most Dangerous Assumption */}
            <div className="p-3 rounded-lg bg-red-50 border border-red-200">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                <span className="text-sm font-medium text-red-700">
                  Most Dangerous Assumption
                </span>
              </div>
              <p className="text-sm text-red-600">{data.mostDangerousAssumption}</p>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

// ============================================================
// Pre-Mortem Card
// ============================================================

function PreMortemCard({
  data,
  isExpanded,
  onToggle,
}: {
  data: PreMortemOutput;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <Card className="border-orange-200">
      <Collapsible open={isExpanded} onOpenChange={onToggle}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-orange-100">
                <Brain className="h-4 w-4 text-orange-600" />
              </div>
              <div>
                <CardTitle className="text-base">Pre-Mortem Analysis</CardTitle>
                <CardDescription>
                  Examining failure scenarios
                </CardDescription>
              </div>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm">
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-4 pt-0">
            <div className="grid md:grid-cols-2 gap-4">
              {/* If Consensus Too High */}
              <div className="space-y-3 p-3 rounded-lg bg-red-50 border border-red-200">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-red-500" />
                  <span className="text-sm font-medium text-red-700">
                    If Consensus Was Too High
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-xs text-red-600 italic">
                    {data.ifConsensusWasTooHigh.whatActuallyHappened}
                  </p>
                  <div>
                    <span className="text-xs font-medium text-red-700">Missed signals:</span>
                    <ul className="mt-1 space-y-0.5">
                      {data.ifConsensusWasTooHigh.missedSignals.map((signal, i) => (
                        <li key={i} className="text-xs text-red-600 list-disc ml-4">
                          {signal}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-red-700">Wrong assumptions:</span>
                    <ul className="mt-1 space-y-0.5">
                      {data.ifConsensusWasTooHigh.wrongAssumptions.map((assumption, i) => (
                        <li key={i} className="text-xs text-red-600 list-disc ml-4">
                          {assumption}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* If Consensus Too Low */}
              <div className="space-y-3 p-3 rounded-lg bg-green-50 border border-green-200">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-green-500" />
                  <span className="text-sm font-medium text-green-700">
                    If Consensus Was Too Low
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-xs text-green-600 italic">
                    {data.ifConsensusWasTooLow.whatActuallyHappened}
                  </p>
                  <div>
                    <span className="text-xs font-medium text-green-700">Missed signals:</span>
                    <ul className="mt-1 space-y-0.5">
                      {data.ifConsensusWasTooLow.missedSignals.map((signal, i) => (
                        <li key={i} className="text-xs text-green-600 list-disc ml-4">
                          {signal}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-green-700">Wrong assumptions:</span>
                    <ul className="mt-1 space-y-0.5">
                      {data.ifConsensusWasTooLow.wrongAssumptions.map((assumption, i) => (
                        <li key={i} className="text-xs text-green-600 list-disc ml-4">
                          {assumption}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Most Vulnerable Assumption */}
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-medium text-amber-700">
                  Most Vulnerable Assumption
                </span>
              </div>
              <p className="text-sm text-amber-600">
                {data.mostVulnerableAssumption}
              </p>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

// ============================================================
// Bayesian Update Card
// ============================================================

function BayesianUpdateCard({
  update,
  isExpanded,
  onToggle,
}: {
  update: BayesianUpdate;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const config = AGENT_CONFIG[update.agentId];
  const Icon = config.icon;

  return (
    <Card>
      <Collapsible open={isExpanded} onOpenChange={onToggle}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-full", config.bgColor)}>
                <Icon className={cn("h-4 w-4", config.color)} />
              </div>
              <div>
                <CardTitle className="text-base">{config.displayName}</CardTitle>
                <CardDescription>Final Bayesian Update</CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <EstimateTransition
                from={update.previousEstimate}
                to={update.finalEstimate}
              />
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm">
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-4 pt-0">
            {/* Most Influential Argument */}
            <div className="space-y-2">
              <Badge variant="secondary">Most Influential Argument</Badge>
              <p className="text-sm text-muted-foreground pl-2 border-l-2 border-primary/20">
                {update.mostInfluentialArgument}
              </p>
            </div>

            {/* Update Reasoning */}
            <div className="space-y-2">
              <Badge variant="outline">Update Reasoning</Badge>
              <p className="text-sm text-muted-foreground pl-2">
                {update.updateReasoning}
              </p>
            </div>

            {/* Remaining Disagreement */}
            <div className="space-y-2">
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                Remaining Disagreement
              </Badge>
              <p className="text-sm text-amber-600 pl-2">
                {update.remainingDisagreement}
              </p>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

// ============================================================
// Main Component
// ============================================================

export function DebateExchangeCard({
  type,
  exchange,
  devilsAdvocate,
  preMortem,
  bayesianUpdate,
  isExpanded: controlledExpanded,
  onToggleExpand,
}: DebateExchangeCardProps) {
  const [internalExpanded, setInternalExpanded] = useState(false);

  const isExpanded = controlledExpanded ?? internalExpanded;
  const onToggle = onToggleExpand ?? (() => setInternalExpanded((prev) => !prev));

  switch (type) {
    case "steel_man":
      if (!exchange) return null;
      return (
        <SteelManCard
          exchange={exchange}
          isExpanded={isExpanded}
          onToggle={onToggle}
        />
      );

    case "devils_advocate":
      if (!devilsAdvocate) return null;
      return (
        <DevilsAdvocateCard
          data={devilsAdvocate}
          isExpanded={isExpanded}
          onToggle={onToggle}
        />
      );

    case "pre_mortem":
      if (!preMortem) return null;
      return (
        <PreMortemCard
          data={preMortem}
          isExpanded={isExpanded}
          onToggle={onToggle}
        />
      );

    case "bayesian_update":
      if (!bayesianUpdate) return null;
      return (
        <BayesianUpdateCard
          update={bayesianUpdate}
          isExpanded={isExpanded}
          onToggle={onToggle}
        />
      );

    default:
      return null;
  }
}

export default DebateExchangeCard;

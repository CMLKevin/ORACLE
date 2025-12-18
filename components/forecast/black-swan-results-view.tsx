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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Zap,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  History,
  MessageSquare,
  ArrowRight,
  Clock,
  Hash,
  Coins,
  CheckCircle2,
  Ban,
  GitBranch,
  Shield,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";
import { BlackSwanScenarioCard } from "./black-swan-scenario-card";
import type {
  Layer4Output,
  BlackSwanScenario,
  CascadeAnalysisOutput,
  HistoricalEvent,
  ExpertAnalysis,
  TailDistributionAdjustment,
} from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export interface BlackSwanResultsViewProps {
  output: Layer4Output;
  layer3Estimate: number;
}

// ============================================================
// Summary Cards
// ============================================================

function SummaryCards({
  scenarios,
  tailAdjustments,
}: {
  scenarios: BlackSwanScenario[];
  tailAdjustments: TailDistributionAdjustment[];
}) {
  const highImpactCount = scenarios.filter(
    (s) => s.probability * s.impactMagnitude >= 0.02
  ).length;

  const leftTailRisk = scenarios
    .filter((s) => s.impactDirection === "decrease")
    .reduce((sum, s) => sum + s.probability * s.impactMagnitude, 0);

  const rightTailRisk = scenarios
    .filter((s) => s.impactDirection === "increase")
    .reduce((sum, s) => sum + s.probability * s.impactMagnitude, 0);

  const leftAdjustment = tailAdjustments.find((a) => a.direction === "left_tail");
  const rightAdjustment = tailAdjustments.find((a) => a.direction === "right_tail");

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Card className="bg-slate-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Zap className="h-4 w-4 text-slate-600" />
            <span className="text-xs text-muted-foreground">Total Scenarios</span>
          </div>
          <div className="text-2xl font-bold">{scenarios.length}</div>
        </CardContent>
      </Card>

      <Card className="bg-red-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span className="text-xs text-muted-foreground">High Impact</span>
          </div>
          <div className="text-2xl font-bold text-red-600">{highImpactCount}</div>
        </CardContent>
      </Card>

      <Card className="bg-amber-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingDown className="h-4 w-4 text-amber-600" />
            <span className="text-xs text-muted-foreground">Left Tail</span>
          </div>
          <div className="text-2xl font-bold text-amber-600">
            {(leftTailRisk * 100).toFixed(1)}%
          </div>
          {leftAdjustment && (
            <div className="text-xs text-muted-foreground">
              -{(leftAdjustment.magnitude * 100).toFixed(0)}pp CI adjustment
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-green-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="h-4 w-4 text-green-600" />
            <span className="text-xs text-muted-foreground">Right Tail</span>
          </div>
          <div className="text-2xl font-bold text-green-600">
            {(rightTailRisk * 100).toFixed(1)}%
          </div>
          {rightAdjustment && (
            <div className="text-xs text-muted-foreground">
              +{(rightAdjustment.magnitude * 100).toFixed(0)}pp CI adjustment
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// Key Findings Component
// ============================================================

function KeyFindings({
  scenarios,
  layer3Estimate,
}: {
  scenarios: BlackSwanScenario[];
  layer3Estimate: number;
}) {
  // Sort by expected impact
  const sortedByImpact = [...scenarios].sort(
    (a, b) => b.probability * b.impactMagnitude - a.probability * a.impactMagnitude
  );

  const mostImpactful = sortedByImpact[0];
  const mostProbable = [...scenarios].sort((a, b) => b.probability - a.probability)[0];

  // Group by direction
  const increasers = scenarios.filter((s) => s.impactDirection === "increase");
  const decreasers = scenarios.filter((s) => s.impactDirection === "decrease");
  const invalidators = scenarios.filter((s) => s.impactDirection === "invalidate");

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Shield className="h-4 w-4" />
          Key Black Swan Findings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Most Impactful */}
        {mostImpactful && (
          <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg border border-red-200">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs text-red-600 font-medium">Most Impactful Risk</div>
              <p className="text-sm mt-1">{mostImpactful.description}</p>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span>{formatProbability(mostImpactful.probability)} probability</span>
                <span>|</span>
                <span>
                  {mostImpactful.impactDirection === "increase" ? "+" : "-"}
                  {Math.round(mostImpactful.impactMagnitude * 100)}pp impact
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Most Probable */}
        {mostProbable && mostProbable.id !== mostImpactful?.id && (
          <div className="flex items-start gap-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
            <TrendingUp className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs text-amber-600 font-medium">Most Probable Tail Event</div>
              <p className="text-sm mt-1">{mostProbable.description}</p>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span>{formatProbability(mostProbable.probability)} probability</span>
                <span>|</span>
                <span>
                  {mostProbable.impactDirection === "increase" ? "+" : "-"}
                  {Math.round(mostProbable.impactMagnitude * 100)}pp impact
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Direction Summary */}
        <div className="grid grid-cols-3 gap-2 pt-2">
          <div className="text-center p-2 bg-green-50 rounded-lg">
            <div className="text-xs text-muted-foreground">Could Increase</div>
            <div className="text-lg font-semibold text-green-600">{increasers.length}</div>
          </div>
          <div className="text-center p-2 bg-red-50 rounded-lg">
            <div className="text-xs text-muted-foreground">Could Decrease</div>
            <div className="text-lg font-semibold text-red-600">{decreasers.length}</div>
          </div>
          <div className="text-center p-2 bg-amber-50 rounded-lg">
            <div className="text-xs text-muted-foreground">Could Invalidate</div>
            <div className="text-lg font-semibold text-amber-600">{invalidators.length}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Scenarios Tab
// ============================================================

function ScenariosTab({ scenarios }: { scenarios: BlackSwanScenario[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Sort by expected impact
  const sortedScenarios = [...scenarios].sort(
    (a, b) => b.probability * b.impactMagnitude - a.probability * a.impactMagnitude
  );

  // Group by category for filtering
  const categories = Array.from(new Set(scenarios.map((s) => s.category)));

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const filteredScenarios = selectedCategory
    ? sortedScenarios.filter((s) => s.category === selectedCategory)
    : sortedScenarios;

  return (
    <div className="space-y-4">
      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        <Badge
          variant={selectedCategory === null ? "default" : "outline"}
          className="cursor-pointer"
          onClick={() => setSelectedCategory(null)}
        >
          All ({scenarios.length})
        </Badge>
        {categories.map((cat) => {
          const count = scenarios.filter((s) => s.category === cat).length;
          return (
            <Badge
              key={cat}
              variant={selectedCategory === cat ? "default" : "outline"}
              className="cursor-pointer capitalize"
              onClick={() => setSelectedCategory(cat)}
            >
              {cat} ({count})
            </Badge>
          );
        })}
      </div>

      {/* Scenario Cards */}
      <div className="space-y-3">
        {filteredScenarios.map((scenario, index) => (
          <BlackSwanScenarioCard
            key={scenario.id}
            scenario={scenario}
            showRank={index + 1}
            isExpanded={expandedId === scenario.id}
            onToggleExpand={() =>
              setExpandedId(expandedId === scenario.id ? null : scenario.id)
            }
          />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// Cascades Tab
// ============================================================

function CascadesTab({ cascadeAnalysis }: { cascadeAnalysis: CascadeAnalysisOutput }) {
  return (
    <div className="space-y-6">
      {/* If YES Cascades */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            If Question Resolves YES
          </CardTitle>
          <CardDescription>Second-order effects that become more/less likely</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {cascadeAnalysis.ifYes.map((cascade, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3 bg-green-50/50 rounded-lg"
              >
                <ArrowRight className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                <p className="text-sm">{cascade}</p>
              </div>
            ))}
            {cascadeAnalysis.ifYes.length === 0 && (
              <p className="text-sm text-muted-foreground">No cascade effects identified</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* If NO Cascades */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Ban className="h-4 w-4 text-red-600" />
            If Question Resolves NO
          </CardTitle>
          <CardDescription>Second-order effects that become more/less likely</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {cascadeAnalysis.ifNo.map((cascade, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3 bg-red-50/50 rounded-lg"
              >
                <ArrowRight className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                <p className="text-sm">{cascade}</p>
              </div>
            ))}
            {cascadeAnalysis.ifNo.length === 0 && (
              <p className="text-sm text-muted-foreground">No cascade effects identified</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Black Swan Cascades */}
      {cascadeAnalysis.blackSwanCascades.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-purple-600" />
              Black Swan Cascade Chains
            </CardTitle>
            <CardDescription>What happens if these scenarios materialize</CardDescription>
          </CardHeader>
          <CardContent>
            <Accordion type="multiple" className="w-full">
              {cascadeAnalysis.blackSwanCascades.map((bsc) => (
                <AccordionItem key={bsc.scenarioId} value={bsc.scenarioId}>
                  <AccordionTrigger className="text-sm">
                    {bsc.scenarioId}: Chain of {bsc.cascades.length} effects
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 pl-4 border-l-2 border-purple-200">
                      {bsc.cascades.map((cascade, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <Badge variant="outline" className="shrink-0">
                            {i + 1}
                          </Badge>
                          <p className="text-sm">{cascade}</p>
                        </div>
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// Research Tab
// ============================================================

function ResearchTab({
  historicalEvents,
  expertAnalyses,
}: {
  historicalEvents: HistoricalEvent[];
  expertAnalyses: ExpertAnalysis[];
}) {
  return (
    <div className="space-y-6">
      {/* Historical Events */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <History className="h-4 w-4" />
            Historical Black Swan Events ({historicalEvents.length})
          </CardTitle>
          <CardDescription>Past events with relevance to this forecast</CardDescription>
        </CardHeader>
        <CardContent>
          {historicalEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No historical events found</p>
          ) : (
            <div className="space-y-3">
              {historicalEvents.slice(0, 10).map((event, i) => (
                <div
                  key={i}
                  className="p-3 border rounded-lg space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h5 className="text-sm font-medium">{event.event}</h5>
                    <Badge variant="outline" className="shrink-0">
                      {event.date}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    <strong>Relevance:</strong> {event.analogueToQuestion}
                  </p>

                  {event.warningSigns.length > 0 && (
                    <div className="text-xs">
                      <strong className="text-muted-foreground">Warning Signs:</strong>
                      <ul className="list-disc list-inside mt-1 text-muted-foreground">
                        {event.warningSigns.slice(0, 3).map((sign, j) => (
                          <li key={j}>{sign}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {event.wasAnticipated ? "Was anticipated" : "Was not anticipated"}
                    </span>
                    <span>{event.source}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Expert Analyses */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Expert Risk Analyses ({expertAnalyses.length})
          </CardTitle>
          <CardDescription>Expert views on underweighted risks</CardDescription>
        </CardHeader>
        <CardContent>
          {expertAnalyses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No expert analyses found</p>
          ) : (
            <div className="space-y-3">
              {expertAnalyses.slice(0, 10).map((analysis, i) => (
                <div key={i} className="p-3 bg-muted/50 rounded-lg">
                  <h5 className="text-sm font-medium">{analysis.source}</h5>
                  <ul className="mt-2 space-y-1">
                    {analysis.underweightedRisks.map((risk, j) => (
                      <li key={j} className="text-xs text-muted-foreground flex items-start gap-2">
                        <AlertTriangle className="h-3 w-3 text-amber-500 mt-0.5 shrink-0" />
                        {risk}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// Metadata Footer
// ============================================================

function MetadataFooter({ metadata }: { metadata: Layer4Output["metadata"] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground">
      <div className="flex items-center gap-1">
        <Clock className="h-3 w-3" />
        <span>{(metadata.totalDurationMs / 1000).toFixed(1)}s</span>
      </div>
      <div className="flex items-center gap-1">
        <Hash className="h-3 w-3" />
        <span>{metadata.totalSearches} searches ({metadata.successfulSearches} successful)</span>
      </div>
      <div className="flex items-center gap-1">
        <Coins className="h-3 w-3" />
        <span>{metadata.tokensUsed.toLocaleString()} tokens</span>
      </div>
      <div className="flex items-center gap-1">
        <span>{metadata.researchRounds} research rounds</span>
      </div>
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function BlackSwanResultsView({
  output,
  layer3Estimate,
}: BlackSwanResultsViewProps) {
  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <SummaryCards
        scenarios={output.scenarios}
        tailAdjustments={output.integrationRecommendations.tailDistributionAdjustments}
      />

      {/* Key Findings */}
      <KeyFindings scenarios={output.scenarios} layer3Estimate={layer3Estimate} />

      {/* Tabbed Content */}
      <Tabs defaultValue="scenarios" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="scenarios">
            Scenarios ({output.scenarios.length})
          </TabsTrigger>
          <TabsTrigger value="cascades">Cascades</TabsTrigger>
          <TabsTrigger value="research">Research</TabsTrigger>
        </TabsList>

        <TabsContent value="scenarios" className="mt-4">
          <ScenariosTab scenarios={output.scenarios} />
        </TabsContent>

        <TabsContent value="cascades" className="mt-4">
          <CascadesTab cascadeAnalysis={output.cascadeAnalysis} />
        </TabsContent>

        <TabsContent value="research" className="mt-4">
          <ResearchTab
            historicalEvents={output.researchFindings.historicalEvents}
            expertAnalyses={output.researchFindings.expertAnalyses}
          />
        </TabsContent>
      </Tabs>

      {/* Integration Recommendations */}
      {output.integrationRecommendations.tailDistributionAdjustments.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">CI90 Tail Adjustments</CardTitle>
            <CardDescription>
              Confidence interval widened based on black swan analysis
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {output.integrationRecommendations.tailDistributionAdjustments.map((adj, i) => (
                <div
                  key={i}
                  className={cn(
                    "p-3 rounded-lg flex items-start gap-3",
                    adj.direction === "left_tail" ? "bg-red-50" : "bg-green-50"
                  )}
                >
                  {adj.direction === "left_tail" ? (
                    <TrendingDown className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <TrendingUp className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-sm font-medium">
                      {adj.direction === "left_tail" ? "Lower bound" : "Upper bound"}{" "}
                      adjusted by {(adj.magnitude * 100).toFixed(0)} percentage points
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{adj.reason}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Metadata Footer */}
      <MetadataFooter metadata={output.metadata} />
    </div>
  );
}

export default BlackSwanResultsView;

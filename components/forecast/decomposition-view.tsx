"use client";

import {
  Card,
  CardContent,
  CardDescription,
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
  FileQuestion,
  Network,
  Search,
  Target,
  TrendingUp,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { formatProbability, cn } from "@/lib/utils";

interface Entity {
  name: string;
  type: string;
  role: string;
}

interface ParsedQuestion {
  target: string;
  timeframe: string;
  forYes: string;
  forNo: string;
  ambiguities: string[];
  entities: Entity[];
  currentState: string;
}

interface SubQuestion {
  id: string;
  question: string;
  relevanceToMain: string;
}

interface ReferenceClass {
  description: string;
  baseRate: number;
  sampleSize: number | null;
  source: string;
  url?: string;
  relevanceScore: number;
  reasoning: string;
}

interface SynthesizedBaseRate {
  estimate: number;
  confidence: number;
  reasoning: string;
}

interface ResearchMetadata {
  totalSearches: number;
  searchRounds: number;
  tokensUsed: number;
  durationMs: number;
}

interface DecompositionData {
  parsedQuestion: ParsedQuestion;
  subQuestions: SubQuestion[];
  referenceClasses: ReferenceClass[];
  synthesizedBaseRate: SynthesizedBaseRate;
  decompositionReasoning: string;
  researchMetadata?: ResearchMetadata;
}

interface DecompositionViewProps {
  data: DecompositionData;
}

export function DecompositionView({ data }: DecompositionViewProps) {
  const {
    parsedQuestion,
    subQuestions,
    referenceClasses,
    synthesizedBaseRate,
    decompositionReasoning,
    researchMetadata,
  } = data;

  return (
    <div className="space-y-6">
      {/* Parsed Question */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileQuestion className="h-4 w-4" />
            Parsed Question
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-1">
                Prediction Target
              </h4>
              <p className="text-sm">{parsedQuestion.target}</p>
            </div>
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-1">
                Timeframe
              </h4>
              <p className="text-sm">{parsedQuestion.timeframe}</p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="text-sm font-medium text-green-600 mb-1">
                For YES Resolution
              </h4>
              <p className="text-sm text-muted-foreground">
                {parsedQuestion.forYes}
              </p>
            </div>
            <div>
              <h4 className="text-sm font-medium text-red-600 mb-1">
                For NO Resolution
              </h4>
              <p className="text-sm text-muted-foreground">
                {parsedQuestion.forNo}
              </p>
            </div>
          </div>

          {parsedQuestion.currentState && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">
                  Current State Summary
                </h4>
                <p className="text-sm">{parsedQuestion.currentState}</p>
              </div>
            </>
          )}

          {parsedQuestion.entities && parsedQuestion.entities.length > 0 && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">
                  Key Entities
                </h4>
                <div className="flex flex-wrap gap-2">
                  {parsedQuestion.entities.map((entity, i) => (
                    <Badge key={i} variant="outline">
                      {entity.name}
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({entity.type})
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            </>
          )}

          {parsedQuestion.ambiguities && parsedQuestion.ambiguities.length > 0 && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-amber-600 mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Identified Ambiguities
                </h4>
                <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                  {parsedQuestion.ambiguities.map((ambiguity, i) => (
                    <li key={i}>{ambiguity}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Sub-Questions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Network className="h-4 w-4" />
            Fermi Decomposition
          </CardTitle>
          <CardDescription>{decompositionReasoning}</CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="multiple" className="w-full">
            {subQuestions.map((sq, index) => (
              <AccordionItem key={sq.id} value={sq.id}>
                <AccordionTrigger className="text-left">
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-medium">
                      {index + 1}
                    </span>
                    <span className="text-sm">{sq.question}</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <p className="text-sm text-muted-foreground pl-9">
                    <strong>Relevance:</strong> {sq.relevanceToMain}
                  </p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>

      {/* Reference Classes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4" />
            Reference Classes Found
            {researchMetadata && (
              <Badge variant="secondary" className="ml-2">
                {researchMetadata.totalSearches} searches
              </Badge>
            )}
          </CardTitle>
          {researchMetadata && (
            <CardDescription>
              Completed in {researchMetadata.searchRounds} rounds,{" "}
              {Math.round(researchMetadata.durationMs / 1000)}s total
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {!referenceClasses || referenceClasses.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No reference classes found during research.
            </p>
          ) : (
            <div className="space-y-4">
              {referenceClasses.map((rc, index) => (
                <div key={index} className="border rounded-lg p-4 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <p className="text-sm font-medium">{rc.description}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Source: {rc.source}
                        {rc.url && (
                          <a
                            href={rc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-2 inline-flex items-center text-primary hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold">
                        {formatProbability(rc.baseRate)}
                      </div>
                      <div className="flex items-center gap-1">
                        <RelevanceBadge score={rc.relevanceScore} />
                      </div>
                    </div>
                  </div>
                  {rc.reasoning && (
                    <p className="text-xs text-muted-foreground border-t pt-2 mt-2">
                      {rc.reasoning}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Synthesized Base Rate */}
      <Card className="border-2 border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4" />
            Synthesized Base Rate
          </CardTitle>
          <CardDescription>
            Outside view estimate before inside-view adjustments
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-4xl font-bold">
                {formatProbability(synthesizedBaseRate?.estimate ?? 0.5)}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-sm text-muted-foreground">
                  Confidence:
                </span>
                <ConfidenceBadge confidence={synthesizedBaseRate?.confidence ?? 0.5} />
              </div>
            </div>
            <TrendingUp className="h-12 w-12 text-muted-foreground/20" />
          </div>
          <Separator className="my-4" />
          <div>
            <h4 className="text-sm font-medium mb-2">Synthesis Reasoning</h4>
            <p className="text-sm text-muted-foreground">
              {synthesizedBaseRate?.reasoning ?? "No reasoning available"}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RelevanceBadge({ score }: { score: number }) {
  const label = score >= 0.7 ? "High" : score >= 0.4 ? "Medium" : "Low";
  const variant =
    score >= 0.7 ? "default" : score >= 0.4 ? "secondary" : "outline";

  return (
    <Badge variant={variant} className="text-xs">
      {label} relevance
    </Badge>
  );
}

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const label =
    confidence >= 0.7 ? "High" : confidence >= 0.4 ? "Medium" : "Low";
  const className = cn(
    "text-xs",
    confidence >= 0.7 && "bg-green-100 text-green-800",
    confidence >= 0.4 && confidence < 0.7 && "bg-amber-100 text-amber-800",
    confidence < 0.4 && "bg-red-100 text-red-800"
  );

  return (
    <Badge variant="outline" className={className}>
      {label}
    </Badge>
  );
}

export default DecompositionView;

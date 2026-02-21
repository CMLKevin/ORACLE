import { z } from "zod";

// ============================================================
// Layer 1: Question Parsing Types
// ============================================================

export const ParsedQuestionSchema = z.object({
  target: z.string().describe("What we're predicting"),
  timeframe: z.string().describe("By when"),
  forYes: z.string().describe("Conditions for YES resolution"),
  forNo: z.string().describe("Conditions for NO resolution"),
  ambiguities: z.array(z.string()).describe("Unclear aspects"),
  currentState: z.string().describe("2-3 sentence summary"),
});

export type ParsedQuestion = z.infer<typeof ParsedQuestionSchema>;

// ============================================================
// Layer 1: Fermi Decomposition Types
// ============================================================

export const SubQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  whyImportant: z.string(),
  referenceClassHint: z.string().describe("What to search for"),
});

export const DecompositionStrategySchema = z.enum([
  "conjunctive",
  "disjunctive",
  "mixed",
]);

export const FermiDecompositionSchema = z.object({
  strategy: DecompositionStrategySchema,
  subQuestions: z.array(SubQuestionSchema).min(3).max(8),
  combinationLogic: z.string().describe("How sub-probabilities combine"),
  reasoning: z.string().describe("Why this decomposition"),
});

export type SubQuestion = z.infer<typeof SubQuestionSchema>;
export type DecompositionStrategy = z.infer<typeof DecompositionStrategySchema>;
export type FermiDecomposition = z.infer<typeof FermiDecompositionSchema>;

// ============================================================
// Layer 1: Research Planning Types
// ============================================================

export const SearchTargetSchema = z.enum([
  "base_rate",
  "prediction_market",
  "expert",
  "statistic",
]);

export const SearchPrioritySchema = z.enum(["high", "medium", "low"]);

export const PlannedSearchSchema = z.object({
  id: z.string(),
  query: z.string(),
  target: SearchTargetSchema,
  forSubQuestion: z.string().describe("sq1, sq2, etc. or 'main'"),
  priority: SearchPrioritySchema,
});

export const ResearchPlanSchema = z.object({
  searches: z.array(PlannedSearchSchema).min(4).max(12),
  parallelBatch1: z.array(z.string()).describe("Search IDs to run first, in parallel"),
  parallelBatch2: z.array(z.string()).optional().describe("Search IDs to run second, if needed"),
});

export type SearchTarget = z.infer<typeof SearchTargetSchema>;
export type SearchPriority = z.infer<typeof SearchPrioritySchema>;
export type PlannedSearch = z.infer<typeof PlannedSearchSchema>;
export type ResearchPlan = z.infer<typeof ResearchPlanSchema>;

// ============================================================
// Layer 1: Reference Class Search Types
// ============================================================

export const FindingTypeSchema = z.enum([
  "base_rate",
  "market",
  "expert",
  "statistic",
]);

export const RelevanceSchema = z.enum(["high", "medium", "low"]);

export const FindingSchema = z.object({
  type: FindingTypeSchema,
  description: z.string(),
  value: z.number().min(0).max(1).nullable(),
  source: z.string(),
  url: z.string().optional(),
  relevance: RelevanceSchema,
  caveats: z.array(z.string()),
});

export const SearchResultSchema = z.object({
  searchId: z.string(),
  query: z.string(),
  findings: z.array(FindingSchema),
  gaps: z.array(z.string()),
  followUp: z.array(z.string()),
  rawResponse: z.string().optional(),
  errorKind: z
    .enum([
      "provider",
      "rate_limit",
      "auth",
      "quota",
      "network",
      "model_unavailable",
      "configuration",
      "unknown",
    ])
    .optional(),
  errorMessage: z.string().optional(),
  errorStatusCode: z.number().optional(),
});

export type FindingType = z.infer<typeof FindingTypeSchema>;
export type Relevance = z.infer<typeof RelevanceSchema>;
export type Finding = z.infer<typeof FindingSchema>;
export type SearchResult = z.infer<typeof SearchResultSchema>;
export type SearchErrorKind = NonNullable<SearchResult["errorKind"]>;

// ============================================================
// Layer 1: Gap Evaluation Types
// ============================================================

export const CoverageStatusSchema = z.enum(["good", "partial", "poor"]);

export const GapImportanceSchema = z.enum(["critical", "important", "minor"]);

export const GapSchema = z.object({
  description: z.string(),
  suggestedSearch: z.string(),
  importance: GapImportanceSchema,
});

export const GapEvaluationSchema = z.object({
  coverage: z.object({
    main: CoverageStatusSchema,
    subQuestions: z.record(z.string(), CoverageStatusSchema),
  }),
  criticalGaps: z.array(GapSchema),
  recommendation: z.enum(["proceed", "search_more"]),
  reasoning: z.string(),
});

export type CoverageStatus = z.infer<typeof CoverageStatusSchema>;
export type GapImportance = z.infer<typeof GapImportanceSchema>;
export type Gap = z.infer<typeof GapSchema>;
export type GapEvaluation = z.infer<typeof GapEvaluationSchema>;

// ============================================================
// Layer 1: Base Rate Synthesis Types
// ============================================================

export const ConfidenceLevelSchema = z.enum(["low", "medium", "high"]);

export const SourceWeightSchema = z.object({
  source: z.string(),
  weight: z.number().min(0).max(1),
  why: z.string(),
});

export const SynthesizedBaseRateSchema = z.object({
  baseRate: z.number().min(0).max(1),
  confidence: ConfidenceLevelSchema,
  range: z.tuple([z.number(), z.number()]),
  weights: z.array(SourceWeightSchema),
  insideViewFactors: z.array(z.string()),
  reasoning: z.string(),
});

export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;
export type SourceWeight = z.infer<typeof SourceWeightSchema>;
export type SynthesizedBaseRate = z.infer<typeof SynthesizedBaseRateSchema>;

// ============================================================
// Layer 1: Complete Output Type
// ============================================================

export const ReferenceClassSchema = z.object({
  description: z.string(),
  baseRate: z.number().min(0).max(1),
  sampleSize: z.number().nullable(),
  source: z.string(),
  url: z.string().optional(),
  relevanceScore: z.number().min(0).max(1),
  reasoning: z.string(),
});

export const ResearchMetadataSchema = z.object({
  totalSearches: z.number(),
  searchRounds: z.number(),
  tokensUsed: z.number(),
  durationMs: z.number(),
});

export const Layer1OutputSchema = z.object({
  parsedQuestion: ParsedQuestionSchema,
  subQuestions: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      relevanceToMain: z.string(),
    })
  ),
  referenceClasses: z.array(ReferenceClassSchema),
  synthesizedBaseRate: z.object({
    estimate: z.number().min(0).max(1),
    confidence: z.number().min(0).max(1),
    reasoning: z.string(),
  }),
  decompositionReasoning: z.string(),
  researchMetadata: ResearchMetadataSchema.optional(),
});

export type ReferenceClass = z.infer<typeof ReferenceClassSchema>;
export type ResearchMetadata = z.infer<typeof ResearchMetadataSchema>;
export type Layer1Output = z.infer<typeof Layer1OutputSchema>;

// ============================================================
// Research Loop State Types
// ============================================================

export interface ResearchLoopState {
  round: number;
  maxRounds: number;
  allFindings: Finding[];
  searchResults: SearchResult[];
  pendingSearches: PlannedSearch[];
  completedSearchIds: Set<string>;
  gapEvaluations: GapEvaluation[];
}

export interface Layer1Context {
  forecastId: string;
  statusQuo?: string;
  resolutionConditions: string;
  webResearchModel: string;
  reasoningModel: string;
  onProgress?: (step: Layer1Step, detail?: string) => void;
}

export type Layer1Step =
  | "context_discovery"
  | "parsing"
  | "decomposition"
  | "research_planning"
  | "research_round"
  | "research_search"
  | "gap_evaluation"
  | "base_rate_synthesis"
  | "layer1_complete";

// ============================================================
// Error Types
// ============================================================

// Error codes for classification and handling
export const ERROR_CODES = {
  // Network errors
  NETWORK_TIMEOUT: "NETWORK_TIMEOUT",
  NETWORK_ERROR: "NETWORK_ERROR",
  RATE_LIMITED: "RATE_LIMITED",

  // API errors
  API_KEY_INVALID: "API_KEY_INVALID",
  API_QUOTA_EXCEEDED: "API_QUOTA_EXCEEDED",
  MODEL_UNAVAILABLE: "MODEL_UNAVAILABLE",

  // Parsing errors
  JSON_PARSE_ERROR: "JSON_PARSE_ERROR",
  VALIDATION_ERROR: "VALIDATION_ERROR",

  // Layer-specific errors
  DECOMPOSITION_FAILED: "DECOMPOSITION_FAILED",
  RESEARCH_FAILED: "RESEARCH_FAILED",
  SWARM_INSUFFICIENT: "SWARM_INSUFFICIENT",
  DEBATE_FAILED: "DEBATE_FAILED",
  BLACKSWAN_FAILED: "BLACKSWAN_FAILED",
  CALIBRATION_FAILED: "CALIBRATION_FAILED",

  // General errors
  UNKNOWN_ERROR: "UNKNOWN_ERROR",
  TIMEOUT: "TIMEOUT",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

// Enhanced base error class for all ORACLE errors
export class OracleError extends Error {
  constructor(
    message: string,
    public code: ErrorCode,
    public layer: number,
    public step: string,
    public recoverable: boolean,
    public userFriendlyMessage: string,
    public technicalDetails?: Record<string, unknown>,
    public cause?: Error
  ) {
    super(message);
    this.name = "OracleError";
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      layer: this.layer,
      step: this.step,
      recoverable: this.recoverable,
      userFriendlyMessage: this.userFriendlyMessage,
      technicalDetails: this.technicalDetails,
      stack: this.stack,
    };
  }

  static fromError(error: Error, layer: number, step: string): OracleError {
    return new OracleError(
      error.message,
      ERROR_CODES.UNKNOWN_ERROR,
      layer,
      step,
      false,
      "An unexpected error occurred. Please try again.",
      { originalError: error.name },
      error
    );
  }
}

export class Layer1Error extends Error {
  constructor(
    message: string,
    public step: string,
    public recoverable: boolean = false,
    public cause?: Error
  ) {
    super(message);
    this.name = "Layer1Error";
  }
}

// ============================================================
// Progress Event Types
// ============================================================

export interface Layer1ProgressEvent {
  layer: 1;
  step: Layer1Step;
  detail?: string;
  timestamp: Date;
}

// ============================================================
// Utility type for partial validation
// ============================================================

export function safeParseLayer1Output(
  data: unknown
): { success: true; data: Layer1Output } | { success: false; error: z.ZodError } {
  return Layer1OutputSchema.safeParse(data);
}

export function safeParseParsedQuestion(
  data: unknown
): { success: true; data: ParsedQuestion } | { success: false; error: z.ZodError } {
  return ParsedQuestionSchema.safeParse(data);
}

export function safeParseFermiDecomposition(
  data: unknown
): { success: true; data: FermiDecomposition } | { success: false; error: z.ZodError } {
  return FermiDecompositionSchema.safeParse(data);
}

export function safeParseResearchPlan(
  data: unknown
): { success: true; data: ResearchPlan } | { success: false; error: z.ZodError } {
  return ResearchPlanSchema.safeParse(data);
}

export function safeParseSearchResult(
  data: unknown
): { success: true; data: Omit<SearchResult, "searchId" | "query"> } | { success: false; error: z.ZodError } {
  const PartialSearchResultSchema = z.object({
    findings: z.array(FindingSchema),
    gaps: z.array(z.string()),
    followUp: z.array(z.string()),
  });
  return PartialSearchResultSchema.safeParse(data);
}

export function safeParseGapEvaluation(
  data: unknown
): { success: true; data: GapEvaluation } | { success: false; error: z.ZodError } {
  return GapEvaluationSchema.safeParse(data);
}

export function safeParseSynthesizedBaseRate(
  data: unknown
): { success: true; data: SynthesizedBaseRate } | { success: false; error: z.ZodError } {
  return SynthesizedBaseRateSchema.safeParse(data);
}

// ============================================================
// Layer 2: Agent Persona Types
// ============================================================

export const AgentPersonaIdSchema = z.enum([
  "base_analyst",
  "skeptical_analyst",
  "constructive_analyst",
  "historical_analyst",
  "quantitative_analyst",
]);

export type AgentPersonaId = z.infer<typeof AgentPersonaIdSchema>;

export interface AgentPersona {
  id: AgentPersonaId;
  name: string;
  description: string;
  systemPrompt: string;
}

// ============================================================
// Layer 2: Agent Estimation Output Types
// ============================================================

export const AgentEstimateSchema = z.object({
  agentId: AgentPersonaIdSchema,
  agentName: z.string(),
  mainEstimate: z.number().min(0).max(1),
  subQuestionEstimates: z.record(z.string(), z.number().min(0).max(1)),
  reasoning: z.string(),
  confidence: z.number().min(0).max(1),
  keyUncertainties: z.array(z.string()),
  wouldUpdateIf: z.array(z.string()),
});

export type AgentEstimate = z.infer<typeof AgentEstimateSchema>;

// ============================================================
// Layer 2: Aggregate Statistics Types
// ============================================================

export const AggregateStatsSchema = z.object({
  mean: z.number().min(0).max(1),
  median: z.number().min(0).max(1),
  standardDeviation: z.number().min(0),
  range: z.tuple([z.number(), z.number()]),
  outliers: z.array(AgentPersonaIdSchema),
  convergenceScore: z.number().min(0).max(1),
});

export type AggregateStats = z.infer<typeof AggregateStatsSchema>;

// ============================================================
// Layer 2: Complete Output Type
// ============================================================

export const Layer2MetadataSchema = z.object({
  totalAgentsAttempted: z.number(),
  successfulAgents: z.number(),
  failedAgents: z.number(),
  failedAgentIds: z.array(z.string()).optional(),
  tokensUsed: z.number(),
  durationMs: z.number(),
});

export type Layer2Metadata = z.infer<typeof Layer2MetadataSchema>;

export const Layer2OutputSchema = z.object({
  agents: z.array(AgentEstimateSchema).min(3).max(5),
  aggregateStats: AggregateStatsSchema,
  metadata: Layer2MetadataSchema,
});

export type Layer2Output = z.infer<typeof Layer2OutputSchema>;

// ============================================================
// Layer 2: Context and Step Types
// ============================================================

export interface Layer2Context {
  forecastId: string;
  reasoningModel: string;
  onProgress?: (step: Layer2Step, detail?: string) => void;
}

export type Layer2Step =
  | "swarm_start"
  | "agent_estimation"
  | "agent_complete"
  | "statistics_calculation"
  | "layer2_complete";

// ============================================================
// Layer 2: Error Class
// ============================================================

export class Layer2Error extends Error {
  constructor(
    message: string,
    public step: string,
    public recoverable: boolean = false,
    public cause?: Error
  ) {
    super(message);
    this.name = "Layer2Error";
  }
}

// ============================================================
// Layer 2: Progress Event Types
// ============================================================

export interface Layer2ProgressEvent {
  layer: 2;
  step: Layer2Step;
  detail?: string;
  timestamp: Date;
}

// ============================================================
// Layer 2: Safe Parse Utilities
// ============================================================

export function safeParseAgentEstimate(
  data: unknown
): { success: true; data: AgentEstimate } | { success: false; error: z.ZodError } {
  return AgentEstimateSchema.safeParse(data);
}

export function safeParseLayer2Output(
  data: unknown
): { success: true; data: Layer2Output } | { success: false; error: z.ZodError } {
  return Layer2OutputSchema.safeParse(data);
}

// ============================================================
// Layer 3: Round 1 - Steel-Manning Types
// ============================================================

export const SteelManSchema = z.object({
  targetAgent: AgentPersonaIdSchema,
  theirEstimate: z.number().min(0).max(1),
  strongestCase: z.string().min(100),
});

export const DefenseSchema = z.object({
  responseToSteelMan: z.string().min(50),
  updatedEstimate: z.number().min(0).max(1),
  updateReason: z.string(),
});

export const SteelManExchangeSchema = z.object({
  agentId: AgentPersonaIdSchema,
  agentName: z.string(),
  originalEstimate: z.number().min(0).max(1),
  steelMan: SteelManSchema,
  defense: DefenseSchema,
});

export type SteelMan = z.infer<typeof SteelManSchema>;
export type Defense = z.infer<typeof DefenseSchema>;
export type SteelManExchange = z.infer<typeof SteelManExchangeSchema>;

export const Round1OutputSchema = z.object({
  exchanges: z.array(SteelManExchangeSchema).min(3).max(5),
  estimatesAfterRound: z.record(AgentPersonaIdSchema, z.number().min(0).max(1)),
});

export type Round1Output = z.infer<typeof Round1OutputSchema>;

// ============================================================
// Layer 3: Round 2 - Adversarial Injection Types
// ============================================================

export const DevilsAdvocateOutputSchema = z.object({
  consensusValue: z.number().min(0).max(1),
  tooHighArguments: z.array(z.string()).min(1),
  tooLowArguments: z.array(z.string()).min(1),
  blindSpots: z.array(z.string()),
  mostDangerousAssumption: z.string(),
});

export type DevilsAdvocateOutput = z.infer<typeof DevilsAdvocateOutputSchema>;

export const PreMortemFailureModeSchema = z.object({
  whatActuallyHappened: z.string(),
  missedSignals: z.array(z.string()),
  wrongAssumptions: z.array(z.string()),
});

export const PreMortemOutputSchema = z.object({
  ifConsensusWasTooHigh: PreMortemFailureModeSchema,
  ifConsensusWasTooLow: PreMortemFailureModeSchema,
  mostVulnerableAssumption: z.string(),
});

export type PreMortemFailureMode = z.infer<typeof PreMortemFailureModeSchema>;
export type PreMortemOutput = z.infer<typeof PreMortemOutputSchema>;

export const Round2OutputSchema = z.object({
  devilsAdvocate: DevilsAdvocateOutputSchema,
  preMortem: PreMortemOutputSchema,
});

export type Round2Output = z.infer<typeof Round2OutputSchema>;

// ============================================================
// Layer 3: Round 3 - Bayesian Update Types
// ============================================================

export const BayesianUpdateSchema = z.object({
  agentId: AgentPersonaIdSchema,
  agentName: z.string(),
  previousEstimate: z.number().min(0).max(1),
  finalEstimate: z.number().min(0).max(1),
  delta: z.number(),
  mostInfluentialArgument: z.string(),
  updateReasoning: z.string(),
  remainingDisagreement: z.string(),
});

export type BayesianUpdate = z.infer<typeof BayesianUpdateSchema>;

export const Round3OutputSchema = z.object({
  finalEstimates: z.array(BayesianUpdateSchema).min(3).max(5),
});

export type Round3Output = z.infer<typeof Round3OutputSchema>;

// ============================================================
// Layer 3: Convergence Metrics Types
// ============================================================

export const ConvergenceMetricsSchema = z.object({
  initialVariance: z.number().min(0),
  finalVariance: z.number().min(0),
  varianceChange: z.number(), // Can be negative (divergence)
  convergenceScore: z.number().min(0).max(1),
  convergenceInterpretation: z.enum([
    "strong_convergence",
    "moderate_convergence",
    "no_change",
    "divergence",
  ]),
});

export type ConvergenceMetrics = z.infer<typeof ConvergenceMetricsSchema>;

// ============================================================
// Layer 3: Complete Output Type
// ============================================================

export const Layer3MetadataSchema = z.object({
  round1DurationMs: z.number(),
  round2DurationMs: z.number(),
  round3DurationMs: z.number(),
  totalDurationMs: z.number(),
  tokensUsed: z.number(),
  successfulAgents: z.number(),
  failedAgents: z.number(),
});

export type Layer3Metadata = z.infer<typeof Layer3MetadataSchema>;

export const Layer3OutputSchema = z.object({
  round1: Round1OutputSchema,
  round2: Round2OutputSchema,
  round3: Round3OutputSchema,
  convergenceMetrics: ConvergenceMetricsSchema,
  metadata: Layer3MetadataSchema,
});

export type Layer3Output = z.infer<typeof Layer3OutputSchema>;

// ============================================================
// Layer 3: Context and Step Types
// ============================================================

export interface Layer3Context {
  forecastId: string;
  reasoningModel: string;
  onProgress?: (step: Layer3Step, detail?: string) => void;
}

export type Layer3Step =
  | "debate_start"
  | "round1_start"
  | "round1_agent"
  | "round1_complete"
  | "round2_start"
  | "devils_advocate"
  | "pre_mortem"
  | "round2_complete"
  | "round3_start"
  | "round3_agent"
  | "round3_complete"
  | "convergence_calculation"
  | "layer3_complete";

// ============================================================
// Layer 3: Error Class
// ============================================================

export class Layer3Error extends Error {
  constructor(
    message: string,
    public step: string,
    public round: 1 | 2 | 3,
    public recoverable: boolean = false,
    public cause?: Error
  ) {
    super(message);
    this.name = "Layer3Error";
  }
}

// ============================================================
// Layer 3: Progress Event Types
// ============================================================

export interface Layer3ProgressEvent {
  layer: 3;
  step: Layer3Step;
  detail?: string;
  timestamp: Date;
}

// ============================================================
// Layer 3: Safe Parse Utilities
// ============================================================

export function safeParseSteelManExchange(
  data: unknown
): { success: true; data: SteelManExchange } | { success: false; error: z.ZodError } {
  return SteelManExchangeSchema.safeParse(data);
}

export function safeParseDevilsAdvocate(
  data: unknown
): { success: true; data: DevilsAdvocateOutput } | { success: false; error: z.ZodError } {
  return DevilsAdvocateOutputSchema.safeParse(data);
}

export function safeParsePreMortem(
  data: unknown
): { success: true; data: PreMortemOutput } | { success: false; error: z.ZodError } {
  return PreMortemOutputSchema.safeParse(data);
}

export function safeParseBayesianUpdate(
  data: unknown
): { success: true; data: BayesianUpdate } | { success: false; error: z.ZodError } {
  return BayesianUpdateSchema.safeParse(data);
}

export function safeParseLayer3Output(
  data: unknown
): { success: true; data: Layer3Output } | { success: false; error: z.ZodError } {
  return Layer3OutputSchema.safeParse(data);
}

// ============================================================
// Layer 4: Black Swan Detection Types
// ============================================================

export const BlackSwanCategorySchema = z.enum([
  "geopolitical",
  "economic",
  "technological",
  "natural",
  "social",
  "other",
]);
export type BlackSwanCategory = z.infer<typeof BlackSwanCategorySchema>;

export const Layer4ProbabilityConfidenceSchema = z.enum(["very_low", "low", "medium"]);
export type Layer4ProbabilityConfidence = z.infer<typeof Layer4ProbabilityConfidenceSchema>;

export const ImpactDirectionSchema = z.enum(["increase", "decrease", "invalidate"]);
export type ImpactDirection = z.infer<typeof ImpactDirectionSchema>;

export const ScenarioSourceSchema = z.enum([
  "scenario_generation",
  "web_research",
  "cascade_analysis",
]);
export type ScenarioSource = z.infer<typeof ScenarioSourceSchema>;

export const ResearchCategorySchema = z.enum([
  "geopolitical",
  "economic",
  "technological",
  "natural",
  "social",
  "domain",
  "failures",
]);
export type ResearchCategory = z.infer<typeof ResearchCategorySchema>;

// ============================================================
// Layer 4: Scenario Generation Types (Phase 1)
// ============================================================

export const GeneratedScenarioSchema = z.object({
  id: z.string(),
  description: z.string(),
  category: BlackSwanCategorySchema,
  impactDirection: ImpactDirectionSchema,
  whyOftenMissed: z.string(),
});
export type GeneratedScenario = z.infer<typeof GeneratedScenarioSchema>;

export const ScenarioGenerationOutputSchema = z.object({
  scenarios: z.array(GeneratedScenarioSchema),
});
export type ScenarioGenerationOutput = z.infer<typeof ScenarioGenerationOutputSchema>;

// ============================================================
// Layer 4: Research Planning & Results Types (Phase 2-3)
// ============================================================

export const PlannedBlackSwanSearchSchema = z.object({
  id: z.string(),
  query: z.string(),
  category: ResearchCategorySchema,
  priority: z.enum(["high", "medium"]),
});
export type PlannedBlackSwanSearch = z.infer<typeof PlannedBlackSwanSearchSchema>;

export const BlackSwanResearchPlanOutputSchema = z.object({
  searches: z.array(PlannedBlackSwanSearchSchema),
  categoryCoverage: z.object({
    geopolitical: z.number(),
    economic: z.number(),
    technological: z.number(),
    natural: z.number(),
    social: z.number(),
    domain: z.number(),
    failures: z.number(),
  }),
});
export type BlackSwanResearchPlanOutput = z.infer<typeof BlackSwanResearchPlanOutputSchema>;

export const HistoricalEventSchema = z.object({
  event: z.string(),
  date: z.string(),
  wasAnticipated: z.boolean(),
  warningSigns: z.array(z.string()),
  analogueToQuestion: z.string(),
  source: z.string(),
  url: z.string().optional(),
});
export type HistoricalEvent = z.infer<typeof HistoricalEventSchema>;

export const ExpertAnalysisSchema = z.object({
  source: z.string(),
  underweightedRisks: z.array(z.string()),
  url: z.string().optional(),
});
export type ExpertAnalysis = z.infer<typeof ExpertAnalysisSchema>;

export const BlackSwanSearchResultSchema = z.object({
  searchId: z.string(),
  query: z.string(),
  category: ResearchCategorySchema,
  events: z.array(HistoricalEventSchema),
  expertAnalysis: z.array(ExpertAnalysisSchema),
  newScenarios: z.array(z.string()),
  errorKind: z
    .enum([
      "provider",
      "rate_limit",
      "auth",
      "quota",
      "network",
      "model_unavailable",
      "configuration",
      "unknown",
    ])
    .optional(),
  errorMessage: z.string().optional(),
  errorStatusCode: z.number().optional(),
});
export type BlackSwanSearchResult = z.infer<typeof BlackSwanSearchResultSchema>;

// ============================================================
// Layer 4: Gap Evaluation Types (Phase 4)
// ============================================================

export const Layer4CoverageQualitySchema = z.enum(["good", "partial", "poor"]);
export type Layer4CoverageQuality = z.infer<typeof Layer4CoverageQualitySchema>;

export const Layer4GapEvaluationOutputSchema = z.object({
  coverage: z.object({
    geopolitical: Layer4CoverageQualitySchema,
    economic: Layer4CoverageQualitySchema,
    technological: Layer4CoverageQualitySchema,
    natural: Layer4CoverageQualitySchema,
    social: Layer4CoverageQualitySchema,
  }),
  gaps: z.array(
    z.object({
      category: z.string(),
      suggestedSearch: z.string(),
    })
  ),
  newScenariosFromResearch: z.array(z.string()),
  recommendation: z.enum(["proceed", "search_more"]),
});
export type Layer4GapEvaluationOutput = z.infer<typeof Layer4GapEvaluationOutputSchema>;

// ============================================================
// Layer 4: Tail Risk Assessment Types (Phase 5)
// ============================================================

export const TailRiskAssessmentSchema = z.object({
  scenarioId: z.string(),
  probability: z.number().min(0).max(1),
  confidence: Layer4ProbabilityConfidenceSchema,
  impactDirection: ImpactDirectionSchema,
  impactMagnitude: z.number().min(0).max(1),
  reasoning: z.string(),
});
export type TailRiskAssessment = z.infer<typeof TailRiskAssessmentSchema>;

export const AggregateTailRiskSchema = z.object({
  leftTail: z.number().min(0).max(1),
  rightTail: z.number().min(0).max(1),
});
export type AggregateTailRisk = z.infer<typeof AggregateTailRiskSchema>;

export const TailRiskOutputSchema = z.object({
  assessments: z.array(TailRiskAssessmentSchema),
  aggregateTailRisk: AggregateTailRiskSchema,
});
export type TailRiskOutput = z.infer<typeof TailRiskOutputSchema>;

// ============================================================
// Layer 4: Cascade Analysis Types (Phase 6)
// ============================================================

export const BlackSwanCascadeSchema = z.object({
  scenarioId: z.string(),
  cascades: z.array(z.string()),
});
export type BlackSwanCascade = z.infer<typeof BlackSwanCascadeSchema>;

export const CascadeAnalysisOutputSchema = z.object({
  ifYes: z.array(z.string()),
  ifNo: z.array(z.string()),
  blackSwanCascades: z.array(BlackSwanCascadeSchema),
});
export type CascadeAnalysisOutput = z.infer<typeof CascadeAnalysisOutputSchema>;

// ============================================================
// Layer 4: Complete Output Types
// ============================================================

export const BlackSwanScenarioSchema = z.object({
  id: z.string(),
  description: z.string(),
  category: BlackSwanCategorySchema,
  probability: z.number().min(0).max(1),
  probabilityConfidence: Layer4ProbabilityConfidenceSchema,
  impactDirection: ImpactDirectionSchema,
  impactMagnitude: z.number().min(0).max(1),
  reasoning: z.string(),
  source: ScenarioSourceSchema,
  whyOftenMissed: z.string().optional(),
  historicalPrecedents: z.array(z.string()).optional(),
});
export type BlackSwanScenario = z.infer<typeof BlackSwanScenarioSchema>;

export const TailDistributionAdjustmentSchema = z.object({
  direction: z.enum(["left_tail", "right_tail"]),
  magnitude: z.number().min(0).max(0.5),
  reason: z.string(),
});
export type TailDistributionAdjustment = z.infer<typeof TailDistributionAdjustmentSchema>;

export const IntegrationRecommendationsSchema = z.object({
  highImpactScenarios: z.array(z.string()),
  tailDistributionAdjustments: z.array(TailDistributionAdjustmentSchema),
});
export type IntegrationRecommendations = z.infer<typeof IntegrationRecommendationsSchema>;

export const Layer4MetadataSchema = z.object({
  scenarioGenerationDurationMs: z.number(),
  researchDurationMs: z.number(),
  assessmentDurationMs: z.number(),
  totalDurationMs: z.number(),
  tokensUsed: z.number(),
  totalSearches: z.number(),
  successfulSearches: z.number(),
  researchRounds: z.number(),
});
export type Layer4Metadata = z.infer<typeof Layer4MetadataSchema>;

export const Layer4OutputSchema = z.object({
  scenarios: z.array(BlackSwanScenarioSchema),
  cascadeAnalysis: CascadeAnalysisOutputSchema,
  integrationRecommendations: IntegrationRecommendationsSchema,
  researchFindings: z.object({
    historicalEvents: z.array(HistoricalEventSchema),
    expertAnalyses: z.array(ExpertAnalysisSchema),
  }),
  metadata: Layer4MetadataSchema,
});
export type Layer4Output = z.infer<typeof Layer4OutputSchema>;

// ============================================================
// Layer 4: Context and Step Types
// ============================================================

export interface Layer4Context {
  forecastId: string;
  webResearchModel: string;
  reasoningModel: string;
  onProgress?: (step: Layer4Step, detail?: string) => void;
}

export type Layer4Step =
  | "blackswan_start"
  | "scenario_generation"
  | "research_planning"
  | "research_batch"
  | "research_search"
  | "gap_evaluation"
  | "gap_filling"
  | "tail_risk_assessment"
  | "cascade_analysis"
  | "integration_prep"
  | "layer4_complete";

// ============================================================
// Layer 4: Error Class
// ============================================================

export class Layer4Error extends Error {
  constructor(
    message: string,
    public step: string,
    public phase: 1 | 2 | 3 | 4 | 5 | 6 | 7,
    public recoverable: boolean = false,
    public cause?: Error
  ) {
    super(message);
    this.name = "Layer4Error";
  }
}

// ============================================================
// Layer 4: Progress Event Types
// ============================================================

export interface Layer4ProgressEvent {
  layer: 4;
  step: Layer4Step;
  detail?: string;
  timestamp: Date;
}

// ============================================================
// Layer 4: Safe Parse Utilities
// ============================================================

export function safeParseScenarioGeneration(
  data: unknown
): { success: true; data: ScenarioGenerationOutput } | { success: false; error: z.ZodError } {
  return ScenarioGenerationOutputSchema.safeParse(data);
}

export function safeParseBlackSwanResearchPlan(
  data: unknown
): { success: true; data: BlackSwanResearchPlanOutput } | { success: false; error: z.ZodError } {
  return BlackSwanResearchPlanOutputSchema.safeParse(data);
}

export function safeParseBlackSwanSearchResult(
  data: unknown
): { success: true; data: BlackSwanSearchResult } | { success: false; error: z.ZodError } {
  return BlackSwanSearchResultSchema.safeParse(data);
}

export function safeParseLayer4GapEvaluation(
  data: unknown
): { success: true; data: Layer4GapEvaluationOutput } | { success: false; error: z.ZodError } {
  return Layer4GapEvaluationOutputSchema.safeParse(data);
}

export function safeParseTailRiskOutput(
  data: unknown
): { success: true; data: TailRiskOutput } | { success: false; error: z.ZodError } {
  return TailRiskOutputSchema.safeParse(data);
}

export function safeParseCascadeAnalysis(
  data: unknown
): { success: true; data: CascadeAnalysisOutput } | { success: false; error: z.ZodError } {
  return CascadeAnalysisOutputSchema.safeParse(data);
}

export function safeParseLayer4Output(
  data: unknown
): { success: true; data: Layer4Output } | { success: false; error: z.ZodError } {
  return Layer4OutputSchema.safeParse(data);
}

// ============================================================
// Layer 5: Calibration & Distribution Synthesis Types
// ============================================================

// Core Aggregation Types
export const Layer5AggregationSchema = z.object({
  rawMedian: z.number().min(0).max(1),
  rawMean: z.number().min(0).max(1),
  rawStdDev: z.number().min(0).max(1),
  agentEstimates: z.array(
    z.object({
      agentId: z.string(),
      estimate: z.number().min(0).max(1),
      weight: z.number().min(0).max(1).default(1),
    })
  ),
  outlierAgents: z.array(z.string()),
  effectiveSampleSize: z.number().min(1),
});
export type Layer5Aggregation = z.infer<typeof Layer5AggregationSchema>;

// Calibration Types
export const TemperatureScalingParamsSchema = z.object({
  temperature: z.number().min(0.5).max(1.0),
  shrinkageTarget: z.number().min(0).max(1).default(0.5),
  scaledEstimate: z.number().min(0).max(1),
  shrinkageApplied: z.number(),
});
export type TemperatureScalingParams = z.infer<typeof TemperatureScalingParamsSchema>;

export const ExtremizationParamsSchema = z.object({
  convergenceFactor: z.number().min(0).max(2),
  extremizationD: z.number().min(0).max(2),
  extremizedEstimate: z.number().min(0).max(1),
  direction: z.enum(["toward_extreme", "toward_center", "neutral"]),
});
export type ExtremizationParams = z.infer<typeof ExtremizationParamsSchema>;

// Confidence Interval Types
export const ConfidenceIntervalSchema = z.object({
  lower: z.number().min(0).max(1),
  upper: z.number().min(0).max(1),
  level: z.number().min(0).max(1),
});
export type ConfidenceInterval = z.infer<typeof ConfidenceIntervalSchema>;

export const Layer5ConfidenceIntervalsSchema = z.object({
  ci50: ConfidenceIntervalSchema,
  ci90: ConfidenceIntervalSchema,
  ci95: ConfidenceIntervalSchema.optional(),
  interquartileRange: z.number().min(0).max(1),
  agentAgreementLevel: z.enum(["high", "medium", "low"]),
});
export type Layer5ConfidenceIntervals = z.infer<typeof Layer5ConfidenceIntervalsSchema>;

// Tail Integration Types
export const TailIntegrationResultSchema = z.object({
  originalCI90: ConfidenceIntervalSchema,
  adjustedCI90: ConfidenceIntervalSchema,
  leftTailAdjustment: z.number(),
  rightTailAdjustment: z.number(),
  blackSwanScenarioCount: z.number(),
  highImpactScenarioCount: z.number(),
  tailRiskSummary: z.string(),
});
export type TailIntegrationResult = z.infer<typeof TailIntegrationResultSchema>;

// Distribution Curve Types
export const BetaDistributionParamsSchema = z.object({
  alpha: z.number().min(0.1).max(100),
  beta: z.number().min(0.1).max(100),
  mode: z.number().min(0).max(1).optional(),
  variance: z.number().min(0).max(0.25),
});
export type BetaDistributionParams = z.infer<typeof BetaDistributionParamsSchema>;

export const DistributionPointSchema = z.object({
  x: z.number().min(0).max(1),
  pdf: z.number().min(0),
  cdf: z.number().min(0).max(1),
});
export type DistributionPoint = z.infer<typeof DistributionPointSchema>;

export const Layer5DistributionCurveSchema = z.object({
  betaParams: BetaDistributionParamsSchema,
  points: z.array(DistributionPointSchema),
  percentiles: z.object({
    p5: z.number().min(0).max(1),
    p10: z.number().min(0).max(1),
    p25: z.number().min(0).max(1),
    p50: z.number().min(0).max(1),
    p75: z.number().min(0).max(1),
    p90: z.number().min(0).max(1),
    p95: z.number().min(0).max(1),
  }),
});
export type Layer5DistributionCurve = z.infer<typeof Layer5DistributionCurveSchema>;

// Final Distribution Types
export const Layer5FinalDistributionSchema = z.object({
  pointEstimate: z.number().min(0).max(1),
  ci50: ConfidenceIntervalSchema,
  ci90: ConfidenceIntervalSchema,
  distribution: Layer5DistributionCurveSchema,
  calibrationApplied: z.boolean(),
  extremizationApplied: z.boolean(),
  tailIntegrationApplied: z.boolean(),
});
export type Layer5FinalDistribution = z.infer<typeof Layer5FinalDistributionSchema>;

// Quality Metrics Types
export const Layer5QualityMetricsSchema = z.object({
  agentAgreement: z.number().min(0).max(1),
  estimateStability: z.number().min(0).max(1),
  calibrationConfidence: z.enum(["high", "medium", "low"]),
  dataQuality: z.enum(["excellent", "good", "fair", "poor"]),
  warnings: z.array(z.string()),
});
export type Layer5QualityMetrics = z.infer<typeof Layer5QualityMetricsSchema>;

// Synthesis Output Types
export const CalibrationSynthesisOutputSchema = z.object({
  methodologySummary: z.string(),
  keyFactors: z.array(
    z.object({
      factor: z.string(),
      direction: z.enum(["increases", "decreases", "uncertain"]),
      strength: z.enum(["strong", "moderate", "weak"]),
    })
  ),
  uncertaintySources: z.array(z.string()),
  confidenceStatement: z.string(),
  caveats: z.array(z.string()),
});
export type CalibrationSynthesisOutput = z.infer<typeof CalibrationSynthesisOutputSchema>;

// Complete Layer 5 Output Types
export const Layer5MetadataSchema = z.object({
  aggregationDurationMs: z.number(),
  calibrationDurationMs: z.number(),
  synthesisTokensUsed: z.number(),
  totalDurationMs: z.number(),
  stepsCompleted: z.array(z.string()),
});
export type Layer5Metadata = z.infer<typeof Layer5MetadataSchema>;

export const Layer5OutputSchema = z.object({
  aggregation: Layer5AggregationSchema,
  temperatureScaling: TemperatureScalingParamsSchema,
  extremization: ExtremizationParamsSchema,
  confidenceIntervals: Layer5ConfidenceIntervalsSchema,
  tailIntegration: TailIntegrationResultSchema,
  distributionCurve: Layer5DistributionCurveSchema,
  finalDistribution: Layer5FinalDistributionSchema,
  qualityMetrics: Layer5QualityMetricsSchema,
  synthesis: CalibrationSynthesisOutputSchema,
  metadata: Layer5MetadataSchema,
});
export type Layer5Output = z.infer<typeof Layer5OutputSchema>;

// Context and Step Types
export interface Layer5Context {
  forecastId: string;
  reasoningModel: string;
  onProgress?: (step: Layer5Step, detail?: string) => void;
}

export type Layer5Step =
  | "calibration_start"
  | "median_aggregation"
  | "temperature_scaling"
  | "extremization"
  | "confidence_intervals"
  | "tail_integration"
  | "distribution_curve"
  | "synthesis"
  | "layer5_complete";

// Layer 5 Error Class
export class Layer5Error extends Error {
  constructor(
    message: string,
    public step: Layer5Step,
    public recoverable: boolean = false,
    public cause?: Error
  ) {
    super(message);
    this.name = "Layer5Error";
  }
}

// Layer 5 Progress Event Types
export interface Layer5ProgressEvent {
  layer: 5;
  step: Layer5Step;
  detail?: string;
  timestamp: Date;
}

// Layer 5 Safe Parse Utilities
export function safeParseLayer5Aggregation(
  data: unknown
): { success: true; data: Layer5Aggregation } | { success: false; error: z.ZodError } {
  return Layer5AggregationSchema.safeParse(data);
}

export function safeParseCalibrationSynthesis(
  data: unknown
): { success: true; data: CalibrationSynthesisOutput } | { success: false; error: z.ZodError } {
  return CalibrationSynthesisOutputSchema.safeParse(data);
}

export function safeParseLayer5Output(
  data: unknown
): { success: true; data: Layer5Output } | { success: false; error: z.ZodError } {
  return Layer5OutputSchema.safeParse(data);
}

// ============================================================
// MULTI-OUTCOME FORECASTING TYPES
// ============================================================

// ============================================================
// Multi-Outcome: Core Foundation Types
// ============================================================

export const QuestionTypeSchema = z.enum(["binary", "multi_outcome"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const OutcomeDefinitionSchema = z.object({
  id: z.string(),
  label: z.string().min(1).max(200),
  description: z.string().optional(),
  isOther: z.boolean().default(false),
  order: z.number().int().min(0),
});
export type OutcomeDefinition = z.infer<typeof OutcomeDefinitionSchema>;

export const OutcomeConfigSchema = z.object({
  questionType: QuestionTypeSchema,
  outcomes: z.array(OutcomeDefinitionSchema).min(2).max(8),
}).refine(
  (data) => {
    if (data.questionType === "multi_outcome") {
      const otherCount = data.outcomes.filter(o => o.isOther).length;
      return otherCount === 1;
    }
    return true;
  },
  { message: "Multi-outcome questions must have exactly one 'Other' outcome" }
);
export type OutcomeConfig = z.infer<typeof OutcomeConfigSchema>;

// Single outcome probability with confidence
export const OutcomeProbabilitySchema = z.object({
  outcomeId: z.string(),
  probability: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  reasoning: z.string().optional(),
});
export type OutcomeProbability = z.infer<typeof OutcomeProbabilitySchema>;

// Full distribution across all outcomes (must sum to 1)
export const ProbabilityDistributionSchema = z.object({
  outcomes: z.array(OutcomeProbabilitySchema),
  entropyScore: z.number().optional(),
  dominantOutcome: z.string().optional(),
}).refine(
  (data) => {
    const sum = data.outcomes.reduce((acc, o) => acc + o.probability, 0);
    return Math.abs(sum - 1.0) < 0.01; // Allow small floating point error
  },
  { message: "Probabilities must sum to 1.0" }
);
export type ProbabilityDistribution = z.infer<typeof ProbabilityDistributionSchema>;

// ============================================================
// Multi-Outcome: Layer 1 Decomposition Types
// ============================================================

export const OutcomeReferenceClassSchema = z.object({
  description: z.string(),
  historicalRate: z.number().min(0).max(1),
  sampleSize: z.number().optional(),
  relevanceScore: z.number().min(0).max(1),
  source: z.string().optional(),
  url: z.string().optional(),
});
export type OutcomeReferenceClass = z.infer<typeof OutcomeReferenceClassSchema>;

export const OutcomeBaseRateSchema = z.object({
  outcomeId: z.string(),
  baseRate: z.number().min(0).max(1),
  referenceClasses: z.array(OutcomeReferenceClassSchema),
  reasoning: z.string(),
  researchQueries: z.array(z.string()).optional(),
});
export type OutcomeBaseRate = z.infer<typeof OutcomeBaseRateSchema>;

export const SharedFactorSchema = z.object({
  factor: z.string(),
  affectedOutcomes: z.array(z.string()),
  direction: z.enum(["increases", "decreases", "mixed"]),
  magnitude: z.enum(["low", "medium", "high"]),
  reasoning: z.string().optional(),
});
export type SharedFactor = z.infer<typeof SharedFactorSchema>;

export const MultiOutcomeSubQuestionSchema = z.object({
  question: z.string(),
  relevantOutcomes: z.array(z.string()),
  importance: z.enum(["critical", "important", "supplementary"]),
});
export type MultiOutcomeSubQuestion = z.infer<typeof MultiOutcomeSubQuestionSchema>;

export const MultiOutcomeLayer1OutputSchema = z.object({
  parsedQuestion: z.object({
    originalQuestion: z.string(),
    clarifiedQuestion: z.string(),
    timeHorizon: z.string(),
    resolutionCriteria: z.array(z.string()),
    currentState: z.string().optional(),
  }),
  outcomeAnalysis: z.array(OutcomeBaseRateSchema),
  sharedFactors: z.array(SharedFactorSchema),
  initialDistribution: ProbabilityDistributionSchema,
  subQuestions: z.array(MultiOutcomeSubQuestionSchema),
  researchMetadata: ResearchMetadataSchema.optional(),
});
export type MultiOutcomeLayer1Output = z.infer<typeof MultiOutcomeLayer1OutputSchema>;

// ============================================================
// Multi-Outcome: Layer 2 Swarm Types
// ============================================================

export const SwarmAgentDistributionSchema = z.object({
  agentId: z.string(),
  agentPersona: z.string(),
  distribution: ProbabilityDistributionSchema,
  methodology: z.string(),
  keyAssumptions: z.array(z.string()),
  confidenceLevel: z.enum(["low", "medium", "high"]),
});
export type SwarmAgentDistribution = z.infer<typeof SwarmAgentDistributionSchema>;

export const OutcomeDisagreementSchema = z.object({
  outcomeId: z.string(),
  standardDeviation: z.number(),
  range: z.object({ min: z.number(), max: z.number() }),
  coefficientOfVariation: z.number(),
});
export type OutcomeDisagreement = z.infer<typeof OutcomeDisagreementSchema>;

export const MultiOutcomeAggregateMetricsSchema = z.object({
  jensenShannonDivergence: z.number(),
  averageEntropy: z.number(),
  consensusScore: z.number().min(0).max(1),
});
export type MultiOutcomeAggregateMetrics = z.infer<typeof MultiOutcomeAggregateMetricsSchema>;

export const MultiOutcomeLayer2OutputSchema = z.object({
  agentEstimates: z.array(SwarmAgentDistributionSchema).min(3).max(5),
  aggregatedDistribution: ProbabilityDistributionSchema,
  outcomeDisagreement: z.array(OutcomeDisagreementSchema),
  aggregateMetrics: MultiOutcomeAggregateMetricsSchema,
  metadata: Layer2MetadataSchema,
});
export type MultiOutcomeLayer2Output = z.infer<typeof MultiOutcomeLayer2OutputSchema>;

// ============================================================
// Multi-Outcome: Layer 3 Pairwise Debate Types
// ============================================================

export const PairwiseAdvocateArgumentSchema = z.object({
  argument: z.string(),
  evidenceCited: z.array(z.string()),
  strengthScore: z.number().min(0).max(1),
});
export type PairwiseAdvocateArgument = z.infer<typeof PairwiseAdvocateArgumentSchema>;

export const PairwiseJudgeAssessmentSchema = z.object({
  relativeOdds: z.number().positive(), // >1 favors A, <1 favors B
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
});
export type PairwiseJudgeAssessment = z.infer<typeof PairwiseJudgeAssessmentSchema>;

export const PairwiseDebateRoundSchema = z.object({
  roundNumber: z.number().int().positive(),
  advocateA: PairwiseAdvocateArgumentSchema,
  advocateB: PairwiseAdvocateArgumentSchema,
  judgeAssessment: PairwiseJudgeAssessmentSchema,
});
export type PairwiseDebateRound = z.infer<typeof PairwiseDebateRoundSchema>;

export const PairwiseComparisonSchema = z.object({
  id: z.string(),
  outcomeA: z.string(),
  outcomeB: z.string(),
  rounds: z.array(PairwiseDebateRoundSchema),
  finalRelativeOdds: z.number().positive(),
  convergenceAchieved: z.boolean(),
});
export type PairwiseComparison = z.infer<typeof PairwiseComparisonSchema>;

export const OtherOutcomeAnalysisSchema = z.object({
  totalOtherProbability: z.number().min(0).max(1),
  mainContributors: z.array(z.string()),
  reasoning: z.string().optional(),
});
export type OtherOutcomeAnalysis = z.infer<typeof OtherOutcomeAnalysisSchema>;

export const SynthesisMethodSchema = z.enum(["bradley_terry", "eigenvector", "log_linear"]);
export type SynthesisMethod = z.infer<typeof SynthesisMethodSchema>;

export const MultiOutcomeLayer3OutputSchema = z.object({
  pairwiseComparisons: z.array(PairwiseComparisonSchema),
  oddsMatrix: z.record(z.string(), z.record(z.string(), z.number())),
  synthesizedDistribution: ProbabilityDistributionSchema,
  synthesisMethod: SynthesisMethodSchema,
  consistencyScore: z.number().min(0).max(1),
  otherOutcomeAnalysis: OtherOutcomeAnalysisSchema.optional(),
  metadata: Layer3MetadataSchema,
});
export type MultiOutcomeLayer3Output = z.infer<typeof MultiOutcomeLayer3OutputSchema>;

// ============================================================
// Multi-Outcome: Layer 4 Black Swan Types
// ============================================================

export const ProbabilityTransferSchema = z.object({
  fromOutcome: z.string(),
  toOutcome: z.string(),
  transferAmount: z.number().min(0).max(1),
  triggerCondition: z.string(),
  likelihood: z.number().min(0).max(1),
});
export type ProbabilityTransfer = z.infer<typeof ProbabilityTransferSchema>;

export const MultiOutcomeBlackSwanScenarioSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  category: BlackSwanCategorySchema,
  probability: z.number().min(0).max(0.3), // Black swans are low probability
  probabilityTransfers: z.array(ProbabilityTransferSchema),
  resultingDistribution: ProbabilityDistributionSchema,
  warningIndicators: z.array(z.string()),
  whyOftenMissed: z.string().optional(),
});
export type MultiOutcomeBlackSwanScenario = z.infer<typeof MultiOutcomeBlackSwanScenarioSchema>;

export const OutcomeCorrelationSchema = z.object({
  outcome1: z.string(),
  outcome2: z.string(),
  correlation: z.number().min(-1).max(1), // Negative = competitive
  mechanism: z.string(),
});
export type OutcomeCorrelation = z.infer<typeof OutcomeCorrelationSchema>;

export const MultiOutcomeLayer4OutputSchema = z.object({
  scenarios: z.array(MultiOutcomeBlackSwanScenarioSchema),
  outcomeCorrelations: z.array(OutcomeCorrelationSchema),
  tailRiskAdjustedDistribution: ProbabilityDistributionSchema,
  researchFindings: z.object({
    historicalEvents: z.array(HistoricalEventSchema),
    expertAnalyses: z.array(ExpertAnalysisSchema),
  }),
  metadata: Layer4MetadataSchema,
});
export type MultiOutcomeLayer4Output = z.infer<typeof MultiOutcomeLayer4OutputSchema>;

// ============================================================
// Multi-Outcome: Layer 5 Calibration Types (Dirichlet)
// ============================================================

export const DirichletAlphaSchema = z.object({
  outcomeId: z.string(),
  alpha: z.number().positive(),
});
export type DirichletAlpha = z.infer<typeof DirichletAlphaSchema>;

export const DirichletParametersSchema = z.object({
  alphas: z.array(DirichletAlphaSchema),
  concentrationSum: z.number().positive(),
});
export type DirichletParameters = z.infer<typeof DirichletParametersSchema>;

export const OutcomeIntervalSchema = z.object({
  outcomeId: z.string(),
  pointEstimate: z.number().min(0).max(1),
  ci50: z.object({ lower: z.number(), upper: z.number() }),
  ci90: z.object({ lower: z.number(), upper: z.number() }),
});
export type OutcomeInterval = z.infer<typeof OutcomeIntervalSchema>;

export const MultiOutcomeCalibrationMetricsSchema = z.object({
  effectiveSampleSize: z.number().positive(),
  overconfidenceAdjustment: z.number(),
  entropyRatio: z.number().min(0).max(1),
});
export type MultiOutcomeCalibrationMetrics = z.infer<typeof MultiOutcomeCalibrationMetricsSchema>;

export const LayerDistributionProgressionSchema = z.object({
  layer: z.string(),
  distribution: ProbabilityDistributionSchema,
  majorShift: z.string().optional(),
});
export type LayerDistributionProgression = z.infer<typeof LayerDistributionProgressionSchema>;

export const MultiOutcomeLayer5OutputSchema = z.object({
  finalDistribution: ProbabilityDistributionSchema,
  dirichletParams: DirichletParametersSchema,
  outcomeIntervals: z.array(OutcomeIntervalSchema),
  calibrationMetrics: MultiOutcomeCalibrationMetricsSchema,
  layerProgression: z.array(LayerDistributionProgressionSchema),
  synthesis: CalibrationSynthesisOutputSchema,
  metadata: Layer5MetadataSchema,
});
export type MultiOutcomeLayer5Output = z.infer<typeof MultiOutcomeLayer5OutputSchema>;

// ============================================================
// Multi-Outcome: Safe Parse Utilities
// ============================================================

export function safeParseOutcomeConfig(
  data: unknown
): { success: true; data: OutcomeConfig } | { success: false; error: z.ZodError } {
  return OutcomeConfigSchema.safeParse(data);
}

export function safeParseProbabilityDistribution(
  data: unknown
): { success: true; data: ProbabilityDistribution } | { success: false; error: z.ZodError } {
  return ProbabilityDistributionSchema.safeParse(data);
}

export function safeParseMultiOutcomeLayer1Output(
  data: unknown
): { success: true; data: MultiOutcomeLayer1Output } | { success: false; error: z.ZodError } {
  return MultiOutcomeLayer1OutputSchema.safeParse(data);
}

export function safeParseMultiOutcomeLayer2Output(
  data: unknown
): { success: true; data: MultiOutcomeLayer2Output } | { success: false; error: z.ZodError } {
  return MultiOutcomeLayer2OutputSchema.safeParse(data);
}

export function safeParseMultiOutcomeLayer3Output(
  data: unknown
): { success: true; data: MultiOutcomeLayer3Output } | { success: false; error: z.ZodError } {
  return MultiOutcomeLayer3OutputSchema.safeParse(data);
}

export function safeParseMultiOutcomeLayer4Output(
  data: unknown
): { success: true; data: MultiOutcomeLayer4Output } | { success: false; error: z.ZodError } {
  return MultiOutcomeLayer4OutputSchema.safeParse(data);
}

export function safeParseMultiOutcomeLayer5Output(
  data: unknown
): { success: true; data: MultiOutcomeLayer5Output } | { success: false; error: z.ZodError } {
  return MultiOutcomeLayer5OutputSchema.safeParse(data);
}

// ============================================================
// Multi-Outcome: Type Guards
// ============================================================

export function isBinaryForecast(questionType: string): questionType is "binary" {
  return questionType === "binary";
}

export function isMultiOutcomeForecast(questionType: string): questionType is "multi_outcome" {
  return questionType === "multi_outcome";
}

export function isBinaryDistribution(dist: unknown): dist is Layer5FinalDistribution {
  return (
    typeof dist === "object" &&
    dist !== null &&
    "pointEstimate" in dist &&
    typeof (dist as Record<string, unknown>).pointEstimate === "number"
  );
}

export function isMultiOutcomeDistribution(dist: unknown): dist is ProbabilityDistribution {
  return (
    typeof dist === "object" &&
    dist !== null &&
    "outcomes" in dist &&
    Array.isArray((dist as Record<string, unknown>).outcomes)
  );
}

// ============================================================
// Multi-Outcome: Utility Functions
// ============================================================

/**
 * Normalize an array of probabilities to sum to 1.0
 */
export function normalizeProbabilities(
  probs: { outcomeId: string; probability: number }[]
): OutcomeProbability[] {
  const sum = probs.reduce((acc, p) => acc + p.probability, 0);
  if (sum === 0) {
    // Equal distribution if all zero
    const equalProb = 1 / probs.length;
    return probs.map(p => ({
      outcomeId: p.outcomeId,
      probability: equalProb,
      confidence: 0.5,
    }));
  }
  return probs.map(p => ({
    outcomeId: p.outcomeId,
    probability: p.probability / sum,
    confidence: 0.7,
  }));
}

/**
 * Calculate Shannon entropy of a probability distribution
 */
export function calculateEntropy(distribution: ProbabilityDistribution): number {
  return -distribution.outcomes.reduce((sum, o) => {
    if (o.probability <= 0) return sum;
    return sum + o.probability * Math.log2(o.probability);
  }, 0);
}

/**
 * Calculate maximum possible entropy for N outcomes
 */
export function maxEntropy(numOutcomes: number): number {
  return Math.log2(numOutcomes);
}

/**
 * Generate all pairwise combinations of outcomes
 */
export function generateAllPairs(
  outcomes: OutcomeDefinition[]
): [OutcomeDefinition, OutcomeDefinition][] {
  const pairs: [OutcomeDefinition, OutcomeDefinition][] = [];
  for (let i = 0; i < outcomes.length; i++) {
    for (let j = i + 1; j < outcomes.length; j++) {
      pairs.push([outcomes[i], outcomes[j]]);
    }
  }
  return pairs;
}

/**
 * Calculate number of pairwise comparisons needed
 */
export function pairwiseComparisonCount(numOutcomes: number): number {
  return (numOutcomes * (numOutcomes - 1)) / 2;
}

// ============================================================
// Enhanced SafeParse with Logging
// ============================================================

import {
  logZodValidationError,
  createLogContext,
  type LLMParseContext,
} from "./llm-error-logger";

export interface SafeParseOptions {
  context: LLMParseContext;
  rawContent?: string;
  logOnError?: boolean;
}

export type SafeParseResultWithLogging<T> =
  | { success: true; data: T }
  | { success: false; error: z.ZodError; logged: boolean };

/**
 * Generic safeParse wrapper with comprehensive error logging
 * Use this in layer files for detailed error tracking
 */
export function safeParseWithLogging<T>(
  schema: z.ZodType<T>,
  data: unknown,
  options: SafeParseOptions
): SafeParseResultWithLogging<T> {
  const result = schema.safeParse(data);

  if (!result.success) {
    if (options.logOnError !== false) {
      logZodValidationError(options.context, result.error, data, options.rawContent);
    }
    return { success: false, error: result.error, logged: options.logOnError !== false };
  }

  return { success: true, data: result.data };
}

/**
 * Create a logged version of any safeParse function
 * Returns the original result type for backward compatibility
 */
export function withLogging<T>(
  parseResult: { success: true; data: T } | { success: false; error: z.ZodError },
  options: SafeParseOptions,
  data?: unknown
): { success: true; data: T } | { success: false; error: z.ZodError } {
  if (!parseResult.success && options.logOnError !== false) {
    logZodValidationError(options.context, parseResult.error, data, options.rawContent);
  }
  return parseResult;
}

// Re-export context creator for convenience
export { createLogContext, type LLMParseContext } from "./llm-error-logger";

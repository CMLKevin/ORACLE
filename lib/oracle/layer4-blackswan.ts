import { callReasoningModel, callWebResearchModel, extractJson, OpenRouterApiError } from "../openrouter";
import {
  Layer4Context,
  Layer4Output,
  Layer4Error,
  Layer4Step,
  Layer1Output,
  Layer3Output,
  GeneratedScenario,
  ScenarioGenerationOutput,
  PlannedBlackSwanSearch,
  BlackSwanResearchPlanOutput,
  BlackSwanSearchResult,
  HistoricalEvent,
  ExpertAnalysis,
  Layer4GapEvaluationOutput,
  TailRiskOutput,
  TailRiskAssessment,
  AggregateTailRisk,
  CascadeAnalysisOutput,
  BlackSwanScenario,
  TailDistributionAdjustment,
  IntegrationRecommendations,
  Layer4Metadata,
  BlackSwanCategory,
  ResearchCategory,
  SearchErrorKind,
  // Multi-outcome types
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer3Output,
  MultiOutcomeLayer4Output,
  MultiOutcomeBlackSwanScenario,
  OutcomeCorrelation,
  ProbabilityDistribution,
  OutcomeDefinition,
  ProbabilityTransfer,
  normalizeProbabilities,
} from "./types";
import {
  SCENARIO_GENERATION_SYSTEM,
  scenarioGenerationUser,
  BLACKSWAN_RESEARCH_PLANNING_SYSTEM,
  blackSwanResearchPlanningUser,
  blackSwanSearchUser,
  BLACKSWAN_GAP_EVALUATION_SYSTEM,
  blackSwanGapEvaluationUser,
  TAIL_RISK_ASSESSMENT_SYSTEM,
  tailRiskAssessmentUser,
  CASCADE_ANALYSIS_SYSTEM,
  cascadeAnalysisUser,
  calculateConsensus,
  // Multi-outcome prompts
  MULTI_OUTCOME_BLACKSWAN_SCENARIO_SYSTEM,
  multiOutcomeBlackSwanScenarioUser,
  MULTI_OUTCOME_CORRELATION_SYSTEM,
  multiOutcomeCorrelationUser,
  MULTI_OUTCOME_TAIL_ADJUSTMENT_SYSTEM,
  multiOutcomeTailAdjustmentUser,
} from "./prompts";
import { createScopedLogger } from "./terminal-ui";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER4 === "true" || process.env.DEBUG === "true";
const layerLogger = createScopedLogger({ scope: "LAYER4", debug: DEBUG });

function debugLog(context: string, message: string, data?: unknown): void {
  layerLogger.debug(context, message, data);
}

function debugError(context: string, message: string, error?: unknown): void {
  layerLogger.error(context, message, error);
}

// ============================================================
// Configuration
// ============================================================

const CONFIG = {
  // Research loop settings - DOUBLED for comprehensive tail risk analysis
  maxResearchRounds: 5,        // Increased from 3
  parallelBatchSize: 8,        // Increased from 5
  maxTotalSearches: 40,        // Doubled from 20
  minSearchesBeforeEvaluation: 8,

  // Scenario settings
  minScenariosRequired: 5,
  maxScenarios: 15,
  targetScenarioCount: 10,

  // Model settings
  maxReasoningTokens: 4096,
  maxWebResearchTokens: 8192,
  temperature: 0.7,
  scenarioTemperature: 0.8, // Slightly higher for creative scenario generation

  // Timeout settings (ms)
  scenarioGenerationTimeout: 60000,
  researchPlanningTimeout: 45000,
  singleSearchTimeout: 30000,
  gapEvaluationTimeout: 45000,
  tailRiskTimeout: 60000,
  cascadeAnalysisTimeout: 45000,
};

// ============================================================
// Helper Functions
// ============================================================

/**
 * Calculate median of an array of numbers
 */
function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0.5;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Generate a unique ID for scenarios
 */
function generateScenarioId(prefix: string, index: number): string {
  return `${prefix}${index + 1}`;
}

/**
 * Clamp a number between min and max
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Find relevant historical precedents for a scenario description
 */
function findRelevantPrecedents(
  description: string,
  historicalEvents: HistoricalEvent[],
  maxPrecedents: number = 3
): string[] {
  // Simple keyword matching - could be enhanced with embeddings
  const descWords = description.toLowerCase().split(/\s+/);

  const scored = historicalEvents.map(event => {
    const eventWords = `${event.event} ${event.analogueToQuestion}`.toLowerCase().split(/\s+/);
    const overlap = descWords.filter(w => eventWords.includes(w)).length;
    return { event, score: overlap };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPrecedents)
    .filter(s => s.score > 0)
    .map(s => `${s.event.event} (${s.event.date})`);
}

// ============================================================
// Fallback Functions
// ============================================================

/**
 * Create fallback scenarios when scenario generation fails
 */
function createFallbackScenarios(): GeneratedScenario[] {
  return [
    {
      id: "bs_fallback_1",
      description: "Major geopolitical crisis or conflict escalation that fundamentally alters the strategic landscape",
      category: "geopolitical" as BlackSwanCategory,
      impactDirection: "invalidate",
      whyOftenMissed: "Geopolitical tail risks are systematically underweighted because they're uncomfortable to model and experts face reputational risk from predicting them",
    },
    {
      id: "bs_fallback_2",
      description: "Financial system disruption or liquidity crisis triggering contagion effects",
      category: "economic" as BlackSwanCategory,
      impactDirection: "decrease",
      whyOftenMissed: "Financial crises are rarely predicted because the exact trigger is unknowable and models assume continuity",
    },
    {
      id: "bs_fallback_3",
      description: "Unexpected technological breakthrough that dramatically accelerates or disrupts the timeline",
      category: "technological" as BlackSwanCategory,
      impactDirection: "increase",
      whyOftenMissed: "Technology S-curves are hard to predict - progress appears linear until an inflection point",
    },
    {
      id: "bs_fallback_4",
      description: "Natural disaster, pandemic, or climate event with widespread systemic impact",
      category: "natural" as BlackSwanCategory,
      impactDirection: "invalidate",
      whyOftenMissed: "Natural events are seen as exogenous and 'acts of God' - not incorporated into base case forecasts",
    },
    {
      id: "bs_fallback_5",
      description: "Social or political upheaval causing rapid policy reversal or institutional change",
      category: "social" as BlackSwanCategory,
      impactDirection: "decrease",
      whyOftenMissed: "Social dynamics are nonlinear - opinion can shift faster than gradual trend models predict",
    },
  ];
}

/**
 * Create fallback research plan when planning fails
 */
function createFallbackResearchPlan(): BlackSwanResearchPlanOutput {
  return {
    searches: [
      { id: "bs_s1", query: "historical black swan events unexpected geopolitical", category: "geopolitical" as ResearchCategory, priority: "high" },
      { id: "bs_s2", query: "financial crisis prediction failures history", category: "economic" as ResearchCategory, priority: "high" },
      { id: "bs_s3", query: "technology disruption unexpected breakthrough history", category: "technological" as ResearchCategory, priority: "high" },
      { id: "bs_s4", query: "pandemic natural disaster unexpected impact forecast", category: "natural" as ResearchCategory, priority: "medium" },
      { id: "bs_s5", query: "social movement political shift unexpected rapid", category: "social" as ResearchCategory, priority: "medium" },
      { id: "bs_s6", query: "forecasting failures prediction market postmortem", category: "failures" as ResearchCategory, priority: "high" },
    ],
    categoryCoverage: {
      geopolitical: 1,
      economic: 1,
      technological: 1,
      natural: 1,
      social: 1,
      domain: 0,
      failures: 1,
    },
  };
}

/**
 * Create fallback tail risk output when assessment fails
 */
function createFallbackTailRiskOutput(
  scenarios: Array<{ id: string; description: string; category: string; impactDirection: string }>
): TailRiskOutput {
  const assessments: TailRiskAssessment[] = scenarios.map(s => ({
    scenarioId: s.id,
    probability: 0.05,
    confidence: "very_low" as const,
    impactDirection: s.impactDirection as "increase" | "decrease" | "invalidate",
    impactMagnitude: 0.2,
    reasoning: "Default assessment due to analysis failure - using conservative estimates",
  }));

  return {
    assessments,
    aggregateTailRisk: {
      leftTail: 0.05,
      rightTail: 0.05,
    },
  };
}

/**
 * Create fallback cascade analysis output
 */
function createFallbackCascadeOutput(): CascadeAnalysisOutput {
  return {
    ifYes: ["Cascade analysis failed - unable to determine downstream effects"],
    ifNo: ["Cascade analysis failed - unable to determine downstream effects"],
    blackSwanCascades: [],
  };
}

// ============================================================
// Phase 1: Scenario Generation
// ============================================================

/**
 * Generate black swan scenarios
 */
async function runScenarioGeneration(
  ctx: Layer4Context,
  mainQuestion: string,
  timeframe: string,
  currentEstimate?: number
): Promise<{ scenarios: GeneratedScenario[]; tokens: number }> {
  const startTime = Date.now();

  debugLog("runScenarioGeneration", "Starting scenario generation", {
    mainQuestion: mainQuestion.substring(0, 100),
    timeframe,
    currentEstimate,
  });

  ctx.onProgress?.("scenario_generation", "Generating black swan scenarios...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      SCENARIO_GENERATION_SYSTEM,
      scenarioGenerationUser(mainQuestion, timeframe, currentEstimate),
      {
        temperature: CONFIG.scenarioTemperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    const parsed = extractJson<ScenarioGenerationOutput>(result.content);

    if (!parsed?.scenarios || parsed.scenarios.length < CONFIG.minScenariosRequired) {
      debugError("runScenarioGeneration", "Insufficient scenarios parsed, using fallback", {
        parsedCount: parsed?.scenarios?.length || 0,
        required: CONFIG.minScenariosRequired,
      });
      return {
        scenarios: createFallbackScenarios(),
        tokens: result.usage.totalTokens,
      };
    }

    // Validate and normalize scenarios
    const validatedScenarios = parsed.scenarios
      .slice(0, CONFIG.maxScenarios)
      .map((s, i) => ({
        ...s,
        id: s.id || generateScenarioId("bs", i),
        category: validateCategory(s.category),
        impactDirection: validateImpactDirection(s.impactDirection),
      }));

    debugLog("runScenarioGeneration", "Scenario generation complete", {
      count: validatedScenarios.length,
      categories: validatedScenarios.map(s => s.category),
      durationMs: Date.now() - startTime,
      tokens: result.usage.totalTokens,
    });

    return {
      scenarios: validatedScenarios,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runScenarioGeneration", "Error", error);
    throw new Layer4Error(
      "Failed to generate black swan scenarios",
      "scenario_generation",
      1,
      true,
      error as Error
    );
  }
}

function validateCategory(category: string): BlackSwanCategory {
  const validCategories: BlackSwanCategory[] = ["geopolitical", "economic", "technological", "natural", "social", "other"];
  return validCategories.includes(category as BlackSwanCategory)
    ? (category as BlackSwanCategory)
    : "other";
}

function validateImpactDirection(direction: string): "increase" | "decrease" | "invalidate" {
  const validDirections = ["increase", "decrease", "invalidate"];
  return validDirections.includes(direction)
    ? (direction as "increase" | "decrease" | "invalidate")
    : "invalidate";
}

// ============================================================
// Phase 2: Research Planning
// ============================================================

/**
 * Plan research searches for black swan detection
 */
async function runResearchPlanning(
  ctx: Layer4Context,
  mainQuestion: string,
  scenarios: GeneratedScenario[]
): Promise<{ plan: BlackSwanResearchPlanOutput; tokens: number }> {
  const startTime = Date.now();

  debugLog("runResearchPlanning", "Starting research planning", {
    scenarioCount: scenarios.length,
  });

  ctx.onProgress?.("research_planning", "Planning black swan research...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      BLACKSWAN_RESEARCH_PLANNING_SYSTEM,
      blackSwanResearchPlanningUser(mainQuestion, scenarios),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    const parsed = extractJson<BlackSwanResearchPlanOutput>(result.content);

    if (!parsed?.searches || parsed.searches.length < 5) {
      debugError("runResearchPlanning", "Insufficient searches planned, using fallback", {
        parsedCount: parsed?.searches?.length || 0,
      });
      return {
        plan: createFallbackResearchPlan(),
        tokens: result.usage.totalTokens,
      };
    }

    // Validate search categories
    const validatedPlan: BlackSwanResearchPlanOutput = {
      searches: parsed.searches.slice(0, CONFIG.maxTotalSearches).map((s, i) => ({
        ...s,
        id: s.id || `bs_s${i + 1}`,
        category: validateResearchCategory(s.category),
        priority: s.priority === "high" ? "high" : "medium",
      })),
      categoryCoverage: parsed.categoryCoverage || {
        geopolitical: 0, economic: 0, technological: 0,
        natural: 0, social: 0, domain: 0, failures: 0,
      },
    };

    debugLog("runResearchPlanning", "Research planning complete", {
      searchCount: validatedPlan.searches.length,
      coverage: validatedPlan.categoryCoverage,
      durationMs: Date.now() - startTime,
      tokens: result.usage.totalTokens,
    });

    return {
      plan: validatedPlan,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runResearchPlanning", "Error", error);
    return {
      plan: createFallbackResearchPlan(),
      tokens: 0,
    };
  }
}

function validateResearchCategory(category: string): ResearchCategory {
  const validCategories: ResearchCategory[] = [
    "geopolitical", "economic", "technological", "natural", "social", "domain", "failures"
  ];
  return validCategories.includes(category as ResearchCategory)
    ? (category as ResearchCategory)
    : "domain";
}

// ============================================================
// Phase 3: Parallel Research Execution
// ============================================================

/**
 * Execute a single search
 */
async function executeSingleSearch(
  ctx: Layer4Context,
  search: PlannedBlackSwanSearch,
  questionBrief: string
): Promise<BlackSwanSearchResult> {
  const startTime = Date.now();

  debugLog("executeSingleSearch", `Starting search: ${search.id}`, {
    query: search.query.substring(0, 50),
    category: search.category,
  });

  try {
    const result = await callWebResearchModel(
      ctx.webResearchModel,
      blackSwanSearchUser(search.query, search.category, questionBrief),
      {
        jsonRequiredFields: ["events", "expertAnalysis", "newScenarios"],
      }
    );

    const parsed = extractJson<{
      events?: Array<{
        event: string;
        date: string;
        wasAnticipated?: boolean;
        warningSigns?: string[];
        analogueToQuestion?: string;
        source?: string;
        url?: string;
      }>;
      expertAnalysis?: Array<{
        source: string;
        underweightedRisks?: string[];
        url?: string;
      }>;
      newScenarios?: string[];
    }>(result.content);

    const searchResult: BlackSwanSearchResult = {
      searchId: search.id,
      query: search.query,
      category: search.category,
      events: (parsed?.events || []).map(e => ({
        event: e.event || "Unknown event",
        date: e.date || "Unknown date",
        wasAnticipated: e.wasAnticipated ?? false,
        warningSigns: e.warningSigns || [],
        analogueToQuestion: e.analogueToQuestion || "Not specified",
        source: e.source || "Unknown source",
        url: e.url,
      })),
      expertAnalysis: (parsed?.expertAnalysis || []).map(ea => ({
        source: ea.source || "Unknown source",
        underweightedRisks: ea.underweightedRisks || [],
        url: ea.url,
      })),
      newScenarios: parsed?.newScenarios || [],
    };

    debugLog("executeSingleSearch", `Search complete: ${search.id}`, {
      eventsFound: searchResult.events.length,
      expertsFound: searchResult.expertAnalysis.length,
      newScenarios: searchResult.newScenarios.length,
      durationMs: Date.now() - startTime,
    });

    return searchResult;
  } catch (error) {
    let errorKind: SearchErrorKind = "unknown";
    let errorStatusCode: number | undefined;
    let errorMessage = error instanceof Error ? error.message : "Unknown error";

    if (error instanceof OpenRouterApiError) {
      errorStatusCode = error.statusCode;
      errorMessage = error.providerMessage || error.message;
      if (error.statusCode === 429) {
        errorKind = "rate_limit";
      } else if (error.statusCode === 401 || error.statusCode === 403) {
        errorKind = "auth";
      } else if (error.statusCode === 402) {
        errorKind = "quota";
      } else if (error.statusCode === 404) {
        errorKind = "model_unavailable";
      } else if (error.statusCode === 400) {
        errorKind = "configuration";
      } else if (error.statusCode >= 500) {
        errorKind = "provider";
      } else {
        errorKind = "provider";
      }
    } else if (
      error instanceof Error &&
      /(timeout|timed out|econnrefused|enotfound|abort|network)/i.test(error.message)
    ) {
      errorKind = "network";
    }

    debugError("executeSingleSearch", `Error in search ${search.id}`, {
      error: errorMessage,
      errorKind,
      errorStatusCode,
      stack: error instanceof Error ? error.stack : undefined,
    });
    // Return empty result on failure - don't fail the whole batch
    return {
      searchId: search.id,
      query: search.query,
      category: search.category,
      events: [],
      expertAnalysis: [],
      newScenarios: [],
      errorKind,
      errorMessage,
      errorStatusCode,
    };
  }
}

/**
 * Execute a batch of searches in parallel
 */
async function executeSearchBatch(
  ctx: Layer4Context,
  searches: PlannedBlackSwanSearch[],
  questionBrief: string,
  batchNumber: number
): Promise<BlackSwanSearchResult[]> {
  debugLog("executeSearchBatch", `Executing batch ${batchNumber}`, {
    searchCount: searches.length,
    searchIds: searches.map(s => s.id),
  });

  ctx.onProgress?.("research_batch", `Research batch ${batchNumber}: ${searches.length} searches...`);

  const promises = searches.map(search => {
    ctx.onProgress?.("research_search", `Searching: ${search.query.substring(0, 40)}...`);
    return executeSingleSearch(ctx, search, questionBrief);
  });

  const results = await Promise.allSettled(promises);
  const fulfilledResults = results
    .filter((r): r is PromiseFulfilledResult<BlackSwanSearchResult> => r.status === "fulfilled")
    .map(r => r.value);

  const failedCount = fulfilledResults.filter((r) => Boolean(r.errorMessage)).length;
  const failureKindCounts = fulfilledResults
    .filter((r) => Boolean(r.errorMessage))
    .reduce<Record<string, number>>((acc, result) => {
      const key = result.errorKind || "unknown";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});

  debugLog("executeSearchBatch", `Batch ${batchNumber} execution complete`, {
    searchCount: fulfilledResults.length,
    failedCount,
    failureKinds: failureKindCounts,
    totalEvents: fulfilledResults.reduce((sum, r) => sum + r.events.length, 0),
  });

  return fulfilledResults;
}

// ============================================================
// Phase 4: Gap Evaluation
// ============================================================

/**
 * Evaluate research coverage and identify gaps
 */
async function evaluateGaps(
  ctx: Layer4Context,
  scenarios: GeneratedScenario[],
  searchResults: BlackSwanSearchResult[]
): Promise<{ evaluation: Layer4GapEvaluationOutput; tokens: number }> {
  const startTime = Date.now();

  debugLog("evaluateGaps", "Evaluating research coverage", {
    scenarioCount: scenarios.length,
    searchResultCount: searchResults.length,
    totalEvents: searchResults.reduce((sum, r) => sum + r.events.length, 0),
  });

  ctx.onProgress?.("gap_evaluation", "Evaluating research coverage...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      BLACKSWAN_GAP_EVALUATION_SYSTEM,
      blackSwanGapEvaluationUser(scenarios, searchResults),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    const parsed = extractJson<Layer4GapEvaluationOutput>(result.content);

    if (!parsed) {
      debugError("evaluateGaps", "Failed to parse gap evaluation, proceeding anyway");
      return {
        evaluation: {
          coverage: {
            geopolitical: "partial",
            economic: "partial",
            technological: "partial",
            natural: "partial",
            social: "partial",
          },
          gaps: [],
          newScenariosFromResearch: [],
          recommendation: "proceed",
        },
        tokens: result.usage.totalTokens,
      };
    }

    debugLog("evaluateGaps", "Gap evaluation complete", {
      coverage: parsed.coverage,
      gapCount: parsed.gaps?.length || 0,
      recommendation: parsed.recommendation,
      durationMs: Date.now() - startTime,
    });

    return {
      evaluation: {
        coverage: parsed.coverage || {
          geopolitical: "partial",
          economic: "partial",
          technological: "partial",
          natural: "partial",
          social: "partial",
        },
        gaps: parsed.gaps || [],
        newScenariosFromResearch: parsed.newScenariosFromResearch || [],
        recommendation: parsed.recommendation || "proceed",
      },
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("evaluateGaps", "Error", error);
    return {
      evaluation: {
        coverage: {
          geopolitical: "partial",
          economic: "partial",
          technological: "partial",
          natural: "partial",
          social: "partial",
        },
        gaps: [],
        newScenariosFromResearch: [],
        recommendation: "proceed",
      },
      tokens: 0,
    };
  }
}

// ============================================================
// Phase 2-4: Research Loop
// ============================================================

/**
 * Run the complete research loop with gap filling
 */
async function runResearchLoop(
  ctx: Layer4Context,
  mainQuestion: string,
  scenarios: GeneratedScenario[]
): Promise<{
  allFindings: { historicalEvents: HistoricalEvent[]; expertAnalyses: ExpertAnalysis[] };
  allSearchResults: BlackSwanSearchResult[];
  newScenariosFromResearch: string[];
  researchRounds: number;
  tokens: number;
}> {
  const startTime = Date.now();
  let totalTokens = 0;
  const allSearchResults: BlackSwanSearchResult[] = [];
  const allHistoricalEvents: HistoricalEvent[] = [];
  const allExpertAnalyses: ExpertAnalysis[] = [];
  const newScenariosFromResearch: string[] = [];
  const completedSearchIds = new Set<string>();

  debugLog("runResearchLoop", "Starting research loop", {
    scenarioCount: scenarios.length,
    maxRounds: CONFIG.maxResearchRounds,
  });

  // Phase 2: Research Planning
  const { plan, tokens: planTokens } = await runResearchPlanning(ctx, mainQuestion, scenarios);
  totalTokens += planTokens;

  let pendingSearches = [...plan.searches];
  let round = 0;
  let consecutiveAllFailedBatches = 0;
  let consecutiveSystemicFailureBatches = 0;

  // Research loop with gap filling
  while (round < CONFIG.maxResearchRounds && pendingSearches.length > 0) {
    round++;

    debugLog("runResearchLoop", `Starting round ${round}`, {
      pendingSearches: pendingSearches.length,
      completedSearches: completedSearchIds.size,
    });

    // Execute batch of parallel searches
    const batch = pendingSearches.slice(0, CONFIG.parallelBatchSize);
    pendingSearches = pendingSearches.slice(CONFIG.parallelBatchSize);

    const batchResults = await executeSearchBatch(ctx, batch, mainQuestion, round);
    const batchFailedCount = batchResults.filter((r) => Boolean(r.errorMessage)).length;
    const allBatchFailed = batchResults.length > 0 && batchFailedCount === batchResults.length;
    const systemicFailureCount = batchResults.filter((r) =>
      ["provider", "auth", "quota", "model_unavailable", "configuration"].includes(
        r.errorKind || "unknown"
      )
    ).length;
    const systemicFailureRatio = batchResults.length > 0
      ? systemicFailureCount / batchResults.length
      : 0;

    // Aggregate results
    for (const result of batchResults) {
      completedSearchIds.add(result.searchId);
      allSearchResults.push(result);
      allHistoricalEvents.push(...result.events);
      allExpertAnalyses.push(...result.expertAnalysis);
      newScenariosFromResearch.push(...result.newScenarios);
      totalTokens += 500; // Approximate tokens per web search
    }

    debugLog("runResearchLoop", `Round ${round} batch complete`, {
      batchSize: batchResults.length,
      totalEvents: allHistoricalEvents.length,
      totalExperts: allExpertAnalyses.length,
      newScenarios: newScenariosFromResearch.length,
      batchFailedCount,
      systemicFailureRatio,
    });

    if (allBatchFailed && allHistoricalEvents.length === 0 && allExpertAnalyses.length === 0) {
      consecutiveAllFailedBatches += 1;
    } else {
      consecutiveAllFailedBatches = 0;
    }

    if (allBatchFailed && systemicFailureRatio >= 0.8) {
      consecutiveSystemicFailureBatches += 1;
    } else {
      consecutiveSystemicFailureBatches = 0;
    }

    if (
      round >= 2 &&
      allHistoricalEvents.length === 0 &&
      allExpertAnalyses.length === 0 &&
      (consecutiveAllFailedBatches >= 2 || consecutiveSystemicFailureBatches >= 2)
    ) {
      const lastErrors = batchResults
        .map((r) => `${r.searchId}:${r.errorKind || "unknown"}:${r.errorMessage || "unknown"}`)
        .join(" | ");
      throw new Layer4Error(
        `Systemic web research failure detected in Layer 4 after ${allSearchResults.length} searches. ` +
        `No historical events or expert analyses were collected. Last errors: ${lastErrors}`,
        "research_batch",
        3,
        true
      );
    }

    // Gap evaluation after minimum searches
    if (allSearchResults.length >= CONFIG.minSearchesBeforeEvaluation && pendingSearches.length === 0) {
      const { evaluation, tokens: evalTokens } = await evaluateGaps(ctx, scenarios, allSearchResults);
      totalTokens += evalTokens;

      // If we should search more and haven't hit max rounds, add gap-filling searches
      if (evaluation.recommendation === "search_more" && round < CONFIG.maxResearchRounds) {
        ctx.onProgress?.("gap_filling", `Filling ${evaluation.gaps.length} research gaps...`);

        const gapSearches: PlannedBlackSwanSearch[] = evaluation.gaps
          .filter(g => !completedSearchIds.has(`gap_${g.category}_${round}`))
          .slice(0, CONFIG.parallelBatchSize)
          .map((g, i) => ({
            id: `gap_${g.category}_${round}_${i}`,
            query: g.suggestedSearch,
            category: validateResearchCategory(g.category),
            priority: "high" as const,
          }));

        pendingSearches.push(...gapSearches);
        newScenariosFromResearch.push(...evaluation.newScenariosFromResearch);

        debugLog("runResearchLoop", "Added gap-filling searches", {
          gapSearchCount: gapSearches.length,
          newScenarios: evaluation.newScenariosFromResearch.length,
        });
      } else {
        debugLog("runResearchLoop", "Gap evaluation recommends proceeding", {
          recommendation: evaluation.recommendation,
          round,
        });
        break;
      }
    }
  }

  const duration = Date.now() - startTime;

  debugLog("runResearchLoop", "Research loop complete", {
    rounds: round,
    totalSearches: allSearchResults.length,
    totalEvents: allHistoricalEvents.length,
    totalExperts: allExpertAnalyses.length,
    uniqueNewScenarios: Array.from(new Set(newScenariosFromResearch)).length,
    durationMs: duration,
    totalTokens,
  });

  return {
    allFindings: {
      historicalEvents: allHistoricalEvents,
      expertAnalyses: allExpertAnalyses,
    },
    allSearchResults,
    newScenariosFromResearch: Array.from(new Set(newScenariosFromResearch)), // Deduplicate
    researchRounds: round,
    tokens: totalTokens,
  };
}

// ============================================================
// Phase 5: Tail Risk Assessment
// ============================================================

/**
 * Assess tail risks for all scenarios
 */
async function runTailRiskAssessment(
  ctx: Layer4Context,
  scenarios: Array<{ id: string; description: string; category: string; impactDirection: string }>,
  consensusEstimate: number,
  historicalEvents: HistoricalEvent[]
): Promise<{ tailRiskOutput: TailRiskOutput; tokens: number }> {
  const startTime = Date.now();

  debugLog("runTailRiskAssessment", "Starting tail risk assessment", {
    scenarioCount: scenarios.length,
    consensusEstimate,
    historicalEventCount: historicalEvents.length,
  });

  ctx.onProgress?.("tail_risk_assessment", "Assessing tail risks...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      TAIL_RISK_ASSESSMENT_SYSTEM,
      tailRiskAssessmentUser(scenarios, consensusEstimate, historicalEvents),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    const parsed = extractJson<{
      assessments?: Array<{
        scenarioId: string;
        probability?: number;
        confidence?: string;
        impactDirection?: string;
        impactMagnitude?: number;
        reasoning?: string;
      }>;
      aggregateTailRisk?: {
        leftTail?: number;
        rightTail?: number;
        reasoning?: string;
      };
    }>(result.content);

    if (!parsed?.assessments || parsed.assessments.length < 3) {
      debugError("runTailRiskAssessment", "Insufficient assessments, using fallback", {
        parsedCount: parsed?.assessments?.length || 0,
      });
      return {
        tailRiskOutput: createFallbackTailRiskOutput(scenarios),
        tokens: result.usage.totalTokens,
      };
    }

    // Validate and normalize assessments
    const validatedAssessments: TailRiskAssessment[] = parsed.assessments.map(a => ({
      scenarioId: a.scenarioId,
      probability: clamp(a.probability ?? 0.05, 0, 1),
      confidence: validateConfidence(a.confidence),
      impactDirection: validateImpactDirection(a.impactDirection || "invalidate"),
      impactMagnitude: clamp(a.impactMagnitude ?? 0.2, 0, 1),
      reasoning: a.reasoning || "No reasoning provided",
    }));

    const aggregateTailRisk: AggregateTailRisk = {
      leftTail: clamp(parsed.aggregateTailRisk?.leftTail ?? 0.05, 0, 0.3),
      rightTail: clamp(parsed.aggregateTailRisk?.rightTail ?? 0.05, 0, 0.3),
    };

    debugLog("runTailRiskAssessment", "Tail risk assessment complete", {
      assessmentCount: validatedAssessments.length,
      aggregateTailRisk,
      durationMs: Date.now() - startTime,
    });

    return {
      tailRiskOutput: {
        assessments: validatedAssessments,
        aggregateTailRisk,
      },
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runTailRiskAssessment", "Error", error);
    return {
      tailRiskOutput: createFallbackTailRiskOutput(scenarios),
      tokens: 0,
    };
  }
}

function validateConfidence(confidence: string | undefined): "very_low" | "low" | "medium" {
  const validConfidences = ["very_low", "low", "medium"];
  return validConfidences.includes(confidence || "")
    ? (confidence as "very_low" | "low" | "medium")
    : "very_low";
}

// ============================================================
// Phase 6: Cascade Analysis
// ============================================================

/**
 * Get top black swans by expected impact
 */
function getTopBlackSwans(
  assessments: TailRiskAssessment[],
  scenarios: GeneratedScenario[],
  limit: number = 5
): Array<{ id: string; description: string; probability: number; impactDirection: string }> {
  // Create a map of scenario descriptions
  const scenarioMap = new Map(scenarios.map(s => [s.id, s.description]));

  return assessments
    .map(a => ({
      id: a.scenarioId,
      description: scenarioMap.get(a.scenarioId) || "Unknown scenario",
      probability: a.probability,
      impactDirection: a.impactDirection,
      expectedImpact: a.probability * a.impactMagnitude,
    }))
    .sort((a, b) => b.expectedImpact - a.expectedImpact)
    .slice(0, limit)
    .map(({ id, description, probability, impactDirection }) => ({
      id, description, probability, impactDirection,
    }));
}

/**
 * Run cascade analysis
 */
async function runCascadeAnalysis(
  ctx: Layer4Context,
  mainQuestion: string,
  timeframe: string,
  topBlackSwans: Array<{ id: string; description: string; probability: number; impactDirection: string }>
): Promise<{ cascadeOutput: CascadeAnalysisOutput; tokens: number }> {
  const startTime = Date.now();

  debugLog("runCascadeAnalysis", "Starting cascade analysis", {
    topBlackSwanCount: topBlackSwans.length,
    mainQuestion: mainQuestion.substring(0, 100),
  });

  ctx.onProgress?.("cascade_analysis", "Analyzing cascade effects...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      CASCADE_ANALYSIS_SYSTEM,
      cascadeAnalysisUser(mainQuestion, timeframe, topBlackSwans),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    const parsed = extractJson<{
      ifYes?: Array<{ outcome: string; direction: string; mechanism: string }>;
      ifNo?: Array<{ outcome: string; direction: string; mechanism: string }>;
      blackSwanCascades?: Array<{
        scenarioId: string;
        cascades: Array<{ order: number; effect: string; probability: number }>;
      }>;
      systemicRiskAssessment?: string;
    }>(result.content);

    if (!parsed) {
      debugError("runCascadeAnalysis", "Failed to parse cascade analysis, using fallback");
      return {
        cascadeOutput: createFallbackCascadeOutput(),
        tokens: result.usage.totalTokens,
      };
    }

    // Convert parsed output to match CascadeAnalysisOutput type (arrays of strings)
    const cascadeOutput: CascadeAnalysisOutput = {
      ifYes: Array.isArray(parsed.ifYes)
        ? parsed.ifYes.map((y: string | { outcome?: string }) =>
            typeof y === 'string' ? y : (y.outcome || "Unknown outcome"))
        : [],
      ifNo: Array.isArray(parsed.ifNo)
        ? parsed.ifNo.map((n: string | { outcome?: string }) =>
            typeof n === 'string' ? n : (n.outcome || "Unknown outcome"))
        : [],
      blackSwanCascades: Array.isArray(parsed.blackSwanCascades)
        ? parsed.blackSwanCascades.map((bsc: { scenarioId?: string; cascades?: (string | { effect?: string })[] }) => ({
            scenarioId: bsc.scenarioId || "unknown",
            cascades: Array.isArray(bsc.cascades)
              ? bsc.cascades.map((c: string | { effect?: string }) =>
                  typeof c === 'string' ? c : (c.effect || "Unknown effect"))
              : [],
          }))
        : [],
    };

    debugLog("runCascadeAnalysis", "Cascade analysis complete", {
      ifYesCount: cascadeOutput.ifYes.length,
      ifNoCount: cascadeOutput.ifNo.length,
      blackSwanCascadeCount: cascadeOutput.blackSwanCascades.length,
      durationMs: Date.now() - startTime,
    });

    return {
      cascadeOutput,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runCascadeAnalysis", "Error", error);
    return {
      cascadeOutput: createFallbackCascadeOutput(),
      tokens: 0,
    };
  }
}

// ============================================================
// Phase 7: Integration Preparation
// ============================================================

/**
 * Prepare final output with integration recommendations
 */
function prepareIntegration(
  generatedScenarios: GeneratedScenario[],
  newScenariosFromResearch: string[],
  tailRiskOutput: TailRiskOutput,
  historicalEvents: HistoricalEvent[]
): { scenarios: BlackSwanScenario[]; integrationRecommendations: IntegrationRecommendations } {
  debugLog("prepareIntegration", "Preparing integration output", {
    generatedScenarioCount: generatedScenarios.length,
    researchScenarioCount: newScenariosFromResearch.length,
    assessmentCount: tailRiskOutput.assessments.length,
  });

  // Create assessment lookup map
  const assessmentMap = new Map(tailRiskOutput.assessments.map(a => [a.scenarioId, a]));

  // Build complete scenario list
  const scenarios: BlackSwanScenario[] = [];

  // Add generated scenarios
  for (const gen of generatedScenarios) {
    const assessment = assessmentMap.get(gen.id);
    scenarios.push({
      id: gen.id,
      description: gen.description,
      category: gen.category,
      probability: assessment?.probability ?? 0.05,
      probabilityConfidence: assessment?.confidence ?? "very_low",
      impactDirection: assessment?.impactDirection ?? gen.impactDirection,
      impactMagnitude: assessment?.impactMagnitude ?? 0.2,
      reasoning: assessment?.reasoning ?? "No assessment available",
      source: "scenario_generation",
      whyOftenMissed: gen.whyOftenMissed,
      historicalPrecedents: findRelevantPrecedents(gen.description, historicalEvents),
    });
  }

  // Add research-discovered scenarios
  newScenariosFromResearch.forEach((desc, i) => {
    const id = `bs_research_${i + 1}`;
    const assessment = assessmentMap.get(id);
    scenarios.push({
      id,
      description: desc,
      category: "other" as BlackSwanCategory,
      probability: assessment?.probability ?? 0.03,
      probabilityConfidence: assessment?.confidence ?? "very_low",
      impactDirection: assessment?.impactDirection ?? "invalidate",
      impactMagnitude: assessment?.impactMagnitude ?? 0.25,
      reasoning: assessment?.reasoning ?? "Discovered through research",
      source: "web_research",
      historicalPrecedents: findRelevantPrecedents(desc, historicalEvents),
    });
  });

  // Sort by expected impact and identify high-impact scenarios
  const sortedByImpact = [...scenarios].sort(
    (a, b) => (b.probability * b.impactMagnitude) - (a.probability * a.impactMagnitude)
  );

  const highImpactScenarios = sortedByImpact
    .filter(s => s.probability * s.impactMagnitude > 0.01)
    .slice(0, 5)
    .map(s => s.id);

  // Calculate tail distribution adjustments
  const tailDistributionAdjustments = calculateTailAdjustments(scenarios, tailRiskOutput.aggregateTailRisk);

  debugLog("prepareIntegration", "Integration preparation complete", {
    totalScenarios: scenarios.length,
    highImpactScenarios,
    tailAdjustmentCount: tailDistributionAdjustments.length,
  });

  return {
    scenarios,
    integrationRecommendations: {
      highImpactScenarios,
      tailDistributionAdjustments,
    },
  };
}

/**
 * Calculate tail distribution adjustments based on scenarios
 */
function calculateTailAdjustments(
  scenarios: BlackSwanScenario[],
  aggregateTailRisk: AggregateTailRisk
): TailDistributionAdjustment[] {
  const adjustments: TailDistributionAdjustment[] = [];

  const leftTailScenarios = scenarios.filter(s => s.impactDirection === "decrease");
  const rightTailScenarios = scenarios.filter(s => s.impactDirection === "increase");
  const invalidateScenarios = scenarios.filter(s => s.impactDirection === "invalidate");

  // Left tail adjustment (scenarios that decrease probability)
  if (leftTailScenarios.length > 0 && aggregateTailRisk.leftTail > 0.02) {
    const topLeftScenarios = leftTailScenarios
      .sort((a, b) => (b.probability * b.impactMagnitude) - (a.probability * a.impactMagnitude))
      .slice(0, 3);

    adjustments.push({
      direction: "left_tail",
      magnitude: Math.min(0.15, aggregateTailRisk.leftTail),
      reason: `${leftTailScenarios.length} scenarios could decrease probability. Top risks: ${topLeftScenarios.map(s => s.description.substring(0, 40)).join("; ")}`,
    });
  }

  // Right tail adjustment (scenarios that increase probability)
  if (rightTailScenarios.length > 0 && aggregateTailRisk.rightTail > 0.02) {
    const topRightScenarios = rightTailScenarios
      .sort((a, b) => (b.probability * b.impactMagnitude) - (a.probability * a.impactMagnitude))
      .slice(0, 3);

    adjustments.push({
      direction: "right_tail",
      magnitude: Math.min(0.15, aggregateTailRisk.rightTail),
      reason: `${rightTailScenarios.length} scenarios could increase probability. Top risks: ${topRightScenarios.map(s => s.description.substring(0, 40)).join("; ")}`,
    });
  }

  // Invalidate scenarios widen both tails
  if (invalidateScenarios.length > 0) {
    const totalInvalidateProb = invalidateScenarios.reduce((sum, s) => sum + s.probability, 0);
    if (totalInvalidateProb > 0.03) {
      const widening = Math.min(0.1, totalInvalidateProb * 0.5);
      if (adjustments.length === 0) {
        adjustments.push({
          direction: "left_tail",
          magnitude: widening,
          reason: `${invalidateScenarios.length} scenarios could invalidate the question entirely`,
        });
        adjustments.push({
          direction: "right_tail",
          magnitude: widening,
          reason: `${invalidateScenarios.length} scenarios could invalidate the question entirely`,
        });
      }
    }
  }

  return adjustments;
}

// ============================================================
// Main Layer 4 Execution
// ============================================================

/**
 * Execute Layer 4: Black Swan Detection
 *
 * Seven-phase process:
 * - Phase 1: Scenario Generation (1 reasoning call)
 * - Phase 2: Research Planning (1 reasoning call)
 * - Phase 3: Parallel Research (5-10 web research calls)
 * - Phase 4: Gap Evaluation Loop (1-2 reasoning + 2-5 web research)
 * - Phase 5: Tail Risk Assessment (1 reasoning call)
 * - Phase 6: Cascade Analysis (1 reasoning call)
 * - Phase 7: Integration Preparation
 */
export async function executeLayer4(
  ctx: Layer4Context,
  layer1Output: Layer1Output,
  layer3Output: Layer3Output
): Promise<Layer4Output> {
  const startTime = Date.now();
  let totalTokens = 0;

  debugLog("executeLayer4", "=== LAYER 4 EXECUTION STARTED ===", {
    forecastId: ctx.forecastId,
    webResearchModel: ctx.webResearchModel,
    reasoningModel: ctx.reasoningModel,
    mainQuestion: layer1Output.parsedQuestion.target.substring(0, 100),
  });

  ctx.onProgress?.("blackswan_start", "Starting black swan detection...");

  // Calculate consensus estimate from Layer 3
  const consensusEstimate = calculateMedian(
    layer3Output.round3.finalEstimates.map(e => e.finalEstimate)
  );
  const mainQuestion = layer1Output.parsedQuestion.target;
  const timeframe = layer1Output.parsedQuestion.timeframe;

  debugLog("executeLayer4", "Layer 3 consensus calculated", {
    consensusEstimate,
    agentEstimates: layer3Output.round3.finalEstimates.map(e => e.finalEstimate),
  });

  // ============================================================
  // Phase 1: Scenario Generation
  // ============================================================
  const scenarioStart = Date.now();
  const { scenarios: generatedScenarios, tokens: scenarioTokens } = await runScenarioGeneration(
    ctx,
    mainQuestion,
    timeframe,
    consensusEstimate
  );
  totalTokens += scenarioTokens;
  const scenarioDuration = Date.now() - scenarioStart;

  debugLog("executeLayer4", "Phase 1 complete: Scenario Generation", {
    scenarioCount: generatedScenarios.length,
    durationMs: scenarioDuration,
  });

  // ============================================================
  // Phases 2-4: Research Loop
  // ============================================================
  const researchStart = Date.now();
  const {
    allFindings,
    allSearchResults,
    newScenariosFromResearch,
    researchRounds,
    tokens: researchTokens,
  } = await runResearchLoop(ctx, mainQuestion, generatedScenarios);
  totalTokens += researchTokens;
  const researchDuration = Date.now() - researchStart;

  debugLog("executeLayer4", "Phases 2-4 complete: Research Loop", {
    searchCount: allSearchResults.length,
    historicalEvents: allFindings.historicalEvents.length,
    expertAnalyses: allFindings.expertAnalyses.length,
    newScenarios: newScenariosFromResearch.length,
    rounds: researchRounds,
    durationMs: researchDuration,
  });

  // Combine all scenarios for assessment
  const allScenarioDescriptions = [
    ...generatedScenarios.map(s => ({
      id: s.id,
      description: s.description,
      category: s.category,
      impactDirection: s.impactDirection,
    })),
    ...newScenariosFromResearch.map((desc, i) => ({
      id: `bs_research_${i + 1}`,
      description: desc,
      category: "other" as const,
      impactDirection: "invalidate" as const,
    })),
  ];

  // ============================================================
  // Phase 5: Tail Risk Assessment
  // ============================================================
  const assessmentStart = Date.now();
  const { tailRiskOutput, tokens: assessmentTokens } = await runTailRiskAssessment(
    ctx,
    allScenarioDescriptions,
    consensusEstimate,
    allFindings.historicalEvents
  );
  totalTokens += assessmentTokens;

  debugLog("executeLayer4", "Phase 5 complete: Tail Risk Assessment", {
    assessmentCount: tailRiskOutput.assessments.length,
    aggregateTailRisk: tailRiskOutput.aggregateTailRisk,
  });

  // ============================================================
  // Phase 6: Cascade Analysis
  // ============================================================
  const topBlackSwans = getTopBlackSwans(tailRiskOutput.assessments, generatedScenarios, 5);
  const { cascadeOutput, tokens: cascadeTokens } = await runCascadeAnalysis(
    ctx,
    mainQuestion,
    timeframe,
    topBlackSwans
  );
  totalTokens += cascadeTokens;
  const assessmentDuration = Date.now() - assessmentStart;

  debugLog("executeLayer4", "Phase 6 complete: Cascade Analysis", {
    topBlackSwanCount: topBlackSwans.length,
    ifYesCount: cascadeOutput.ifYes.length,
    ifNoCount: cascadeOutput.ifNo.length,
  });

  // ============================================================
  // Phase 7: Integration Preparation
  // ============================================================
  ctx.onProgress?.("integration_prep", "Preparing integration recommendations...");

  const { scenarios, integrationRecommendations } = prepareIntegration(
    generatedScenarios,
    newScenariosFromResearch,
    tailRiskOutput,
    allFindings.historicalEvents
  );

  const totalDuration = Date.now() - startTime;

  // Build metadata
  const metadata: Layer4Metadata = {
    scenarioGenerationDurationMs: scenarioDuration,
    researchDurationMs: researchDuration,
    assessmentDurationMs: assessmentDuration,
    totalDurationMs: totalDuration,
    tokensUsed: totalTokens,
    totalSearches: allSearchResults.length,
    successfulSearches: allSearchResults.filter(r => r.events.length > 0 || r.expertAnalysis.length > 0).length,
    researchRounds,
  };

  const output: Layer4Output = {
    scenarios,
    cascadeAnalysis: cascadeOutput,
    integrationRecommendations,
    researchFindings: allFindings,
    metadata,
  };

  debugLog("executeLayer4", "=== LAYER 4 EXECUTION COMPLETE ===", {
    totalScenarios: scenarios.length,
    highImpactScenarios: integrationRecommendations.highImpactScenarios.length,
    tailAdjustments: integrationRecommendations.tailDistributionAdjustments.length,
    totalDurationMs: totalDuration,
    totalTokens,
  });

  ctx.onProgress?.("layer4_complete", `Black swan detection complete in ${(totalDuration / 1000).toFixed(1)}s`);

  return output;
}

// ============================================================
// MULTI-OUTCOME LAYER 4: BLACK SWAN WITH PROBABILITY TRANSFERS
// ============================================================

export interface MultiOutcomeLayer4Context {
  forecastId: string;
  webResearchModel: string;
  reasoningModel: string;
  outcomes: OutcomeDefinition[];
  onProgress?: (stage: string, message: string) => void;
}

// Generate black swan scenarios with probability transfers
async function runMultiOutcomeScenarioGeneration(
  ctx: MultiOutcomeLayer4Context,
  questionContext: string,
  outcomes: Array<{ id: string; label: string; currentProb: number }>,
  timeframe: string
): Promise<{ scenarios: MultiOutcomeBlackSwanScenario[]; tokens: number }> {
  const startTime = Date.now();

  debugLog("runMultiOutcomeScenarioGeneration", "Starting multi-outcome scenario generation", {
    outcomeCount: outcomes.length,
  });

  ctx.onProgress?.("multi_scenario_gen", "Generating black swan scenarios with probability transfers...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      MULTI_OUTCOME_BLACKSWAN_SCENARIO_SYSTEM,
      multiOutcomeBlackSwanScenarioUser(questionContext, outcomes, timeframe),
      {
        temperature: CONFIG.scenarioTemperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    interface RawScenario {
      id?: string;
      name?: string;
      description?: string;
      category?: string;
      probability?: number;
      probabilityTransfers?: Array<{
        fromOutcome?: string;
        toOutcome?: string;
        transferAmount?: number;
        triggerCondition?: string;
        likelihood?: number;
      }>;
      warningIndicators?: string[];
      whyOftenMissed?: string;
    }

    const parsed = extractJson<{ scenarios: RawScenario[] }>(result.content);

    if (!parsed?.scenarios || parsed.scenarios.length < 3) {
      debugError("runMultiOutcomeScenarioGeneration", "Insufficient scenarios, using fallback");
      return {
        scenarios: createMultiOutcomeFallbackScenarios(outcomes),
        tokens: result.usage.totalTokens,
      };
    }

    const knownOutcomeIds = new Set(outcomes.map((o) => o.id));
    const defaultFrom = outcomes[0]?.id || "outcome_a";
    const defaultTo =
      outcomes.find((o) => o.id !== defaultFrom)?.id ||
      outcomes[1]?.id ||
      defaultFrom;

    // Validate and build scenarios
    const validatedScenarios: MultiOutcomeBlackSwanScenario[] = parsed.scenarios.map((s, i) => {
      // Build probability transfers with resulting distribution
      const transfers: ProbabilityTransfer[] = (s.probabilityTransfers || [])
        .map((t) => {
          const fromCandidate = typeof t.fromOutcome === "string" ? t.fromOutcome : defaultFrom;
          const toCandidate = typeof t.toOutcome === "string" ? t.toOutcome : defaultTo;

          const fromOutcome = knownOutcomeIds.has(fromCandidate) ? fromCandidate : defaultFrom;
          let toOutcome = knownOutcomeIds.has(toCandidate) ? toCandidate : defaultTo;

          if (toOutcome === fromOutcome) {
            toOutcome = outcomes.find((o) => o.id !== fromOutcome)?.id || defaultTo;
          }

          return {
            fromOutcome,
            toOutcome,
            transferAmount: clamp(t.transferAmount || 0.1, 0, 1),
            triggerCondition: t.triggerCondition || "Unknown trigger",
            likelihood: clamp(t.likelihood || 0.5, 0, 1),
          };
        })
        .filter((t) => t.fromOutcome !== t.toOutcome);

      // Compute resulting distribution if this scenario occurs
      const resultingDistribution = computeScenarioResult(
        outcomes,
        transfers.length > 0
          ? transfers
          : [
              {
                fromOutcome: defaultFrom,
                toOutcome: defaultTo,
                transferAmount: 0.1,
                triggerCondition: "Fallback transfer",
                likelihood: 0.5,
              },
            ]
      );

      return {
        id: s.id || `bs_mo_${i + 1}`,
        name: s.name || `Scenario ${i + 1}`,
        description: s.description || "Unknown scenario",
        category: validateCategory(s.category || "other"),
        probability: clamp(s.probability || 0.05, 0.01, 0.3),
        probabilityTransfers: transfers,
        resultingDistribution,
        warningIndicators: s.warningIndicators || [],
        whyOftenMissed: s.whyOftenMissed,
      };
    });

    debugLog("runMultiOutcomeScenarioGeneration", "Scenario generation complete", {
      scenarioCount: validatedScenarios.length,
      durationMs: Date.now() - startTime,
    });

    return {
      scenarios: validatedScenarios,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runMultiOutcomeScenarioGeneration", "Error", error);
    return {
      scenarios: createMultiOutcomeFallbackScenarios(outcomes),
      tokens: 0,
    };
  }
}

// Create fallback scenarios for multi-outcome
function createMultiOutcomeFallbackScenarios(
  outcomes: Array<{ id: string; label: string; currentProb: number }>
): MultiOutcomeBlackSwanScenario[] {
  const scenarios: MultiOutcomeBlackSwanScenario[] = [];

  // Generate a few generic scenarios
  for (let i = 0; i < Math.min(3, outcomes.length - 1); i++) {
    const fromOutcome = outcomes[i];
    const toOutcome = outcomes[(i + 1) % outcomes.length];

    scenarios.push({
      id: `bs_fallback_${i + 1}`,
      name: `${fromOutcome.label} Disruption`,
      description: `Major disruption affecting ${fromOutcome.label}, shifting probability to alternatives`,
      category: "other",
      probability: 0.05,
      probabilityTransfers: [
        {
          fromOutcome: fromOutcome.id,
          toOutcome: toOutcome.id,
          transferAmount: 0.3,
          triggerCondition: `Significant negative event for ${fromOutcome.label}`,
          likelihood: 0.5,
        },
      ],
      resultingDistribution: computeScenarioResult(outcomes, [
        {
          fromOutcome: fromOutcome.id,
          toOutcome: toOutcome.id,
          transferAmount: 0.3,
          triggerCondition: "Generic disruption",
          likelihood: 0.5,
        },
      ]),
      warningIndicators: ["Early warning signs not specified"],
      whyOftenMissed: "Fallback scenario - detailed analysis unavailable",
    });
  }

  return scenarios;
}

// Compute resulting distribution after probability transfers
function computeScenarioResult(
  outcomes: Array<{ id: string; currentProb: number }>,
  transfers: ProbabilityTransfer[]
): ProbabilityDistribution {
  const probs: Record<string, number> = {};

  // Start with current probabilities
  for (const o of outcomes) {
    probs[o.id] = o.currentProb;
  }

  // Apply transfers
  for (const t of transfers) {
    const amount = probs[t.fromOutcome] * t.transferAmount;
    probs[t.fromOutcome] -= amount;
    probs[t.toOutcome] = (probs[t.toOutcome] || 0) + amount;
  }

  // Normalize and build distribution
  const total = Object.values(probs).reduce((sum, p) => sum + Math.max(0, p), 0);
  const normalized = normalizeProbabilities(
    Object.entries(probs).map(([outcomeId, probability]) => ({
      outcomeId,
      probability: Math.max(0, probability / (total || 1)),
    }))
  );

  return {
    outcomes: normalized, // normalizeProbabilities returns OutcomeProbability[] directly
  };
}

// Analyze correlations between outcomes
async function runCorrelationAnalysis(
  ctx: MultiOutcomeLayer4Context,
  questionContext: string,
  outcomes: Array<{ id: string; label: string }>
): Promise<{ correlations: OutcomeCorrelation[]; tokens: number }> {
  const startTime = Date.now();

  debugLog("runCorrelationAnalysis", "Analyzing outcome correlations", {
    outcomeCount: outcomes.length,
  });

  ctx.onProgress?.("correlation_analysis", "Analyzing outcome correlations...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      MULTI_OUTCOME_CORRELATION_SYSTEM,
      multiOutcomeCorrelationUser(questionContext, outcomes),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    interface RawCorrelation {
      outcome1?: string;
      outcome2?: string;
      correlation?: number;
      mechanism?: string;
    }

    const parsed = extractJson<{ correlations: RawCorrelation[] }>(result.content);

    if (!parsed?.correlations) {
      debugError("runCorrelationAnalysis", "Failed to parse correlations");
      return { correlations: [], tokens: result.usage.totalTokens };
    }

    const validatedCorrelations: OutcomeCorrelation[] = parsed.correlations
      .filter((c) => c.outcome1 && c.outcome2 && c.correlation !== undefined)
      .map((c) => ({
        outcome1: c.outcome1!,
        outcome2: c.outcome2!,
        correlation: clamp(c.correlation!, -1, 1),
        mechanism: c.mechanism || "Unknown mechanism",
      }));

    debugLog("runCorrelationAnalysis", "Correlation analysis complete", {
      correlationCount: validatedCorrelations.length,
      durationMs: Date.now() - startTime,
    });

    return {
      correlations: validatedCorrelations,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("runCorrelationAnalysis", "Error", error);
    return { correlations: [], tokens: 0 };
  }
}

// Compute tail-risk adjusted distribution
async function computeTailRiskAdjustedDistribution(
  ctx: MultiOutcomeLayer4Context,
  outcomes: Array<{ id: string; label: string; currentProb: number; isOther?: boolean }>,
  scenarios: MultiOutcomeBlackSwanScenario[],
  correlations: OutcomeCorrelation[]
): Promise<{ distribution: ProbabilityDistribution; tokens: number }> {
  const startTime = Date.now();

  debugLog("computeTailRiskAdjustedDistribution", "Computing adjusted distribution", {
    outcomeCount: outcomes.length,
    scenarioCount: scenarios.length,
    correlationCount: correlations.length,
  });

  ctx.onProgress?.("tail_adjustment", "Computing tail-risk adjusted distribution...");

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      MULTI_OUTCOME_TAIL_ADJUSTMENT_SYSTEM,
      multiOutcomeTailAdjustmentUser(outcomes, scenarios, correlations),
      {
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
        reasoning: true,
      }
    );

    interface RawAdjustment {
      outcomeId?: string;
      probability?: number;
      adjustment?: number;
      reasoning?: string;
    }

    const parsed = extractJson<{ adjustedDistribution: RawAdjustment[] }>(result.content);

    if (!parsed?.adjustedDistribution) {
      debugError("computeTailRiskAdjustedDistribution", "Failed to parse adjustment");
      // Return current distribution as fallback
      return {
        distribution: {
          outcomes: outcomes.map((o) => ({
            outcomeId: o.id,
            probability: o.currentProb,
            confidence: 0.7,
          })),
        },
        tokens: result.usage.totalTokens,
      };
    }

    // Build a complete adjusted distribution aligned to known outcomes only.
    const knownOutcomeIds = new Set(outcomes.map((o) => o.id));
    const adjustedByOutcome = new Map<string, number>(
      outcomes.map((o) => [o.id, clamp(o.currentProb, 0, 1)])
    );

    let validAdjustments = 0;
    for (const item of parsed.adjustedDistribution) {
      const outcomeId = typeof item.outcomeId === "string" ? item.outcomeId : "";
      const probability = typeof item.probability === "number" ? item.probability : NaN;
      if (knownOutcomeIds.has(outcomeId) && Number.isFinite(probability)) {
        adjustedByOutcome.set(outcomeId, clamp(probability, 0, 1));
        validAdjustments += 1;
      }
    }

    if (validAdjustments === 0) {
      debugError("computeTailRiskAdjustedDistribution", "No valid adjusted outcomes parsed; using pre-adjustment distribution");
      return {
        distribution: {
          outcomes: outcomes.map((o) => ({
            outcomeId: o.id,
            probability: o.currentProb,
            confidence: 0.7,
          })),
        },
        tokens: result.usage.totalTokens,
      };
    }

    // Normalize all known outcomes so probabilities remain exhaustive.
    const normalized = normalizeProbabilities(
      outcomes.map((o) => ({
        outcomeId: o.id,
        probability: adjustedByOutcome.get(o.id) ?? 0,
      }))
    );

    debugLog("computeTailRiskAdjustedDistribution", "Tail adjustment complete", {
      durationMs: Date.now() - startTime,
    });

    return {
      distribution: { outcomes: normalized }, // Wrap in ProbabilityDistribution
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugError("computeTailRiskAdjustedDistribution", "Error", error);
    return {
      distribution: {
        outcomes: outcomes.map((o) => ({
          outcomeId: o.id,
          probability: o.currentProb,
          confidence: 0.7,
        })),
      },
      tokens: 0,
    };
  }
}

/**
 * Execute Multi-Outcome Layer 4: Black Swan with Probability Transfers
 *
 * Three-phase process:
 * 1. Generate scenarios with probability transfers between outcomes
 * 2. Analyze outcome correlations (competitive vs complementary)
 * 3. Compute tail-risk adjusted distribution
 */
export async function executeMultiOutcomeLayer4(
  ctx: MultiOutcomeLayer4Context,
  layer1Output: MultiOutcomeLayer1Output,
  layer3Output: MultiOutcomeLayer3Output
): Promise<MultiOutcomeLayer4Output> {
  const startTime = Date.now();
  let totalTokens = 0;

  debugLog("executeMultiOutcomeLayer4", "=== MULTI-OUTCOME LAYER 4 STARTED ===", {
    forecastId: ctx.forecastId,
    outcomeCount: ctx.outcomes.length,
  });

  ctx.onProgress?.("multi_blackswan_start", "Starting multi-outcome black swan analysis...");

  const questionContext = layer1Output.parsedQuestion.clarifiedQuestion;
  const timeframe = layer1Output.parsedQuestion.timeHorizon;

  // Build outcomes with current probabilities from Layer 3
  const outcomesWithProbs = layer3Output.synthesizedDistribution.outcomes.map((o) => {
    const def = ctx.outcomes.find((d) => d.id === o.outcomeId);
    return {
      id: o.outcomeId,
      label: def?.label || o.outcomeId,
      currentProb: o.probability,
      isOther: def?.isOther || false,
    };
  });

  // Phase 1: Generate scenarios with probability transfers
  const { scenarios, tokens: scenarioTokens } = await runMultiOutcomeScenarioGeneration(
    ctx,
    questionContext,
    outcomesWithProbs,
    timeframe
  );
  totalTokens += scenarioTokens;

  // Phase 2: Analyze outcome correlations
  const { correlations, tokens: correlationTokens } = await runCorrelationAnalysis(
    ctx,
    questionContext,
    outcomesWithProbs
  );
  totalTokens += correlationTokens;

  // Phase 3: Compute tail-risk adjusted distribution
  const { distribution: tailRiskAdjustedDistribution, tokens: adjustmentTokens } =
    await computeTailRiskAdjustedDistribution(ctx, outcomesWithProbs, scenarios, correlations);
  totalTokens += adjustmentTokens;

  const totalDuration = Date.now() - startTime;

  const output: MultiOutcomeLayer4Output = {
    scenarios,
    outcomeCorrelations: correlations,
    tailRiskAdjustedDistribution,
    researchFindings: {
      historicalEvents: [],
      expertAnalyses: [],
    },
    metadata: {
      scenarioGenerationDurationMs: Math.floor(totalDuration * 0.4),
      researchDurationMs: Math.floor(totalDuration * 0.3),
      assessmentDurationMs: Math.floor(totalDuration * 0.3),
      totalDurationMs: totalDuration,
      tokensUsed: totalTokens,
      totalSearches: 0,
      successfulSearches: 0,
      researchRounds: 1,
    },
  };

  debugLog("executeMultiOutcomeLayer4", "=== MULTI-OUTCOME LAYER 4 COMPLETE ===", {
    scenarioCount: scenarios.length,
    correlationCount: correlations.length,
    durationMs: totalDuration,
  });

  ctx.onProgress?.("multi_layer4_complete", "Multi-outcome black swan analysis complete");

  return output;
}

import {
  callReasoningModel,
  callWebResearchModel,
  extractJson,
  OpenRouterApiError,
} from "../openrouter";
import {
  Layer1Context,
  Layer1Output,
  Layer1Error,
  ParsedQuestion,
  FermiDecomposition,
  ResearchPlan,
  SearchResult,
  SearchErrorKind,
  Finding,
  GapEvaluation,
  SynthesizedBaseRate,
  ResearchLoopState,
  PlannedSearch,
  ReferenceClass,
  safeParseParsedQuestion,
  safeParseFermiDecomposition,
  safeParseResearchPlan,
  safeParseSearchResult,
  safeParseGapEvaluation,
  safeParseSynthesizedBaseRate,
  // Multi-outcome types
  OutcomeDefinition,
  MultiOutcomeLayer1Output,
  OutcomeBaseRate,
  SharedFactor,
  ProbabilityDistribution,
  normalizeProbabilities,
  // Logging utilities
  createLogContext,
  withLogging,
} from "./types";
import {
  currentStateDiscoveryUser,
  QUESTION_PARSING_SYSTEM,
  questionParsingUser,
  FERMI_DECOMPOSITION_SYSTEM,
  fermiDecompositionUser,
  RESEARCH_PLANNING_SYSTEM,
  researchPlanningUser,
  referenceClassSearch,
  GAP_EVALUATION_SYSTEM,
  gapEvaluationUser,
  BASE_RATE_SYNTHESIS_SYSTEM,
  baseRateSynthesisUser,
  formatMainQuestion,
  createBriefQuestion,
  formatSubQuestionsForPrompt,
  formatFindingsForPrompt,
  // Multi-outcome prompts
  MULTI_OUTCOME_DECOMPOSITION_SYSTEM,
  multiOutcomeDecompositionUser,
  MULTI_OUTCOME_BASE_RATE_RESEARCH_SYSTEM,
  multiOutcomeBaseRateResearchUser,
  MULTI_OUTCOME_SYNTHESIS_SYSTEM,
  multiOutcomeSynthesisUser,
} from "./prompts";
import { createScopedLogger } from "./terminal-ui";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER1 === "true" || process.env.DEBUG === "true";
const layerLogger = createScopedLogger({ scope: "LAYER1", debug: DEBUG });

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
  maxResearchRounds: 4,      // Increased from 3 for deeper research
  parallelBatchSize: 6,      // Increased from 4 for more parallel searches
  minSearchesBeforeEvaluation: 4,
  maxTotalSearches: 24,      // Doubled from 12 for comprehensive research
};

interface DiscoveredContext {
  canonicalQuestion: string;
  currentStateSummary: string;
  keyDrivers: string[];
  searchAngles: string[];
}

async function discoverCurrentStateFromResolution(
  resolutionConditions: string,
  webResearchModel: string,
  onProgress?: Layer1Context["onProgress"]
): Promise<DiscoveredContext> {
  onProgress?.("context_discovery", "Auto-discovering current-state context from resolution criteria...");

  try {
    const result = await callWebResearchModel(
      webResearchModel,
      currentStateDiscoveryUser(resolutionConditions),
      {
        jsonRequiredFields: ["canonicalQuestion", "currentStateSummary", "keyDrivers", "searchAngles"],
      }
    );

    const parsed = extractJson<Partial<DiscoveredContext>>(result.content);
    if (!parsed) {
      throw new Error("No JSON discovery payload returned");
    }

    const fallbackSummary = resolutionConditions.slice(0, 450);
    return {
      canonicalQuestion:
        typeof parsed.canonicalQuestion === "string" && parsed.canonicalQuestion.trim()
          ? parsed.canonicalQuestion.trim()
          : fallbackSummary,
      currentStateSummary:
        typeof parsed.currentStateSummary === "string" && parsed.currentStateSummary.trim()
          ? parsed.currentStateSummary.trim()
          : "Current state will be inferred through decomposition-driven research from the provided resolution criteria.",
      keyDrivers: Array.isArray(parsed.keyDrivers)
        ? parsed.keyDrivers.filter((d): d is string => typeof d === "string").slice(0, 8)
        : [],
      searchAngles: Array.isArray(parsed.searchAngles)
        ? parsed.searchAngles.filter((s): s is string => typeof s === "string").slice(0, 8)
        : [],
    };
  } catch (error) {
    debugError("discoverCurrentStateFromResolution", "Auto-discovery failed, using fallback context", error);
    const truncated = resolutionConditions.slice(0, 450);
    return {
      canonicalQuestion: truncated,
      currentStateSummary:
        "Auto-discovery fallback: use decomposition and reference-class research to infer the current state from the resolution criteria.",
      keyDrivers: [],
      searchAngles: [],
    };
  }
}

// ============================================================
// Step 1.1: Question Parsing
// ============================================================

export async function parseQuestion(
  ctx: Layer1Context,
  discoveredContext: DiscoveredContext
): Promise<ParsedQuestion> {
  debugLog("parseQuestion", "Starting question parsing", {
    discoveredSummary: discoveredContext.currentStateSummary?.substring(0, 100) + "...",
    resolutionConditions: ctx.resolutionConditions?.substring(0, 100) + "...",
  });
  ctx.onProgress?.("parsing", "Parsing question structure...");

  debugLog("parseQuestion", "Calling reasoning model for question parsing");
  const parsingContext = [
    `Canonical Question: ${discoveredContext.canonicalQuestion}`,
    `Current State Summary: ${discoveredContext.currentStateSummary}`,
    discoveredContext.keyDrivers.length > 0
      ? `Key Drivers: ${discoveredContext.keyDrivers.join("; ")}`
      : "",
    discoveredContext.searchAngles.length > 0
      ? `Search Angles: ${discoveredContext.searchAngles.join("; ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callReasoningModel(
    ctx.reasoningModel,
    QUESTION_PARSING_SYSTEM,
    questionParsingUser(
      parsingContext,
      ctx.resolutionConditions
    ),
    { reasoning: true }
  );

  debugLog("parseQuestion", "Received response from reasoning model", {
    contentLength: result.content?.length,
  });

  const parseContext = createLogContext(1, "parseQuestion", {
    model: ctx.reasoningModel,
    expectedType: "ParsedQuestion",
    forecastId: ctx.forecastId,
  });
  const parsed = extractJson<ParsedQuestion>(result.content, { context: parseContext });
  if (!parsed) {
    throw new Layer1Error(
      "Failed to parse question parsing response",
      "question_parsing",
      true
    );
  }

  debugLog("parseQuestion", "Extracted JSON, validating schema", parsed);

  const validation = withLogging(
    safeParseParsedQuestion(parsed),
    { context: parseContext, rawContent: result.content },
    parsed
  );
  if (!validation.success) {
    throw new Layer1Error(
      `Invalid question parsing output: ${validation.error.message}`,
      "question_parsing",
      true
    );
  }

  debugLog("parseQuestion", "Question parsing complete", {
    target: validation.data.target,
    timeframe: validation.data.timeframe,
  });

  if (!validation.data.currentState?.trim()) {
    validation.data.currentState = discoveredContext.currentStateSummary;
  }

  return validation.data;
}

// ============================================================
// Step 1.2: Fermi Decomposition
// ============================================================

export async function decomposeQuestion(
  ctx: Layer1Context,
  parsedQuestion: ParsedQuestion
): Promise<FermiDecomposition> {
  debugLog("decomposeQuestion", "Starting Fermi decomposition", {
    target: parsedQuestion.target,
    timeframe: parsedQuestion.timeframe,
  });
  ctx.onProgress?.("decomposition", "Decomposing into sub-questions...");

  const mainQuestion = formatMainQuestion(
    parsedQuestion.target,
    parsedQuestion.timeframe
  );

  debugLog("decomposeQuestion", "Formatted inputs", {
    mainQuestion,
  });

  debugLog("decomposeQuestion", "Calling reasoning model for decomposition");
  const result = await callReasoningModel(
    ctx.reasoningModel,
    FERMI_DECOMPOSITION_SYSTEM,
    fermiDecompositionUser(mainQuestion, parsedQuestion.timeframe),
    { reasoning: true }
  );

  debugLog("decomposeQuestion", "Received response", {
    contentLength: result.content?.length,
  });

  // Type for partial parsing before validation
  type PartialFermiDecomposition = {
    strategy?: string;
    subQuestions?: Array<{
      id?: string;
      question?: string;
      whyImportant?: string;
      referenceClassHint?: string;
    }>;
    combinationLogic?: string;
    reasoning?: string;
  };

  const fermiContext = createLogContext(1, "decomposeQuestion", {
    model: ctx.reasoningModel,
    expectedType: "FermiDecomposition",
    forecastId: ctx.forecastId,
  });
  let parsed = extractJson<PartialFermiDecomposition>(result.content, { context: fermiContext, silent: true });

  // If extraction failed, try to salvage from raw content
  if (!parsed) {
    debugLog("decomposeQuestion", "Primary extraction failed, attempting manual extraction");

    // Try to find subQuestions array in the response using a more flexible regex
    const subQuestionsMatch = result.content?.match(/"subQuestions"\s*:\s*\[([\s\S]*?)\](?=\s*[,}])/);
    const reasoningMatch = result.content?.match(/"reasoning"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const strategyMatch = result.content?.match(/"strategy"\s*:\s*"(conjunctive|disjunctive|mixed)"/);
    const combinationMatch = result.content?.match(/"combinationLogic"\s*:\s*"((?:[^"\\]|\\.)*)"/);

    if (subQuestionsMatch) {
      try {
        // Attempt to parse just the subQuestions array
        const subQuestionsJson = `[${subQuestionsMatch[1]}]`;
        const subQuestions = JSON.parse(subQuestionsJson.replace(/,\s*([}\]])/g, "$1"));
        parsed = {
          subQuestions: subQuestions,
          reasoning: reasoningMatch?.[1] || "Decomposition reasoning not available",
          strategy: strategyMatch?.[1] || "mixed",
          combinationLogic: combinationMatch?.[1] || "Combine sub-question probabilities",
        };
        debugLog("decomposeQuestion", "Manual extraction succeeded", {
          subQuestionCount: parsed.subQuestions?.length,
        });
      } catch (e) {
        debugError("decomposeQuestion", "Manual extraction also failed", e);
      }
    }
  }

  if (!parsed) {
    debugError("decomposeQuestion", "All extraction attempts failed");
    throw new Layer1Error(
      "Failed to parse Fermi decomposition response",
      "fermi_decomposition",
      true
    );
  }

  debugLog("decomposeQuestion", "Extracted JSON, validating", {
    subQuestionCount: parsed.subQuestions?.length,
    hasStrategy: !!parsed.strategy,
    hasCombinationLogic: !!parsed.combinationLogic,
  });

  const validation = withLogging(
    safeParseFermiDecomposition(parsed),
    { context: fermiContext, rawContent: result.content, logOnError: false },
    parsed
  );
  if (!validation.success) {
    debugLog("decomposeQuestion", "Validation failed, attempting fallback extraction");

    // Try to extract a minimal valid decomposition
    if (parsed.subQuestions && Array.isArray(parsed.subQuestions)) {
      const fallbackSubQuestions = parsed.subQuestions
        .filter((sq) => sq && typeof sq === "object")
        .map((sq, i) => ({
          id: sq.id || `sq${i + 1}`,
          question: sq.question || `Sub-question ${i + 1}`,
          whyImportant: sq.whyImportant || "Contributes to main question analysis",
          referenceClassHint: sq.referenceClassHint || "General reference class",
        }));

      if (fallbackSubQuestions.length >= 3) {
        const fallbackResult: FermiDecomposition = {
          strategy: (parsed.strategy as "conjunctive" | "disjunctive" | "mixed") || "mixed",
          subQuestions: fallbackSubQuestions,
          combinationLogic: parsed.combinationLogic || "Combine sub-question probabilities using weighted average",
          reasoning: parsed.reasoning || "Decomposition based on available data",
        };
        debugLog("decomposeQuestion", "Fallback extraction successful", {
          subQuestionCount: fallbackResult.subQuestions.length,
        });
        return fallbackResult;
      }
    }

    debugError("decomposeQuestion", "Schema validation failed and no fallback possible", {
      error: validation.error.message,
    });
    throw new Layer1Error(
      `Invalid Fermi decomposition output: ${validation.error.message}`,
      "fermi_decomposition",
      true
    );
  }

  debugLog("decomposeQuestion", "Decomposition complete", {
    subQuestions: validation.data.subQuestions.map((sq) => ({
      id: sq.id,
      question: sq.question.substring(0, 50) + "...",
    })),
    reasoning: validation.data.reasoning?.substring(0, 100) + "...",
  });

  return validation.data;
}

// ============================================================
// Step 1.3: Research Planning
// ============================================================

export async function planResearch(
  ctx: Layer1Context,
  parsedQuestion: ParsedQuestion,
  decomposition: FermiDecomposition
): Promise<ResearchPlan> {
  debugLog("planResearch", "Starting research planning", {
    subQuestionCount: decomposition.subQuestions.length,
  });
  ctx.onProgress?.("research_planning", "Planning research searches...");

  const mainQuestion = formatMainQuestion(
    parsedQuestion.target,
    parsedQuestion.timeframe
  );
  const subQuestionsJson = formatSubQuestionsForPrompt(decomposition.subQuestions);

  debugLog("planResearch", "Calling reasoning model for research plan");
  const result = await callReasoningModel(
    ctx.reasoningModel,
    RESEARCH_PLANNING_SYSTEM,
    researchPlanningUser(mainQuestion, subQuestionsJson),
    { reasoning: true }
  );

  debugLog("planResearch", "Received response", {
    contentLength: result.content?.length,
  });

  const parsed = extractJson<ResearchPlan>(result.content);
  if (!parsed) {
    debugError("planResearch", "Failed to extract JSON", {
      rawContent: result.content?.substring(0, 500),
    });
    throw new Layer1Error(
      "Failed to parse research plan response",
      "research_planning",
      true
    );
  }

  debugLog("planResearch", "Extracted JSON, validating", {
    searchCount: parsed.searches?.length,
  });

  const validation = safeParseResearchPlan(parsed);
  if (!validation.success) {
    debugLog("planResearch", "Validation failed, attempting fallback extraction", {
      error: validation.error.message,
    });
    // Try to extract a minimal valid plan
    if (parsed.searches && Array.isArray(parsed.searches)) {
      const fallbackPlan = {
        searches: parsed.searches.slice(0, CONFIG.maxTotalSearches).map((s, i) => ({
          id: s.id || `s${i + 1}`,
          query: s.query || "",
          target: s.target || "base_rate",
          forSubQuestion: s.forSubQuestion || "main",
          priority: s.priority || "medium",
        })),
        parallelBatch1: parsed.parallelBatch1 || [],
        parallelBatch2: parsed.parallelBatch2 || [],
      };
      debugLog("planResearch", "Fallback extraction successful", {
        searchCount: fallbackPlan.searches.length,
      });
      return fallbackPlan;
    }
    debugError("planResearch", "Fallback extraction failed");
    throw new Layer1Error(
      `Invalid research plan output: ${validation.error.message}`,
      "research_planning",
      true
    );
  }

  debugLog("planResearch", "Research planning complete", {
    searches: validation.data.searches.map((s) => ({
      id: s.id,
      query: s.query.substring(0, 50) + "...",
      priority: s.priority,
    })),
    parallelBatch1Count: validation.data.parallelBatch1?.length,
    parallelBatch2Count: validation.data.parallelBatch2?.length,
  });

  return validation.data;
}

// ============================================================
// Step 1.4: Execute Single Search
// ============================================================

async function executeSearch(
  ctx: Layer1Context,
  search: PlannedSearch,
  mainQuestionBrief: string
): Promise<SearchResult> {
  const searchStartTime = Date.now();
  debugLog("executeSearch", `Starting search ${search.id}`, {
    query: search.query,
    target: search.target,
    priority: search.priority,
  });

  try {
    const result = await callWebResearchModel(
      ctx.webResearchModel,
      referenceClassSearch(search.query, mainQuestionBrief),
      {
        jsonRequiredFields: ["findings", "gaps", "followUp"],
      }
    );

    debugLog("executeSearch", `Search ${search.id} received response`, {
      contentLength: result.content?.length,
      durationMs: Date.now() - searchStartTime,
    });

    const parsed = extractJson<{
      findings?: Array<{
        type?: string;
        description?: string;
        value?: number | null;
        source?: string;
        url?: string;
        relevance?: string;
        caveats?: string[];
      }>;
      gaps?: string[];
      followUp?: string[];
    }>(result.content);

    if (!parsed) {
      debugLog("executeSearch", `Search ${search.id} - no JSON extracted`, {
        rawPreview: result.content?.substring(0, 200),
      });
    }

    // Normalize and validate findings
    const normalizedFindings: Finding[] = (parsed?.findings || [])
      .filter((f) => f && typeof f === "object")
      .map((f) => ({
        type: (f.type as Finding["type"]) || "base_rate",
        description: f.description || "",
        value: typeof f.value === "number" ? Math.min(1, Math.max(0, f.value)) : null,
        source: f.source || "Unknown",
        url: f.url,
        relevance: (f.relevance as Finding["relevance"]) || "medium",
        caveats: Array.isArray(f.caveats) ? f.caveats : [],
      }));

    debugLog("executeSearch", `Search ${search.id} complete`, {
      findingsCount: normalizedFindings.length,
      gapsCount: parsed?.gaps?.length || 0,
      followUpCount: parsed?.followUp?.length || 0,
      durationMs: Date.now() - searchStartTime,
    });

    return {
      searchId: search.id,
      query: search.query,
      findings: normalizedFindings,
      gaps: parsed?.gaps || [],
      followUp: parsed?.followUp || [],
      rawResponse: result.content,
    };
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

    // Return empty result on failure - graceful degradation
    debugError("executeSearch", `Search ${search.id} failed`, {
      error: errorMessage,
      errorKind,
      errorStatusCode,
      stack: error instanceof Error ? error.stack : undefined,
      durationMs: Date.now() - searchStartTime,
    });
    return {
      searchId: search.id,
      query: search.query,
      findings: [],
      gaps: [
        `Search failed (${errorKind}): ${errorMessage}`,
      ],
      followUp: [],
      errorKind,
      errorMessage,
      errorStatusCode,
    };
  }
}

// ============================================================
// Step 1.4: Execute Search Batch (Parallel)
// ============================================================

async function executeSearchBatch(
  ctx: Layer1Context,
  searches: PlannedSearch[],
  mainQuestionBrief: string
): Promise<SearchResult[]> {
  const batchStartTime = Date.now();
  debugLog("executeSearchBatch", "Starting batch execution", {
    batchSize: searches.length,
    searchIds: searches.map((s) => s.id),
    queries: searches.map((s) => s.query.substring(0, 40) + "..."),
  });

  ctx.onProgress?.(
    "research_search",
    `Executing ${searches.length} searches in parallel...`
  );

  const results = await Promise.all(
    searches.map((search) => executeSearch(ctx, search, mainQuestionBrief))
  );

  const totalFindings = results.reduce((sum, r) => sum + r.findings.length, 0);
  const failedSearches = results.filter((r) => r.findings.length === 0 && Boolean(r.errorMessage));
  const failureKindCounts = failedSearches.reduce<Record<string, number>>((acc, result) => {
    const key = result.errorKind || "unknown";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  debugLog("executeSearchBatch", "Batch execution complete", {
    batchSize: searches.length,
    totalFindings,
    failedCount: failedSearches.length,
    failureKinds: failureKindCounts,
    durationMs: Date.now() - batchStartTime,
    resultSummary: results.map((r) => ({
      searchId: r.searchId,
      findingsCount: r.findings.length,
      hasError: Boolean(r.errorMessage),
      errorKind: r.errorKind,
    })),
  });

  return results;
}

// ============================================================
// Step 1.5: Gap Evaluation
// ============================================================

async function evaluateGaps(
  ctx: Layer1Context,
  parsedQuestion: ParsedQuestion,
  decomposition: FermiDecomposition,
  allFindings: Finding[]
): Promise<GapEvaluation> {
  debugLog("evaluateGaps", "Starting gap evaluation", {
    findingsCount: allFindings.length,
    subQuestionCount: decomposition.subQuestions.length,
  });
  ctx.onProgress?.("gap_evaluation", "Evaluating research gaps...");

  const mainQuestion = formatMainQuestion(
    parsedQuestion.target,
    parsedQuestion.timeframe
  );
  const subQuestionsJson = formatSubQuestionsForPrompt(decomposition.subQuestions);
  const allFindingsJson = formatFindingsForPrompt(allFindings);

  debugLog("evaluateGaps", "Calling reasoning model for gap evaluation");
  const result = await callReasoningModel(
    ctx.reasoningModel,
    GAP_EVALUATION_SYSTEM,
    gapEvaluationUser(mainQuestion, subQuestionsJson, allFindingsJson),
    { reasoning: true }
  );

  debugLog("evaluateGaps", "Received response", {
    contentLength: result.content?.length,
  });

  const parsed = extractJson<GapEvaluation>(result.content);
  if (!parsed) {
    debugLog("evaluateGaps", "Failed to extract JSON, using default proceed", {
      rawPreview: result.content?.substring(0, 300),
    });
    // Return default "proceed" if parsing fails
    return {
      coverage: {
        main: "partial",
        subQuestions: {},
      },
      criticalGaps: [],
      recommendation: "proceed",
      reasoning: "Gap evaluation parsing failed; proceeding with available data.",
    };
  }

  const validation = safeParseGapEvaluation(parsed);
  if (!validation.success) {
    debugLog("evaluateGaps", "Validation failed, using default proceed", {
      error: validation.error.message,
    });
    return {
      coverage: {
        main: "partial",
        subQuestions: {},
      },
      criticalGaps: [],
      recommendation: "proceed",
      reasoning: "Gap evaluation validation failed; proceeding with available data.",
    };
  }

  debugLog("evaluateGaps", "Gap evaluation complete", {
    mainCoverage: validation.data.coverage.main,
    criticalGapsCount: validation.data.criticalGaps.length,
    recommendation: validation.data.recommendation,
    criticalGaps: validation.data.criticalGaps.map((g) => ({
      description: g.description.substring(0, 50) + "...",
      importance: g.importance,
    })),
  });

  return validation.data;
}

// ============================================================
// Research Loop Orchestration
// ============================================================

export async function executeResearchLoop(
  ctx: Layer1Context,
  parsedQuestion: ParsedQuestion,
  decomposition: FermiDecomposition,
  initialPlan: ResearchPlan
): Promise<{ findings: Finding[]; searchResults: SearchResult[] }> {
  const loopStartTime = Date.now();
  debugLog("executeResearchLoop", "Starting research loop", {
    initialSearchCount: initialPlan.searches.length,
    maxRounds: CONFIG.maxResearchRounds,
    maxTotalSearches: CONFIG.maxTotalSearches,
  });

  const mainQuestionBrief = createBriefQuestion(
    parsedQuestion.target,
    parsedQuestion.timeframe
  );

  const state: ResearchLoopState = {
    round: 0,
    maxRounds: CONFIG.maxResearchRounds,
    allFindings: [],
    searchResults: [],
    pendingSearches: [...initialPlan.searches],
    completedSearchIds: new Set(),
    gapEvaluations: [],
  };

  debugLog("executeResearchLoop", "Initial state", {
    pendingSearches: state.pendingSearches.length,
  });
  let consecutiveAllFailedBatches = 0;
  let consecutiveSystemicFailureBatches = 0;

  while (
    state.round < state.maxRounds &&
    state.pendingSearches.length > 0 &&
    state.searchResults.length < CONFIG.maxTotalSearches
  ) {
    state.round++;
    debugLog("executeResearchLoop", `Starting round ${state.round}`, {
      pendingSearches: state.pendingSearches.length,
      completedSearches: state.searchResults.length,
      totalFindings: state.allFindings.length,
    });

    ctx.onProgress?.(
      "research_round",
      `Research round ${state.round} of ${state.maxRounds}`
    );

    // Sort by priority and take a batch
    const sortedPending = state.pendingSearches.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

    const batch = sortedPending.slice(0, CONFIG.parallelBatchSize);
    const remaining = sortedPending.slice(CONFIG.parallelBatchSize);

    debugLog("executeResearchLoop", `Round ${state.round} batch selected`, {
      batchSize: batch.length,
      remainingAfterBatch: remaining.length,
      batchSearchIds: batch.map((s) => s.id),
    });

    // Execute batch
    const batchResults = await executeSearchBatch(ctx, batch, mainQuestionBrief);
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

    // Update state
    for (const result of batchResults) {
      state.searchResults.push(result);
      state.completedSearchIds.add(result.searchId);
      state.allFindings.push(...result.findings);
    }

    state.pendingSearches = remaining;

    debugLog("executeResearchLoop", `Round ${state.round} complete`, {
      newFindings: batchResults.reduce((sum, r) => sum + r.findings.length, 0),
      totalFindings: state.allFindings.length,
      totalSearches: state.searchResults.length,
      pendingSearches: state.pendingSearches.length,
      batchFailedCount,
      systemicFailureRatio,
    });

    if (allBatchFailed && state.allFindings.length === 0) {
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
      state.round >= 2 &&
      state.allFindings.length === 0 &&
      (consecutiveAllFailedBatches >= 2 || consecutiveSystemicFailureBatches >= 2)
    ) {
      const lastErrors = batchResults
        .map((r) => `${r.searchId}:${r.errorKind || "unknown"}:${r.errorMessage || "unknown"}`)
        .join(" | ");
      throw new Layer1Error(
        `Systemic web research failure detected after ${state.searchResults.length} searches. ` +
        `No findings were collected. Last errors: ${lastErrors}`,
        "research_search",
        true
      );
    }

    // After sufficient searches, evaluate gaps
    if (
      state.searchResults.length >= CONFIG.minSearchesBeforeEvaluation &&
      state.round < state.maxRounds &&
      state.pendingSearches.length === 0
    ) {
      debugLog("executeResearchLoop", "Triggering gap evaluation", {
        searchCount: state.searchResults.length,
        findingsCount: state.allFindings.length,
      });

      const gapEval = await evaluateGaps(
        ctx,
        parsedQuestion,
        decomposition,
        state.allFindings
      );
      state.gapEvaluations.push(gapEval);

      debugLog("executeResearchLoop", "Gap evaluation result", {
        recommendation: gapEval.recommendation,
        criticalGapsCount: gapEval.criticalGaps.length,
      });

      // If recommendation is "proceed", exit loop
      if (gapEval.recommendation === "proceed") {
        debugLog("executeResearchLoop", "Gap evaluation recommends proceed, exiting loop");
        ctx.onProgress?.("research_search", "Research coverage adequate");
        break;
      }

      // Add critical gap searches to pending
      let addedGapSearches = 0;
      for (const gap of gapEval.criticalGaps) {
        if (gap.importance === "critical" || gap.importance === "important") {
          const newSearchId = `gap_${state.searchResults.length + state.pendingSearches.length}`;
          if (!state.completedSearchIds.has(newSearchId)) {
            state.pendingSearches.push({
              id: newSearchId,
              query: gap.suggestedSearch,
              target: "base_rate", // Default target for gap-filling
              forSubQuestion: "main",
              priority: gap.importance === "critical" ? "high" : "medium",
            });
            addedGapSearches++;
          }
        }
      }

      debugLog("executeResearchLoop", "Added gap-filling searches", {
        addedSearches: addedGapSearches,
        newPendingTotal: state.pendingSearches.length,
      });
    }
  }

  const exitReason =
    state.round >= state.maxRounds ? "max_rounds_reached" :
    state.pendingSearches.length === 0 ? "no_pending_searches" :
    state.searchResults.length >= CONFIG.maxTotalSearches ? "max_searches_reached" :
    "gap_evaluation_proceed";

  debugLog("executeResearchLoop", "Research loop complete", {
    exitReason,
    totalRounds: state.round,
    totalSearches: state.searchResults.length,
    totalFindings: state.allFindings.length,
    gapEvaluationsPerformed: state.gapEvaluations.length,
    durationMs: Date.now() - loopStartTime,
  });

  return {
    findings: state.allFindings,
    searchResults: state.searchResults,
  };
}

// ============================================================
// Step 1.6: Base Rate Synthesis
// ============================================================

export async function synthesizeBaseRate(
  ctx: Layer1Context,
  parsedQuestion: ParsedQuestion,
  allFindings: Finding[]
): Promise<SynthesizedBaseRate> {
  debugLog("synthesizeBaseRate", "Starting base rate synthesis", {
    findingsCount: allFindings.length,
    findingsWithValues: allFindings.filter((f) => f.value !== null).length,
  });
  ctx.onProgress?.("base_rate_synthesis", "Synthesizing base rate...");

  const mainQuestion = formatMainQuestion(
    parsedQuestion.target,
    parsedQuestion.timeframe
  );
  const allFindingsJson = formatFindingsForPrompt(allFindings);

  debugLog("synthesizeBaseRate", "Calling reasoning model for synthesis");
  const result = await callReasoningModel(
    ctx.reasoningModel,
    BASE_RATE_SYNTHESIS_SYSTEM,
    baseRateSynthesisUser(mainQuestion, allFindingsJson),
    { reasoning: true }
  );

  debugLog("synthesizeBaseRate", "Received response", {
    contentLength: result.content?.length,
  });

  const parsed = extractJson<SynthesizedBaseRate>(result.content);
  if (!parsed) {
    debugError("synthesizeBaseRate", "Failed to extract JSON", {
      rawPreview: result.content?.substring(0, 500),
    });
    throw new Layer1Error(
      "Failed to parse base rate synthesis response",
      "base_rate_synthesis",
      true
    );
  }

  debugLog("synthesizeBaseRate", "Extracted JSON, validating", {
    baseRate: parsed.baseRate,
    confidence: parsed.confidence,
    range: parsed.range,
  });

  const validation = safeParseSynthesizedBaseRate(parsed);
  if (!validation.success) {
    debugLog("synthesizeBaseRate", "Validation failed, attempting fallback", {
      error: validation.error.message,
    });
    // Try to extract a minimal valid base rate
    if (typeof parsed.baseRate === "number") {
      const fallbackResult = {
        baseRate: Math.min(1, Math.max(0, parsed.baseRate)),
        confidence: parsed.confidence || "medium",
        range: parsed.range || [
          Math.max(0, parsed.baseRate - 0.2),
          Math.min(1, parsed.baseRate + 0.2),
        ],
        weights: parsed.weights || [],
        insideViewFactors: parsed.insideViewFactors || [],
        reasoning: parsed.reasoning || "Base rate estimated from available data.",
      };
      debugLog("synthesizeBaseRate", "Fallback extraction successful", {
        baseRate: fallbackResult.baseRate,
        confidence: fallbackResult.confidence,
      });
      return fallbackResult;
    }
    debugError("synthesizeBaseRate", "Fallback extraction failed");
    throw new Layer1Error(
      `Invalid base rate synthesis output: ${validation.error.message}`,
      "base_rate_synthesis",
      true
    );
  }

  debugLog("synthesizeBaseRate", "Base rate synthesis complete", {
    baseRate: validation.data.baseRate,
    confidence: validation.data.confidence,
    range: validation.data.range,
    weightsCount: validation.data.weights?.length,
    insideViewFactorsCount: validation.data.insideViewFactors?.length,
    reasoning: validation.data.reasoning?.substring(0, 100) + "...",
  });

  return validation.data;
}

// ============================================================
// Convert Findings to Reference Classes
// ============================================================

function findingsToReferenceClasses(findings: Finding[]): ReferenceClass[] {
  debugLog("findingsToReferenceClasses", "Converting findings to reference classes", {
    totalFindings: findings.length,
    findingsWithValues: findings.filter((f) => f.value !== null).length,
    findingsNotLowRelevance: findings.filter((f) => f.relevance !== "low").length,
  });

  const referenceClasses = findings
    .filter((f) => f.value !== null && f.relevance !== "low")
    .map((f) => ({
      description: f.description,
      baseRate: f.value!,
      sampleSize: null, // Not always available from findings
      source: f.source,
      url: f.url,
      relevanceScore:
        f.relevance === "high" ? 0.9 : f.relevance === "medium" ? 0.6 : 0.3,
      reasoning: f.caveats.join("; ") || "No caveats noted",
    }));

  debugLog("findingsToReferenceClasses", "Conversion complete", {
    referenceClassCount: referenceClasses.length,
  });

  return referenceClasses;
}

// ============================================================
// Main Layer 1 Execution
// ============================================================

export async function executeLayer1(ctx: Layer1Context): Promise<Layer1Output> {
  const startTime = Date.now();
  let totalTokens = 0;

  debugLog("executeLayer1", "=== LAYER 1 EXECUTION STARTED ===", {
    reasoningModel: ctx.reasoningModel,
    webResearchModel: ctx.webResearchModel,
    statusQuoPreview: ctx.statusQuo
      ? ctx.statusQuo.substring(0, 100) + "..."
      : "Not provided (auto-discovery mode)",
    resolutionConditionsPreview: ctx.resolutionConditions?.substring(0, 100) + "...",
  });

  try {
    // Step 1.0: Auto-discover current-state context from resolution criteria
    debugLog("executeLayer1", "Step 1.0: Starting auto-discovery from resolution criteria");
    const discoveryStart = Date.now();
    const discoveredContext = await discoverCurrentStateFromResolution(
      ctx.resolutionConditions,
      ctx.webResearchModel,
      ctx.onProgress
    );
    debugLog("executeLayer1", "Step 1.0: Auto-discovery complete", {
      durationMs: Date.now() - discoveryStart,
      canonicalQuestion: discoveredContext.canonicalQuestion,
      keyDriverCount: discoveredContext.keyDrivers.length,
      searchAngleCount: discoveredContext.searchAngles.length,
    });

    // Step 1.1: Parse question
    debugLog("executeLayer1", "Step 1.1: Starting question parsing");
    const step1Start = Date.now();
    const parsedQuestion = await parseQuestion(ctx, discoveredContext);
    debugLog("executeLayer1", "Step 1.1: Question parsing complete", {
      durationMs: Date.now() - step1Start,
      target: parsedQuestion.target,
    });

    // Step 1.2: Decompose into sub-questions
    debugLog("executeLayer1", "Step 1.2: Starting Fermi decomposition");
    const step2Start = Date.now();
    const decomposition = await decomposeQuestion(ctx, parsedQuestion);
    debugLog("executeLayer1", "Step 1.2: Decomposition complete", {
      durationMs: Date.now() - step2Start,
      subQuestionCount: decomposition.subQuestions.length,
    });

    // Step 1.3: Plan research
    debugLog("executeLayer1", "Step 1.3: Starting research planning");
    const step3Start = Date.now();
    const researchPlan = await planResearch(ctx, parsedQuestion, decomposition);
    debugLog("executeLayer1", "Step 1.3: Research planning complete", {
      durationMs: Date.now() - step3Start,
      plannedSearches: researchPlan.searches.length,
    });

    // Step 1.4 & 1.5: Execute research loop with gap evaluation
    debugLog("executeLayer1", "Steps 1.4-1.5: Starting research loop");
    const step4Start = Date.now();
    const { findings, searchResults } = await executeResearchLoop(
      ctx,
      parsedQuestion,
      decomposition,
      researchPlan
    );
    debugLog("executeLayer1", "Steps 1.4-1.5: Research loop complete", {
      durationMs: Date.now() - step4Start,
      totalFindings: findings.length,
      totalSearches: searchResults.length,
    });

    // Step 1.6: Synthesize base rate
    debugLog("executeLayer1", "Step 1.6: Starting base rate synthesis");
    const step6Start = Date.now();
    const synthesizedBaseRate = await synthesizeBaseRate(
      ctx,
      parsedQuestion,
      findings
    );
    debugLog("executeLayer1", "Step 1.6: Base rate synthesis complete", {
      durationMs: Date.now() - step6Start,
      baseRate: synthesizedBaseRate.baseRate,
      confidence: synthesizedBaseRate.confidence,
    });

    // Convert to output format
    debugLog("executeLayer1", "Converting findings to reference classes");
    const referenceClasses = findingsToReferenceClasses(findings);

    // Map confidence level to numeric value
    const confidenceToNumber = (conf: string): number => {
      switch (conf) {
        case "high":
          return 0.8;
        case "medium":
          return 0.5;
        case "low":
          return 0.3;
        default:
          return 0.5;
      }
    };

    const output: Layer1Output = {
      parsedQuestion,
      subQuestions: decomposition.subQuestions.map((sq) => ({
        id: sq.id,
        question: sq.question,
        relevanceToMain: sq.whyImportant,
      })),
      referenceClasses,
      synthesizedBaseRate: {
        estimate: synthesizedBaseRate.baseRate,
        confidence: confidenceToNumber(synthesizedBaseRate.confidence),
        reasoning: synthesizedBaseRate.reasoning,
      },
      decompositionReasoning: decomposition.reasoning,
      researchMetadata: {
        totalSearches: searchResults.length,
        searchRounds: Math.ceil(searchResults.length / CONFIG.parallelBatchSize),
        tokensUsed: totalTokens,
        durationMs: Date.now() - startTime,
      },
    };

    debugLog("executeLayer1", "=== LAYER 1 EXECUTION COMPLETE ===", {
      totalDurationMs: Date.now() - startTime,
      baseRateEstimate: output.synthesizedBaseRate.estimate,
      baseRateConfidence: output.synthesizedBaseRate.confidence,
      subQuestionCount: output.subQuestions.length,
      referenceClassCount: output.referenceClasses.length,
      totalSearches: output.researchMetadata?.totalSearches,
      searchRounds: output.researchMetadata?.searchRounds,
    });

    ctx.onProgress?.("layer1_complete", "Layer 1 complete");

    return output;
  } catch (error) {
    const durationMs = Date.now() - startTime;
    if (error instanceof Layer1Error) {
      debugError("executeLayer1", "Layer1Error caught", {
        message: error.message,
        durationMs,
      });
      throw error;
    }
    debugError("executeLayer1", "Unexpected error caught", {
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      durationMs,
    });
    throw new Layer1Error(
      `Unexpected error in Layer 1: ${error instanceof Error ? error.message : "Unknown"}`,
      "unknown",
      false,
      error instanceof Error ? error : undefined
    );
  }
}

// ============================================================
// Multi-Outcome Layer 1: Context Type
// ============================================================

export interface MultiOutcomeLayer1Context {
  statusQuo?: string;
  resolutionConditions: string;
  outcomes: OutcomeDefinition[];
  reasoningModel: string;
  webResearchModel: string;
  onProgress?: (stage: string, message: string) => void;
}

// ============================================================
// Multi-Outcome Layer 1: Decomposition & Initial Analysis
// ============================================================

// Raw type from the prompt response (before mapping to our types)
interface RawDecompositionResult {
  parsedQuestion: {
    target: string;
    timeframe: string;
    resolutionCriteria: string;
  };
  outcomeAnalysis: Array<{
    outcomeId: string;
    label: string;
    keyFactors: string[];
    historicalPrecedents: string[];
    initialBaseRate: number;
    baseRateReasoning: string;
  }>;
  sharedFactors: Array<{
    factor: string;
    affectedOutcomes: string[];
    correlationType: string; // "positive" | "negative" | "complex" from prompt
    description?: string;
  }>;
  competingOutcomes: Array<{
    outcomes: string[];
    relationship: string;
    reasoning: string;
  }>;
  researchQueries: Array<{
    query: string;
    targetOutcomes: string[];
    priority: string;
  }>;
  initialDistribution: Array<{ outcomeId: string; probability: number }>;
}

// Mapped type matching our SharedFactor schema
interface DecompositionResult {
  parsedQuestion: {
    target: string;
    timeframe: string;
    resolutionCriteria: string;
  };
  outcomeAnalysis: Array<{
    outcomeId: string;
    label: string;
    keyFactors: string[];
    historicalPrecedents: string[];
    initialBaseRate: number;
    baseRateReasoning: string;
  }>;
  sharedFactors: SharedFactor[];
  competingOutcomes: Array<{
    outcomes: string[];
    relationship: string;
    reasoning: string;
  }>;
  researchQueries: Array<{
    query: string;
    targetOutcomes: string[];
    priority: string;
  }>;
  initialDistribution: Array<{ outcomeId: string; probability: number }>;
}

// Map raw correlation type to our direction type
function mapCorrelationToDirection(correlationType: string): "increases" | "decreases" | "mixed" {
  switch (correlationType) {
    case "positive":
      return "increases";
    case "negative":
      return "decreases";
    default:
      return "mixed";
  }
}

async function decomposeMultiOutcomeQuestion(
  ctx: MultiOutcomeLayer1Context,
  discoveredContext: DiscoveredContext
): Promise<DecompositionResult> {
  const startTime = Date.now();
  debugLog("decomposeMultiOutcome", "Starting multi-outcome decomposition", {
    outcomeCount: ctx.outcomes.length,
    outcomes: ctx.outcomes.map((o) => o.label),
  });

  ctx.onProgress?.("decomposition", "Analyzing multi-outcome question structure...");

  const result = await callReasoningModel(
    ctx.reasoningModel,
    MULTI_OUTCOME_DECOMPOSITION_SYSTEM,
    multiOutcomeDecompositionUser(
      discoveredContext.currentStateSummary,
      ctx.resolutionConditions,
      ctx.outcomes.map((o) => ({
        id: o.id,
        label: o.label,
        description: o.description,
        isOther: o.isOther,
      }))
    ),
    { reasoning: true }
  );

  const rawParsed = extractJson<RawDecompositionResult>(result.content);
  if (!rawParsed) {
    debugError("decomposeMultiOutcome", "Failed to parse decomposition response");
    throw new Layer1Error(
      "Failed to parse multi-outcome decomposition response",
      "multi_outcome_decomposition",
      true
    );
  }

  // Map raw shared factors to our SharedFactor type
  const sharedFactors: SharedFactor[] = (rawParsed.sharedFactors || []).map((f) => ({
    factor: f.factor,
    affectedOutcomes: f.affectedOutcomes,
    direction: mapCorrelationToDirection(f.correlationType),
    magnitude: "medium" as const, // Default magnitude
    reasoning: f.description,
  }));

  // Normalize the initial distribution to ensure it sums to 1
  let initialDistribution = rawParsed.initialDistribution || [];
  if (initialDistribution.length > 0) {
    const normalized = normalizeProbabilities(initialDistribution);
    initialDistribution = normalized.map((n) => ({
      outcomeId: n.outcomeId,
      probability: n.probability,
    }));
  }

  const result2: DecompositionResult = {
    parsedQuestion: rawParsed.parsedQuestion,
    outcomeAnalysis: rawParsed.outcomeAnalysis || [],
    sharedFactors,
    competingOutcomes: rawParsed.competingOutcomes || [],
    researchQueries: rawParsed.researchQueries || [],
    initialDistribution,
  };

  debugLog("decomposeMultiOutcome", "Decomposition complete", {
    durationMs: Date.now() - startTime,
    sharedFactorCount: result2.sharedFactors?.length || 0,
    researchQueryCount: result2.researchQueries?.length || 0,
  });

  return result2;
}

// ============================================================
// Multi-Outcome Layer 1: Parallel Base Rate Research
// ============================================================

interface OutcomeResearchResult {
  outcomeId: string;
  label: string;
  isOther: boolean;
  findings: Finding[];
  synthesizedBaseRate: {
    estimate: number;
    confidence: string;
    reasoning: string;
  };
  comparativeAdvantages: string[];
  comparativeDisadvantages: string[];
  keyUncertainties: string[];
}

async function researchOutcomeBaseRate(
  ctx: MultiOutcomeLayer1Context,
  outcome: OutcomeDefinition,
  allOutcomeLabels: string[],
  questionContext: string
): Promise<OutcomeResearchResult> {
  const startTime = Date.now();
  debugLog("researchOutcome", `Starting research for outcome: ${outcome.label}`, {
    outcomeId: outcome.id,
    isOther: outcome.isOther,
  });

  try {
    const result = await callWebResearchModel(
      ctx.webResearchModel,
      multiOutcomeBaseRateResearchUser(
        outcome.label,
        outcome.id,
        questionContext,
        ctx.resolutionConditions,
        allOutcomeLabels
      ),
      {
        jsonRequiredFields: [
          "outcomeId",
          "findings",
          "synthesizedBaseRate",
          "comparativeAdvantages",
          "comparativeDisadvantages",
          "keyUncertainties",
        ],
      }
    );

    const parsed = extractJson<{
      outcomeId: string;
      findings: Array<{
        type: string;
        description: string;
        value: number | null;
        source: string;
        url?: string;
        relevance: string;
        caveats: string[];
        dateContext?: string;
      }>;
      synthesizedBaseRate: {
        estimate: number;
        confidence: string;
        reasoning: string;
      };
      comparativeAdvantages: string[];
      comparativeDisadvantages: string[];
      keyUncertainties: string[];
    }>(result.content);

    if (!parsed) {
      debugLog("researchOutcome", `No JSON extracted for ${outcome.label}, using fallback`);
      return {
        outcomeId: outcome.id,
        label: outcome.label,
        isOther: outcome.isOther,
        findings: [],
        synthesizedBaseRate: {
          estimate: outcome.isOther ? 0.1 : 1 / allOutcomeLabels.length,
          confidence: "low",
          reasoning: "Research failed, using uniform fallback",
        },
        comparativeAdvantages: [],
        comparativeDisadvantages: [],
        keyUncertainties: ["Research failed"],
      };
    }

    // Normalize findings
    const normalizedFindings: Finding[] = (parsed.findings || []).map((f) => ({
      type: f.type as Finding["type"],
      description: f.description || "",
      value: typeof f.value === "number" ? Math.min(1, Math.max(0, f.value)) : null,
      source: f.source || "Unknown",
      url: f.url,
      relevance: (f.relevance as Finding["relevance"]) || "medium",
      caveats: Array.isArray(f.caveats) ? f.caveats : [],
    }));

    debugLog("researchOutcome", `Research complete for ${outcome.label}`, {
      durationMs: Date.now() - startTime,
      findingsCount: normalizedFindings.length,
      baseRateEstimate: parsed.synthesizedBaseRate?.estimate,
    });

    return {
      outcomeId: outcome.id,
      label: outcome.label,
      isOther: outcome.isOther,
      findings: normalizedFindings,
      synthesizedBaseRate: {
        estimate: Math.min(1, Math.max(0, parsed.synthesizedBaseRate?.estimate || 0.1)),
        confidence: parsed.synthesizedBaseRate?.confidence || "low",
        reasoning: parsed.synthesizedBaseRate?.reasoning || "No reasoning provided",
      },
      comparativeAdvantages: parsed.comparativeAdvantages || [],
      comparativeDisadvantages: parsed.comparativeDisadvantages || [],
      keyUncertainties: parsed.keyUncertainties || [],
    };
  } catch (error) {
    debugError("researchOutcome", `Research failed for ${outcome.label}`, error);
    return {
      outcomeId: outcome.id,
      label: outcome.label,
      isOther: outcome.isOther,
      findings: [],
      synthesizedBaseRate: {
        estimate: outcome.isOther ? 0.1 : 1 / allOutcomeLabels.length,
        confidence: "low",
        reasoning: `Research failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      },
      comparativeAdvantages: [],
      comparativeDisadvantages: [],
      keyUncertainties: ["Research failed due to error"],
    };
  }
}

async function researchAllOutcomes(
  ctx: MultiOutcomeLayer1Context,
  questionContext: string
): Promise<OutcomeResearchResult[]> {
  const startTime = Date.now();
  const allLabels = ctx.outcomes.map((o) => o.label);

  debugLog("researchAllOutcomes", "Starting parallel outcome research", {
    outcomeCount: ctx.outcomes.length,
  });

  ctx.onProgress?.("research", `Researching ${ctx.outcomes.length} outcomes in parallel...`);

  // Run research for all outcomes in parallel
  const results = await Promise.all(
    ctx.outcomes.map((outcome) =>
      researchOutcomeBaseRate(ctx, outcome, allLabels, questionContext)
    )
  );

  debugLog("researchAllOutcomes", "All outcome research complete", {
    durationMs: Date.now() - startTime,
    totalFindings: results.reduce((sum, r) => sum + r.findings.length, 0),
  });

  return results;
}

// ============================================================
// Multi-Outcome Layer 1: Distribution Synthesis
// ============================================================

interface SynthesisResult {
  distribution: Array<{
    outcomeId: string;
    probability: number;
    confidence: number;
    reasoning: string;
  }>;
  entropyScore: number;
  dominantOutcome: string;
  synthesisReasoning: string;
  keyAssumptions: string[];
  sensitivityNotes: string[];
}

async function synthesizeDistribution(
  ctx: MultiOutcomeLayer1Context,
  outcomeResearch: OutcomeResearchResult[],
  sharedFactors: SharedFactor[],
  questionContext: string
): Promise<SynthesisResult> {
  const startTime = Date.now();
  debugLog("synthesizeDistribution", "Starting distribution synthesis", {
    outcomeCount: outcomeResearch.length,
    sharedFactorCount: sharedFactors.length,
  });

  ctx.onProgress?.("synthesis", "Synthesizing probability distribution...");

  const result = await callReasoningModel(
    ctx.reasoningModel,
    MULTI_OUTCOME_SYNTHESIS_SYSTEM,
    multiOutcomeSynthesisUser(
      questionContext,
      outcomeResearch.map((r) => ({
        outcomeId: r.outcomeId,
        label: r.label,
        isOther: r.isOther,
        synthesizedBaseRate: r.synthesizedBaseRate.estimate,
        confidence: r.synthesizedBaseRate.confidence,
        findings: r.findings.map((f) => ({
          description: f.description,
          value: f.value,
          relevance: f.relevance,
        })),
      })),
      sharedFactors.map((f) => ({
        factor: f.factor,
        affectedOutcomes: f.affectedOutcomes,
        correlationType: f.direction, // Map direction to correlationType for prompt
      }))
    ),
    { reasoning: true }
  );

  const parsed = extractJson<SynthesisResult>(result.content);
  if (!parsed) {
    debugLog("synthesizeDistribution", "Synthesis parsing failed, using normalized base rates");
    // Fall back to normalizing raw base rates
    const rawProbs = outcomeResearch.map((r) => ({
      outcomeId: r.outcomeId,
      probability: r.synthesizedBaseRate.estimate,
    }));
    const normalized = normalizeProbabilities(rawProbs);
    return {
      distribution: normalized.map((n, i) => ({
        outcomeId: n.outcomeId,
        probability: n.probability,
        confidence: outcomeResearch[i].synthesizedBaseRate.confidence === "high" ? 0.8 : outcomeResearch[i].synthesizedBaseRate.confidence === "medium" ? 0.5 : 0.3,
        reasoning: outcomeResearch[i].synthesizedBaseRate.reasoning,
      })),
      entropyScore: 0.5,
      dominantOutcome: "none",
      synthesisReasoning: "Fallback: normalized individual base rate estimates",
      keyAssumptions: ["Synthesis failed; using simple normalization"],
      sensitivityNotes: [],
    };
  }

  // Ensure probabilities sum to 1
  if (parsed.distribution) {
    const normalized = normalizeProbabilities(parsed.distribution);
    parsed.distribution = normalized.map((n) => ({
      outcomeId: n.outcomeId,
      probability: n.probability,
      confidence: parsed.distribution.find((d) => d.outcomeId === n.outcomeId)?.confidence || 0.5,
      reasoning: parsed.distribution.find((d) => d.outcomeId === n.outcomeId)?.reasoning || "",
    }));
  }

  debugLog("synthesizeDistribution", "Synthesis complete", {
    durationMs: Date.now() - startTime,
    entropyScore: parsed.entropyScore,
    dominantOutcome: parsed.dominantOutcome,
  });

  return parsed;
}

// ============================================================
// Multi-Outcome Layer 1: Main Execution
// ============================================================

export async function executeMultiOutcomeLayer1(
  ctx: MultiOutcomeLayer1Context
): Promise<MultiOutcomeLayer1Output> {
  const startTime = Date.now();

  debugLog("executeMultiOutcomeLayer1", "=== MULTI-OUTCOME LAYER 1 STARTED ===", {
    reasoningModel: ctx.reasoningModel,
    webResearchModel: ctx.webResearchModel,
    outcomeCount: ctx.outcomes.length,
    outcomes: ctx.outcomes.map((o) => ({ id: o.id, label: o.label, isOther: o.isOther })),
  });

  try {
    const discoveredContext = await discoverCurrentStateFromResolution(
      ctx.resolutionConditions,
      ctx.webResearchModel
    );

    // Step 1: Decompose the multi-outcome question
    ctx.onProgress?.("layer1_start", "Starting Layer 1: Multi-Outcome Decomposition");
    const decomposition = await decomposeMultiOutcomeQuestion(
      ctx,
      discoveredContext
    );

    // Step 2: Research base rates for each outcome in parallel
    const outcomeResearch = await researchAllOutcomes(
      ctx,
      discoveredContext.currentStateSummary
    );

    // Step 3: Synthesize into final distribution
    const synthesis = await synthesizeDistribution(
      ctx,
      outcomeResearch,
      decomposition.sharedFactors,
      discoveredContext.currentStateSummary
    );

    // Build output matching MultiOutcomeLayer1OutputSchema
    const outcomeAnalysis: OutcomeBaseRate[] = outcomeResearch.map((r) => {
      const synthProb = synthesis.distribution.find((d) => d.outcomeId === r.outcomeId);
      return {
        outcomeId: r.outcomeId,
        baseRate: synthProb?.probability || r.synthesizedBaseRate.estimate,
        referenceClasses: r.findings.slice(0, 5).map((f) => ({
          description: f.description,
          relevanceScore: f.relevance === "high" ? 0.9 : f.relevance === "medium" ? 0.6 : 0.3,
          historicalRate: f.value ?? 0.5,
          source: f.source,
          url: f.url,
        })),
        reasoning: r.synthesizedBaseRate.reasoning,
        researchQueries: r.keyUncertainties,
      };
    });

    const initialDistribution: ProbabilityDistribution = {
      outcomes: synthesis.distribution.map((d) => ({
        outcomeId: d.outcomeId,
        probability: d.probability,
        confidence: d.confidence,
        reasoning: d.reasoning,
      })),
      entropyScore: synthesis.entropyScore,
    };

    // Create sub-questions from outcome analysis
    const subQuestions = ctx.outcomes.map((o) => ({
      question: `What factors influence the probability of ${o.label}?`,
      relevantOutcomes: [o.id],
      importance: "important" as const,
    }));

    const output: MultiOutcomeLayer1Output = {
      parsedQuestion: {
        originalQuestion: discoveredContext.canonicalQuestion || ctx.resolutionConditions,
        clarifiedQuestion: decomposition.parsedQuestion.target,
        timeHorizon: decomposition.parsedQuestion.timeframe,
        resolutionCriteria: [decomposition.parsedQuestion.resolutionCriteria],
        currentState: discoveredContext.currentStateSummary,
      },
      outcomeAnalysis,
      sharedFactors: decomposition.sharedFactors,
      initialDistribution,
      subQuestions,
      researchMetadata: {
        totalSearches: ctx.outcomes.length,
        searchRounds: 1,
        tokensUsed: 0, // Would need to aggregate from API calls
        durationMs: Date.now() - startTime,
      },
    };

    debugLog("executeMultiOutcomeLayer1", "=== MULTI-OUTCOME LAYER 1 COMPLETE ===", {
      durationMs: Date.now() - startTime,
      outcomeCount: output.outcomeAnalysis.length,
      distribution: output.initialDistribution.outcomes.map((o) => ({
        id: o.outcomeId,
        prob: (o.probability * 100).toFixed(1) + "%",
      })),
      entropyScore: output.initialDistribution.entropyScore,
    });

    ctx.onProgress?.("layer1_complete", "Layer 1 complete: Initial distribution synthesized");

    return output;
  } catch (error) {
    const durationMs = Date.now() - startTime;
    debugError("executeMultiOutcomeLayer1", "Multi-outcome Layer 1 failed", {
      error: error instanceof Error ? error.message : error,
      durationMs,
    });

    if (error instanceof Layer1Error) {
      throw error;
    }

    throw new Layer1Error(
      `Multi-outcome Layer 1 failed: ${error instanceof Error ? error.message : "Unknown"}`,
      "multi_outcome_layer1",
      false,
      error instanceof Error ? error : undefined
    );
  }
}

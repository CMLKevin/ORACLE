import {
  callReasoningModel,
  callWebResearchModel,
  extractJson,
} from "../openrouter";
import {
  Layer1Context,
  Layer1Output,
  Layer1Error,
  ParsedQuestion,
  FermiDecomposition,
  ResearchPlan,
  SearchResult,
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
} from "./types";
import {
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
} from "./prompts";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER1 === "true" || process.env.DEBUG === "true";

function debugLog(context: string, message: string, data?: unknown): void {
  if (!DEBUG) return;
  const timestamp = new Date().toISOString();
  const prefix = `[Layer1:${context}]`;
  if (data !== undefined) {
    console.log(`${timestamp} ${prefix} ${message}`, JSON.stringify(data, null, 2));
  } else {
    console.log(`${timestamp} ${prefix} ${message}`);
  }
}

function debugError(context: string, message: string, error?: unknown): void {
  const timestamp = new Date().toISOString();
  const prefix = `[Layer1:${context}:ERROR]`;
  console.error(`${timestamp} ${prefix} ${message}`, error);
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

// ============================================================
// Step 1.1: Question Parsing
// ============================================================

export async function parseQuestion(
  ctx: Layer1Context
): Promise<ParsedQuestion> {
  debugLog("parseQuestion", "Starting question parsing", {
    statusQuo: ctx.statusQuo?.substring(0, 100) + "...",
    resolutionConditions: ctx.resolutionConditions?.substring(0, 100) + "...",
  });
  ctx.onProgress?.("parsing", "Parsing question structure...");

  debugLog("parseQuestion", "Calling reasoning model for question parsing");
  const result = await callReasoningModel(
    ctx.reasoningModel,
    QUESTION_PARSING_SYSTEM,
    questionParsingUser(ctx.statusQuo, ctx.resolutionConditions),
    { reasoning: true }
  );

  debugLog("parseQuestion", "Received response from reasoning model", {
    contentLength: result.content?.length,
  });

  const parsed = extractJson<ParsedQuestion>(result.content);
  if (!parsed) {
    debugError("parseQuestion", "Failed to extract JSON from response", {
      rawContent: result.content?.substring(0, 500),
    });
    throw new Layer1Error(
      "Failed to parse question parsing response",
      "question_parsing",
      true
    );
  }

  debugLog("parseQuestion", "Extracted JSON, validating schema", parsed);

  const validation = safeParseParsedQuestion(parsed);
  if (!validation.success) {
    debugError("parseQuestion", "Schema validation failed", {
      error: validation.error.message,
      parsed,
    });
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

  let parsed = extractJson<PartialFermiDecomposition>(result.content);

  // If extraction failed, try to salvage from raw content
  if (!parsed) {
    debugError("decomposeQuestion", "Failed to extract JSON, attempting manual extraction", {
      rawContent: result.content?.substring(0, 500),
    });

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

  const validation = safeParseFermiDecomposition(parsed);
  if (!validation.success) {
    debugLog("decomposeQuestion", "Validation failed, attempting fallback extraction", {
      error: validation.error.message,
    });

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
      referenceClassSearch(search.query, mainQuestionBrief)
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
    // Return empty result on failure - graceful degradation
    debugError("executeSearch", `Search ${search.id} failed`, {
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      durationMs: Date.now() - searchStartTime,
    });
    console.error(`Search ${search.id} failed:`, error);
    return {
      searchId: search.id,
      query: search.query,
      findings: [],
      gaps: [
        `Search failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      ],
      followUp: [],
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
  const failedSearches = results.filter((r) => r.findings.length === 0 && r.gaps.some((g) => g.startsWith("Search failed")));

  debugLog("executeSearchBatch", "Batch execution complete", {
    batchSize: searches.length,
    totalFindings,
    failedCount: failedSearches.length,
    durationMs: Date.now() - batchStartTime,
    resultSummary: results.map((r) => ({
      searchId: r.searchId,
      findingsCount: r.findings.length,
      hasError: r.gaps.some((g) => g.startsWith("Search failed")),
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
    });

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
    statusQuoPreview: ctx.statusQuo?.substring(0, 100) + "...",
    resolutionConditionsPreview: ctx.resolutionConditions?.substring(0, 100) + "...",
  });

  try {
    // Step 1.1: Parse question
    debugLog("executeLayer1", "Step 1.1: Starting question parsing");
    const step1Start = Date.now();
    const parsedQuestion = await parseQuestion(ctx);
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

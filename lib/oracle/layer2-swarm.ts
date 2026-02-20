import { callReasoningModel, extractJson } from "../openrouter";
import {
  Layer2Context,
  Layer2Output,
  Layer2Error,
  AgentEstimate,
  AgentPersona,
  AgentPersonaId,
  AggregateStats,
  Layer1Output,
  // Multi-outcome types
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer2Output,
  SwarmAgentDistribution,
  OutcomeDisagreement,
  ProbabilityDistribution,
  OutcomeDefinition,
  normalizeProbabilities,
} from "./types";
import {
  AGENT_PERSONAS,
  agentEstimationUser,
  formatDecompositionForAgents,
  formatReferenceClassesForAgents,
  formatMainQuestion,
  // Multi-outcome prompts
  MULTI_OUTCOME_AGENT_SYSTEM,
  multiOutcomeAgentUser,
} from "./prompts";
import {
  aggregateDistributionsGeometric,
  averageJSD,
  calculateOutcomeDisagreement,
  entropyRatio,
} from "./probability-utils";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER2 === "true" || process.env.DEBUG === "true";

function debugLog(context: string, message: string, data?: unknown): void {
  if (!DEBUG) return;
  const timestamp = new Date().toISOString();
  const prefix = `[Layer2:${context}]`;
  if (data !== undefined) {
    console.log(`${timestamp} ${prefix} ${message}`, JSON.stringify(data, null, 2));
  } else {
    console.log(`${timestamp} ${prefix} ${message}`);
  }
}

function debugError(context: string, message: string, error?: unknown): void {
  const timestamp = new Date().toISOString();
  const prefix = `[Layer2:${context}:ERROR]`;
  console.error(`${timestamp} ${prefix} ${message}`, error);
}

// ============================================================
// Configuration
// ============================================================

const CONFIG = {
  minSuccessfulAgents: 3,
  maxReasoningTokens: 8192, // Increased to prevent truncation of JSON responses
  reasoningTemperature: 0.7,
  outlierThresholdSigma: 2,
};

// ============================================================
// Statistics Functions
// ============================================================

/**
 * Calculate the arithmetic mean of an array of numbers
 */
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Calculate the median of an array of numbers
 */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Calculate the standard deviation of an array of numbers
 */
function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const squareDiffs = values.map((v) => Math.pow(v - avg, 2));
  const avgSquareDiff = mean(squareDiffs);
  return Math.sqrt(avgSquareDiff);
}

/**
 * Identify outliers (estimates more than 2 sigma from mean)
 */
function identifyOutliers(
  estimates: AgentEstimate[],
  meanVal: number,
  stdDev: number
): AgentPersonaId[] {
  if (stdDev === 0) return [];
  return estimates
    .filter((e) => Math.abs(e.mainEstimate - meanVal) > CONFIG.outlierThresholdSigma * stdDev)
    .map((e) => e.agentId);
}

/**
 * Calculate convergence score (0-1, higher = more agreement)
 * Uses exponential decay: stdDev of 0 = 1.0, stdDev of 0.25 = ~0.37
 */
function calculateConvergenceScore(stdDev: number): number {
  return Math.exp(-4 * stdDev);
}

/**
 * Calculate aggregate statistics from agent estimates
 */
export function calculateAggregateStats(estimates: AgentEstimate[]): AggregateStats {
  const mainEstimates = estimates.map((e) => e.mainEstimate);

  const meanVal = mean(mainEstimates);
  const medianVal = median(mainEstimates);
  const stdDev = standardDeviation(mainEstimates);
  const minVal = Math.min(...mainEstimates);
  const maxVal = Math.max(...mainEstimates);
  const outliers = identifyOutliers(estimates, meanVal, stdDev);
  const convergenceScore = calculateConvergenceScore(stdDev);

  return {
    mean: meanVal,
    median: medianVal,
    standardDeviation: stdDev,
    range: [minVal, maxVal],
    outliers,
    convergenceScore,
  };
}

// ============================================================
// Agent Response Parsing
// ============================================================

/**
 * Try to extract an estimate from plain text using regex patterns
 * Used as fallback when JSON extraction fails
 */
function extractEstimateFromText(content: string): number | null {
  // Pattern 1: "estimate": 0.XX or "estimate": X.XX
  const jsonPattern = /"estimate"\s*:\s*(0?\.\d+|\d+\.?\d*)/i;
  const jsonMatch = content.match(jsonPattern);
  if (jsonMatch) {
    const val = parseFloat(jsonMatch[1]);
    if (!isNaN(val) && val >= 0 && val <= 1) return val;
    if (!isNaN(val) && val > 1 && val <= 100) return val / 100; // Handle percentage
  }

  // Pattern 2: "XX%" anywhere in text - use exec loop for compatibility
  const percentPattern = /\b(\d{1,3})%/g;
  let percentMatch: RegExpExecArray | null;
  while ((percentMatch = percentPattern.exec(content)) !== null) {
    const val = parseInt(percentMatch[1], 10);
    if (val >= 0 && val <= 100) return val / 100;
  }

  // Pattern 3: "probability of X.XX" or "probability: X.XX"
  const probPattern = /probability[:\s]+(?:of\s+)?(0?\.\d+|\d+\.?\d*)/i;
  const probMatch = content.match(probPattern);
  if (probMatch) {
    const val = parseFloat(probMatch[1]);
    if (!isNaN(val) && val >= 0 && val <= 1) return val;
    if (!isNaN(val) && val > 1 && val <= 100) return val / 100;
  }

  return null;
}

/**
 * Extract confidence from plain text as fallback
 */
function extractConfidenceFromText(content: string): number {
  // Pattern: "confidence": X.XX
  const jsonPattern = /"confidence"\s*:\s*(0?\.\d+|\d+\.?\d*)/i;
  const match = content.match(jsonPattern);
  if (match) {
    const val = parseFloat(match[1]);
    if (!isNaN(val) && val >= 0 && val <= 1) return val;
  }
  // Default medium confidence for fallback parsing
  return 0.4;
}

/**
 * Parse agent response from LLM output into AgentEstimate
 */
function parseAgentResponse(
  content: string,
  agentId: AgentPersonaId,
  agentName: string
): AgentEstimate {
  // Try to extract JSON from response
  const parsed = extractJson<{
    reasoning?: string;
    estimate?: number;
    mainEstimate?: number;
    subQuestionEstimates?: Record<string, number>;
    confidence?: number;
    keyUncertainties?: string[];
    wouldUpdateIf?: string[];
  }>(content);

  // Handle alternate field names (estimate vs mainEstimate)
  let mainEstimate = parsed?.mainEstimate ?? parsed?.estimate;

  // If JSON parsing succeeded but estimate is missing, try regex fallback on the parsed content
  if (parsed && (mainEstimate === undefined || mainEstimate === null)) {
    debugLog("parseAgentResponse", `${agentId} JSON parsed but missing estimate, trying regex fallback`);
    const fallbackEstimate = extractEstimateFromText(content);
    mainEstimate = fallbackEstimate ?? undefined;
  }

  // If JSON parsing failed entirely, try regex fallback
  if (!parsed) {
    debugLog("parseAgentResponse", `${agentId} JSON extraction failed, trying regex fallback`, {
      contentPreview: content?.substring(0, 300),
    });
    const fallbackEstimate = extractEstimateFromText(content);

    if (fallbackEstimate !== null) {
      debugLog("parseAgentResponse", `${agentId} fallback extraction succeeded`, {
        estimate: fallbackEstimate,
      });

      // Build a minimal response from regex extraction
      return {
        agentId,
        agentName,
        mainEstimate: Math.max(0, Math.min(1, fallbackEstimate)),
        subQuestionEstimates: {},
        reasoning: content.substring(0, 500) + (content.length > 500 ? "..." : ""),
        confidence: extractConfidenceFromText(content),
        keyUncertainties: [],
        wouldUpdateIf: [],
      };
    }

    debugError("parseAgentResponse", `Failed to extract estimate from ${agentId} response`, {
      contentPreview: content?.substring(0, 500),
    });
    throw new Error(`Failed to extract JSON or estimate from ${agentId} response`);
  }

  if (mainEstimate === undefined || mainEstimate === null) {
    debugError("parseAgentResponse", `${agentId} response missing estimate field`, parsed);
    throw new Error(`${agentId} response missing estimate field`);
  }

  // Validate estimate is a number
  if (typeof mainEstimate !== "number" || isNaN(mainEstimate)) {
    // Try to parse as string if it was serialized incorrectly
    if (typeof mainEstimate === "string") {
      const parsed = parseFloat(mainEstimate);
      if (!isNaN(parsed)) {
        mainEstimate = parsed;
      } else {
        debugError("parseAgentResponse", `${agentId} estimate is not a valid number`, {
          estimate: mainEstimate,
        });
        throw new Error(`${agentId} estimate is not a valid number`);
      }
    } else {
      debugError("parseAgentResponse", `${agentId} estimate is not a valid number`, {
        estimate: mainEstimate,
      });
      throw new Error(`${agentId} estimate is not a valid number`);
    }
  }

  // Handle percentage values (e.g., 42 instead of 0.42)
  if (mainEstimate > 1 && mainEstimate <= 100) {
    debugLog("parseAgentResponse", `${agentId} converting percentage ${mainEstimate} to decimal`);
    mainEstimate = mainEstimate / 100;
  }

  // Clamp estimate to valid range
  const clampedEstimate = Math.max(0, Math.min(1, mainEstimate));

  // Normalize sub-question estimates
  const normalizedSubQuestionEstimates: Record<string, number> = {};
  if (parsed.subQuestionEstimates && typeof parsed.subQuestionEstimates === "object") {
    for (const [key, value] of Object.entries(parsed.subQuestionEstimates)) {
      if (typeof value === "number" && !isNaN(value)) {
        normalizedSubQuestionEstimates[key] = Math.max(0, Math.min(1, value));
      }
    }
  }

  return {
    agentId,
    agentName,
    mainEstimate: clampedEstimate,
    subQuestionEstimates: normalizedSubQuestionEstimates,
    reasoning: parsed.reasoning || "No reasoning provided",
    confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
    keyUncertainties: Array.isArray(parsed.keyUncertainties) ? parsed.keyUncertainties : [],
    wouldUpdateIf: Array.isArray(parsed.wouldUpdateIf) ? parsed.wouldUpdateIf : [],
  };
}

// ============================================================
// Single Agent Estimation
// ============================================================

/**
 * Run estimation for a single agent
 */
async function runAgentEstimation(
  ctx: Layer2Context,
  agent: AgentPersona,
  layer1Output: Layer1Output
): Promise<AgentEstimate> {
  const startTime = Date.now();

  debugLog("runAgentEstimation", `Starting ${agent.id}`, {
    agentName: agent.name,
    reasoningModel: ctx.reasoningModel,
  });

  // Build user prompt with Layer 1 context
  const mainQuestion = formatMainQuestion(
    layer1Output.parsedQuestion.target,
    layer1Output.parsedQuestion.timeframe
  );

  const resolutionCriteria = `YES: ${layer1Output.parsedQuestion.forYes}\nNO: ${layer1Output.parsedQuestion.forNo}`;

  const userPrompt = agentEstimationUser(
    mainQuestion,
    resolutionCriteria,
    layer1Output.parsedQuestion.timeframe,
    formatDecompositionForAgents(layer1Output),
    layer1Output.synthesizedBaseRate.estimate,
    formatReferenceClassesForAgents(layer1Output.referenceClasses)
  );

  debugLog("runAgentEstimation", `${agent.id} calling reasoning model`, {
    mainQuestion,
    baseRate: layer1Output.synthesizedBaseRate.estimate,
  });

  // Call reasoning model
  const result = await callReasoningModel(
    ctx.reasoningModel,
    agent.systemPrompt,
    userPrompt,
    {
      reasoning: true,
      temperature: CONFIG.reasoningTemperature,
      maxTokens: CONFIG.maxReasoningTokens,
    }
  );

  debugLog("runAgentEstimation", `${agent.id} received response`, {
    contentLength: result.content?.length,
    durationMs: Date.now() - startTime,
  });

  // Parse response
  const estimate = parseAgentResponse(result.content, agent.id, agent.name);

  debugLog("runAgentEstimation", `${agent.id} complete`, {
    estimate: estimate.mainEstimate,
    confidence: estimate.confidence,
    durationMs: Date.now() - startTime,
  });

  return estimate;
}

// ============================================================
// Main Layer 2 Execution
// ============================================================

/**
 * Execute Layer 2: Parallel Estimation Swarm
 *
 * Runs 5 agents in parallel to generate independent probability estimates.
 * Handles partial failures gracefully (minimum 3 successful agents required).
 * Calculates aggregate statistics from successful agent estimates.
 */
export async function executeLayer2(
  ctx: Layer2Context,
  layer1Output: Layer1Output
): Promise<Layer2Output> {
  const startTime = Date.now();
  const agents = Object.values(AGENT_PERSONAS);

  debugLog("executeLayer2", "=== LAYER 2 EXECUTION STARTED ===", {
    agentCount: agents.length,
    reasoningModel: ctx.reasoningModel,
    baseRate: layer1Output.synthesizedBaseRate.estimate,
    subQuestionCount: layer1Output.subQuestions.length,
  });

  ctx.onProgress?.("swarm_start", "Starting 5 parallel agent estimations...");

  // Run all agents in parallel with allSettled for graceful failure handling
  const results = await Promise.allSettled(
    agents.map((agent) => runAgentEstimation(ctx, agent, layer1Output))
  );

  // Process results
  const successful: AgentEstimate[] = [];
  const failed: { agentId: string; agentName: string; error: string }[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const agent = agents[i];

    if (result.status === "fulfilled") {
      successful.push(result.value);
      ctx.onProgress?.(
        "agent_complete",
        `${agent.name}: ${(result.value.mainEstimate * 100).toFixed(0)}%`
      );
      debugLog("executeLayer2", `Agent ${agent.id} succeeded`, {
        estimate: result.value.mainEstimate,
        confidence: result.value.confidence,
      });
    } else {
      const errorMessage = result.reason?.message || "Unknown error";
      failed.push({
        agentId: agent.id,
        agentName: agent.name,
        error: errorMessage,
      });
      ctx.onProgress?.("agent_complete", `${agent.name}: FAILED`);
      debugError("executeLayer2", `Agent ${agent.id} failed`, {
        error: errorMessage,
        reason: result.reason,
      });
    }
  }

  debugLog("executeLayer2", "Agent estimation complete", {
    successful: successful.length,
    failed: failed.length,
    failedAgents: failed.map((f) => f.agentId),
    estimates: successful.map((e) => ({ agent: e.agentId, estimate: e.mainEstimate })),
  });

  // Check minimum threshold
  if (successful.length < CONFIG.minSuccessfulAgents) {
    const failedSummary = failed.map((f) => `${f.agentId}: ${f.error}`).join("; ");
    throw new Layer2Error(
      `Insufficient successful agents: ${successful.length}/${agents.length} ` +
        `(minimum ${CONFIG.minSuccessfulAgents} required). ` +
        `Failed: ${failedSummary}`,
      "agent_estimation",
      false
    );
  }

  // Calculate statistics
  ctx.onProgress?.("statistics_calculation", "Calculating aggregate statistics...");
  const aggregateStats = calculateAggregateStats(successful);

  debugLog("executeLayer2", "Statistics calculated", {
    mean: aggregateStats.mean,
    median: aggregateStats.median,
    stdDev: aggregateStats.standardDeviation,
    range: aggregateStats.range,
    outliers: aggregateStats.outliers,
    convergenceScore: aggregateStats.convergenceScore,
  });

  const output: Layer2Output = {
    agents: successful,
    aggregateStats,
    metadata: {
      totalAgentsAttempted: agents.length,
      successfulAgents: successful.length,
      failedAgents: failed.length,
      failedAgentIds: failed.map((f) => f.agentId),
      tokensUsed: 0, // Token tracking would need to be aggregated from calls
      durationMs: Date.now() - startTime,
    },
  };

  debugLog("executeLayer2", "=== LAYER 2 EXECUTION COMPLETE ===", {
    totalDurationMs: output.metadata.durationMs,
    successfulAgents: output.metadata.successfulAgents,
    meanEstimate: output.aggregateStats.mean,
    medianEstimate: output.aggregateStats.median,
    convergenceScore: output.aggregateStats.convergenceScore,
  });

  ctx.onProgress?.("layer2_complete", "Layer 2 complete");

  return output;
}

// ============================================================
// Multi-Outcome Layer 2: Context & Types
// ============================================================

export interface MultiOutcomeLayer2Context {
  reasoningModel: string;
  outcomes: OutcomeDefinition[];
  onProgress?: (stage: string, message: string) => void;
}

interface MultiOutcomeAgentResponse {
  distribution: Array<{
    outcomeId: string;
    probability: number;
    reasoning?: string;
  }>;
  methodology: string;
  keyAssumptions: string[];
  uncertaintySources?: string[];
  confidence: number;
  wouldUpdateIf?: string[];
}

// ============================================================
// Multi-Outcome Layer 2: Single Agent Estimation
// ============================================================

async function runMultiOutcomeAgentEstimation(
  ctx: MultiOutcomeLayer2Context,
  agent: AgentPersona,
  layer1Output: MultiOutcomeLayer1Output
): Promise<SwarmAgentDistribution> {
  const startTime = Date.now();

  debugLog("runMultiOutcomeAgent", `Starting ${agent.id}`, {
    agentName: agent.name,
    outcomeCount: layer1Output.outcomeAnalysis.length,
  });

  // Build prompt outcome context using canonical outcome definitions from pipeline input.
  const baseRateByOutcomeId = new Map(
    layer1Output.outcomeAnalysis.map((oa) => [oa.outcomeId, oa.baseRate])
  );
  const initialProbByOutcomeId = new Map(
    layer1Output.initialDistribution.outcomes.map((o) => [o.outcomeId, o.probability])
  );
  const fallbackBaseRate = ctx.outcomes.length > 0 ? 1 / ctx.outcomes.length : 0;

  const outcomes = ctx.outcomes.map((outcome) => ({
    id: outcome.id,
    label: outcome.label,
    isOther: outcome.isOther,
    baseRate:
      baseRateByOutcomeId.get(outcome.id) ??
      initialProbByOutcomeId.get(outcome.id) ??
      fallbackBaseRate,
  }));

  const userPrompt = multiOutcomeAgentUser(
    { name: agent.name, description: agent.systemPrompt },
    layer1Output.parsedQuestion.clarifiedQuestion,
    layer1Output.parsedQuestion.resolutionCriteria.join("\n"),
    layer1Output.parsedQuestion.timeHorizon,
    outcomes,
    layer1Output.initialDistribution.outcomes,
    layer1Output.sharedFactors.map((f) => ({
      factor: f.factor,
      direction: f.direction,
      affectedOutcomes: f.affectedOutcomes,
    }))
  );

  debugLog("runMultiOutcomeAgent", `${agent.id} calling reasoning model`);

  const result = await callReasoningModel(
    ctx.reasoningModel,
    MULTI_OUTCOME_AGENT_SYSTEM,
    userPrompt,
    {
      reasoning: true,
      temperature: CONFIG.reasoningTemperature,
      maxTokens: CONFIG.maxReasoningTokens,
    }
  );

  debugLog("runMultiOutcomeAgent", `${agent.id} received response`, {
    contentLength: result.content?.length,
    durationMs: Date.now() - startTime,
  });

  // Parse response
  const parsed = extractJson<MultiOutcomeAgentResponse>(result.content);
  if (!parsed || !parsed.distribution) {
    debugError("runMultiOutcomeAgent", `${agent.id} failed to parse response`);
    throw new Error(`${agent.id} failed to produce valid distribution`);
  }

  // Align model output to known outcomes only, then normalize to keep the
  // distribution exhaustive and stable across all agents.
  const expectedOutcomeIds = outcomes.map((o) => o.id);
  const expectedOutcomeSet = new Set(expectedOutcomeIds);
  const rawByOutcomeId = new Map<string, number>(expectedOutcomeIds.map((id) => [id, 0]));

  let validEntries = 0;
  for (const entry of parsed.distribution) {
    if (
      typeof entry?.outcomeId === "string" &&
      expectedOutcomeSet.has(entry.outcomeId) &&
      typeof entry?.probability === "number" &&
      Number.isFinite(entry.probability)
    ) {
      rawByOutcomeId.set(entry.outcomeId, Math.max(0, entry.probability));
      validEntries += 1;
    }
  }

  if (validEntries === 0) {
    for (const item of layer1Output.initialDistribution.outcomes) {
      if (expectedOutcomeSet.has(item.outcomeId)) {
        rawByOutcomeId.set(item.outcomeId, Math.max(0, item.probability));
      }
    }
  }

  const normalized = normalizeProbabilities(
    expectedOutcomeIds.map((outcomeId) => ({
      outcomeId,
      probability: rawByOutcomeId.get(outcomeId) ?? 0,
    }))
  );

  const distribution: ProbabilityDistribution = {
    outcomes: normalized.map((n) => ({
      outcomeId: n.outcomeId,
      probability: n.probability,
      confidence: parsed.confidence,
      reasoning: parsed.distribution.find((d) => d.outcomeId === n.outcomeId)?.reasoning,
    })),
    entropyScore: undefined,
  };

  debugLog("runMultiOutcomeAgent", `${agent.id} complete`, {
    distribution: distribution.outcomes.map((o) => ({
      id: o.outcomeId,
      prob: (o.probability * 100).toFixed(1) + "%",
    })),
    durationMs: Date.now() - startTime,
  });

  return {
    agentId: agent.id,
    agentPersona: agent.name,
    distribution,
    methodology: parsed.methodology,
    keyAssumptions: parsed.keyAssumptions || [],
    confidenceLevel: parsed.confidence > 0.7 ? "high" : parsed.confidence > 0.4 ? "medium" : "low",
  };
}

// ============================================================
// Multi-Outcome Layer 2: Main Execution
// ============================================================

export async function executeMultiOutcomeLayer2(
  ctx: MultiOutcomeLayer2Context,
  layer1Output: MultiOutcomeLayer1Output
): Promise<MultiOutcomeLayer2Output> {
  const startTime = Date.now();
  const agents = Object.values(AGENT_PERSONAS);

  debugLog("executeMultiOutcomeLayer2", "=== MULTI-OUTCOME LAYER 2 STARTED ===", {
    agentCount: agents.length,
    reasoningModel: ctx.reasoningModel,
    outcomeCount: layer1Output.outcomeAnalysis.length,
  });

  ctx.onProgress?.("swarm_start", `Starting ${agents.length} parallel agent estimations...`);

  // Run all agents in parallel
  const results = await Promise.allSettled(
    agents.map((agent) => runMultiOutcomeAgentEstimation(ctx, agent, layer1Output))
  );

  // Process results
  const successful: SwarmAgentDistribution[] = [];
  const failed: { agentId: string; error: string }[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const agent = agents[i];

    if (result.status === "fulfilled") {
      successful.push(result.value);
      ctx.onProgress?.("agent_complete", `${agent.name}: Distribution estimated`);
      debugLog("executeMultiOutcomeLayer2", `Agent ${agent.id} succeeded`);
    } else {
      failed.push({
        agentId: agent.id,
        error: result.reason?.message || "Unknown error",
      });
      ctx.onProgress?.("agent_complete", `${agent.name}: FAILED`);
      debugError("executeMultiOutcomeLayer2", `Agent ${agent.id} failed`, result.reason);
    }
  }

  // Check minimum threshold
  if (successful.length < CONFIG.minSuccessfulAgents) {
    throw new Layer2Error(
      `Insufficient successful agents: ${successful.length}/${agents.length}`,
      "agent_estimation",
      false
    );
  }

  // Aggregate distributions using geometric mean
  ctx.onProgress?.("aggregation", "Aggregating agent distributions...");
  const distributions = successful.map((s) => s.distribution);
  const aggregatedDistribution = aggregateDistributionsGeometric(distributions);

  // Calculate disagreement metrics
  const jsDivergence = averageJSD(distributions);

  // Preserve canonical labels/isOther flags from the original outcome config.
  const outcomeDefinitions = ctx.outcomes.map((outcome) => ({
    id: outcome.id,
    label: outcome.label,
    isOther: outcome.isOther,
    order: outcome.order,
  }));
  const outcomeDisagreement = calculateOutcomeDisagreement(distributions, outcomeDefinitions);

  // Map outcome disagreement to our output type
  const disagreementOutput: OutcomeDisagreement[] = outcomeDisagreement.map((od) => ({
    outcomeId: od.outcomeId,
    standardDeviation: od.standardDeviation,
    range: od.range,
    coefficientOfVariation: od.coefficientOfVariation,
  }));

  // Calculate average entropy across agent distributions
  const avgEntropy = distributions.length > 0
    ? distributions.reduce((sum, d) => sum + entropyRatio(d), 0) / distributions.length
    : 0;

  const output: MultiOutcomeLayer2Output = {
    agentEstimates: successful,
    aggregatedDistribution,
    outcomeDisagreement: disagreementOutput,
    aggregateMetrics: {
      jensenShannonDivergence: jsDivergence,
      averageEntropy: avgEntropy,
      consensusScore: Math.exp(-4 * jsDivergence), // Same formula as binary
    },
    metadata: {
      totalAgentsAttempted: agents.length,
      successfulAgents: successful.length,
      failedAgents: failed.length,
      failedAgentIds: failed.map((f) => f.agentId),
      tokensUsed: 0,
      durationMs: Date.now() - startTime,
    },
  };

  debugLog("executeMultiOutcomeLayer2", "=== MULTI-OUTCOME LAYER 2 COMPLETE ===", {
    durationMs: Date.now() - startTime,
    successfulAgents: successful.length,
    jsDivergence,
    aggregatedDistribution: output.aggregatedDistribution.outcomes.map((o) => ({
      id: o.outcomeId,
      prob: (o.probability * 100).toFixed(1) + "%",
    })),
  });

  ctx.onProgress?.("layer2_complete", "Layer 2 complete: Agent distributions aggregated");

  return output;
}

import { callReasoningModel, extractJson } from "../openrouter";
import {
  Layer3Context,
  Layer3Output,
  Layer3Error,
  Layer1Output,
  Layer2Output,
  AgentEstimate,
  AgentPersonaId,
  SteelManExchange,
  Round1Output,
  Round2Output,
  Round3Output,
  DevilsAdvocateOutput,
  PreMortemOutput,
  BayesianUpdate,
  ConvergenceMetrics,
  // Multi-outcome types
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer2Output,
  MultiOutcomeLayer3Output,
  PairwiseComparison,
  ProbabilityDistribution,
  normalizeProbabilities,
  OutcomeDefinition,
} from "./types";
import {
  AGENT_PERSONAS,
  STEEL_MANNING_SYSTEM,
  DEVILS_ADVOCATE_SYSTEM,
  PRE_MORTEM_SYSTEM,
  BAYESIAN_UPDATE_SYSTEM,
  steelManningUser,
  devilsAdvocateUser,
  preMortemUser,
  bayesianUpdateUser,
  findMostDifferentAgent,
  calculateConsensus,
  // Multi-outcome prompts
  PAIRWISE_ADVOCATE_SYSTEM,
  pairwiseAdvocateUser,
  PAIRWISE_JUDGE_SYSTEM,
  pairwiseJudgeUser,
  generateComparisonPairs,
} from "./prompts";
import { bradleyTerrySynthesis, checkPairwiseConsistency } from "./probability-utils";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER3 === "true" || process.env.DEBUG === "true";

function debugLog(context: string, message: string, data?: unknown): void {
  if (!DEBUG) return;
  const timestamp = new Date().toISOString();
  const prefix = `[Layer3:${context}]`;
  if (data !== undefined) {
    console.log(`${timestamp} ${prefix} ${message}`, JSON.stringify(data, null, 2));
  } else {
    console.log(`${timestamp} ${prefix} ${message}`);
  }
}

function debugError(context: string, message: string, error?: unknown): void {
  const timestamp = new Date().toISOString();
  const prefix = `[Layer3:${context}:ERROR]`;
  console.error(`${timestamp} ${prefix} ${message}`, error);
}

// ============================================================
// Configuration
// ============================================================

const CONFIG = {
  minSuccessfulAgents: 3,
  maxReasoningTokens: 4096,
  temperature: 0.7,
  steelManMinWords: 150,
  round1Timeout: 60000, // Per agent
  round2Timeout: 45000, // Per call
  round3Timeout: 45000, // Per agent
};

// ============================================================
// Statistics Functions
// ============================================================

/**
 * Calculate variance of an array of numbers
 */
function calculateVariance(values: number[]): number {
  if (values.length === 0) return 0;
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  const squareDiffs = values.map((v) => Math.pow(v - avg, 2));
  return squareDiffs.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Calculate convergence metrics from initial and final variance
 */
function calculateConvergenceMetrics(
  initialVariance: number,
  finalVariance: number
): ConvergenceMetrics {
  const varianceChange = initialVariance - finalVariance;

  let convergenceScore: number;
  if (initialVariance === 0) {
    convergenceScore = 1; // Started converged, stayed converged
  } else {
    convergenceScore = Math.max(0, Math.min(1, varianceChange / initialVariance));
  }

  let interpretation: ConvergenceMetrics["convergenceInterpretation"];
  if (varianceChange < -0.001) {
    interpretation = "divergence";
  } else if (convergenceScore >= 0.5) {
    interpretation = "strong_convergence";
  } else if (convergenceScore >= 0.2) {
    interpretation = "moderate_convergence";
  } else {
    interpretation = "no_change";
  }

  return {
    initialVariance,
    finalVariance,
    varianceChange,
    convergenceScore,
    convergenceInterpretation: interpretation,
  };
}

// ============================================================
// Fallback Functions
// ============================================================

function createFallbackDevilsAdvocate(consensus: number): DevilsAdvocateOutput {
  return {
    consensusValue: consensus,
    tooHighArguments: ["Devil's Advocate analysis failed - unable to generate counterarguments"],
    tooLowArguments: ["Devil's Advocate analysis failed - unable to generate counterarguments"],
    blindSpots: ["Analysis incomplete due to error"],
    mostDangerousAssumption: "Unknown - analysis failed",
  };
}

function createFallbackPreMortem(): PreMortemOutput {
  return {
    ifConsensusWasTooHigh: {
      whatActuallyHappened: "Pre-mortem analysis failed",
      missedSignals: ["Analysis incomplete"],
      wrongAssumptions: ["Analysis incomplete"],
    },
    ifConsensusWasTooLow: {
      whatActuallyHappened: "Pre-mortem analysis failed",
      missedSignals: ["Analysis incomplete"],
      wrongAssumptions: ["Analysis incomplete"],
    },
    mostVulnerableAssumption: "Unknown - analysis failed",
  };
}

// ============================================================
// Round 1: Steel-Manning (Parallel for performance)
// ============================================================

/**
 * Run steel-manning round for a single agent
 */
async function runSteelManForAgent(
  ctx: Layer3Context,
  agent: AgentEstimate,
  allEstimates: Array<{ agentId: AgentPersonaId; agentName: string; estimate: number; reasoning: string }>
): Promise<SteelManExchange | null> {
  const startTime = Date.now();

  debugLog("runSteelManForAgent", `Starting ${agent.agentId}`, {
    agentName: agent.agentName,
    estimate: agent.mainEstimate,
  });

  try {
    // Find the agent with the most different estimate
    const mostDifferent = findMostDifferentAgent(
      agent.agentId,
      agent.mainEstimate,
      allEstimates.map((e) => ({ agentId: e.agentId, estimate: e.estimate }))
    );

    const persona = AGENT_PERSONAS[agent.agentId];

    // Build the prompt
    const userPrompt = steelManningUser(
      allEstimates,
      agent.mainEstimate,
      mostDifferent.estimate,
      mostDifferent.agentId
    );

    // Call the model
    const result = await callReasoningModel(
      ctx.reasoningModel,
      persona.systemPrompt + "\n\n" + STEEL_MANNING_SYSTEM,
      userPrompt,
      {
        reasoning: true,
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
      }
    );

    // Parse the response
    const parsed = extractJson<{
      steelMan?: {
        targetAgent?: string;
        theirEstimate?: number;
        strongestCase?: string;
      };
      defense?: {
        responseToSteelMan?: string;
        updatedEstimate?: number;
        updateReason?: string;
      };
    }>(result.content);

    if (!parsed || !parsed.steelMan || !parsed.defense) {
      debugError("runSteelManForAgent", `Failed to parse response for ${agent.agentId}`, {
        contentPreview: result.content?.substring(0, 500),
      });
      return null;
    }

    const exchange: SteelManExchange = {
      agentId: agent.agentId,
      agentName: agent.agentName,
      originalEstimate: agent.mainEstimate,
      steelMan: {
        targetAgent: (parsed.steelMan.targetAgent as AgentPersonaId) || mostDifferent.agentId,
        theirEstimate: parsed.steelMan.theirEstimate ?? mostDifferent.estimate,
        strongestCase: parsed.steelMan.strongestCase || "No argument provided",
      },
      defense: {
        responseToSteelMan: parsed.defense.responseToSteelMan || "No response provided",
        updatedEstimate: Math.max(0, Math.min(1, parsed.defense.updatedEstimate ?? agent.mainEstimate)),
        updateReason: parsed.defense.updateReason || "No reason provided",
      },
    };

    debugLog("runSteelManForAgent", `${agent.agentId} complete`, {
      originalEstimate: exchange.originalEstimate,
      updatedEstimate: exchange.defense.updatedEstimate,
      delta: exchange.defense.updatedEstimate - exchange.originalEstimate,
      durationMs: Date.now() - startTime,
    });

    return exchange;
  } catch (error) {
    debugError("runSteelManForAgent", `Error for ${agent.agentId}`, error);
    return null;
  }
}

/**
 * Run steel-manning round (parallel for ~5x speedup)
 */
async function runSteelManningRound(
  ctx: Layer3Context,
  initialEstimates: Array<{ agentId: AgentPersonaId; agentName: string; estimate: number; reasoning: string }>
): Promise<Round1Output> {
  debugLog("runSteelManningRound", "Starting Round 1: Steel-Manning (PARALLEL)", {
    agentCount: initialEstimates.length,
  });

  ctx.onProgress?.("round1_agent", "Running all 5 agents in parallel...");

  // Convert to AgentEstimate format for the function
  const agentEstimates: AgentEstimate[] = initialEstimates.map((e) => ({
    agentId: e.agentId,
    agentName: e.agentName,
    mainEstimate: e.estimate,
    subQuestionEstimates: {},
    reasoning: e.reasoning,
    confidence: 0.5,
    keyUncertainties: [],
    wouldUpdateIf: [],
  }));

  // Run ALL agents in parallel for ~5x speedup
  const steelManPromises = agentEstimates.map((agent) =>
    runSteelManForAgent(ctx, agent, initialEstimates)
  );

  const results = await Promise.allSettled(steelManPromises);

  const exchanges: SteelManExchange[] = [];
  const updatedEstimates: Partial<Record<AgentPersonaId, number>> = {};
  const failures: string[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const agent = agentEstimates[i];

    if (result.status === "fulfilled" && result.value !== null) {
      exchanges.push(result.value);
      updatedEstimates[agent.agentId] = result.value.defense.updatedEstimate;
    } else {
      // Fallback: keep original estimate
      updatedEstimates[agent.agentId] = agent.mainEstimate;
      const reason = result.status === "rejected" ? result.reason : "null response";
      failures.push(`${agent.agentId}: ${reason}`);
      debugError("runSteelManningRound", `Agent ${agent.agentId} failed`, reason);
    }
  }

  // Require at least 3 successful agents (same as other rounds)
  if (exchanges.length < CONFIG.minSuccessfulAgents) {
    throw new Layer3Error(
      `Only ${exchanges.length}/${agentEstimates.length} Steel-Manning agents succeeded. Minimum is ${CONFIG.minSuccessfulAgents}. Failures: ${failures.join("; ")}`,
      "round1",
      1,
      false
    );
  }

  debugLog("runSteelManningRound", "Round 1 complete (PARALLEL)", {
    successCount: exchanges.length,
    totalCount: agentEstimates.length,
    failureCount: failures.length,
    estimates: updatedEstimates,
  });

  return {
    exchanges,
    estimatesAfterRound: updatedEstimates as Record<AgentPersonaId, number>,
  };
}

// ============================================================
// Round 2: Adversarial Injection (Parallel)
// ============================================================

/**
 * Run Devil's Advocate analysis
 */
async function runDevilsAdvocate(
  ctx: Layer3Context,
  round1Estimates: Record<string, number>,
  consensus: number
): Promise<DevilsAdvocateOutput> {
  const startTime = Date.now();

  debugLog("runDevilsAdvocate", "Starting Devil's Advocate", {
    consensus,
    estimates: round1Estimates,
  });

  ctx.onProgress?.("devils_advocate", "Running Devil's Advocate...");

  try {
    const userPrompt = devilsAdvocateUser(round1Estimates, consensus);

    const result = await callReasoningModel(
      ctx.reasoningModel,
      DEVILS_ADVOCATE_SYSTEM,
      userPrompt,
      {
        reasoning: true,
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
      }
    );

    const parsed = extractJson<{
      consensusValue?: number;
      tooHighArguments?: string[];
      tooLowArguments?: string[];
      blindSpots?: string[];
      mostDangerousAssumption?: string;
    }>(result.content);

    if (!parsed) {
      throw new Error("Failed to parse Devil's Advocate response");
    }

    const output: DevilsAdvocateOutput = {
      consensusValue: parsed.consensusValue ?? consensus,
      tooHighArguments: parsed.tooHighArguments || ["No arguments provided"],
      tooLowArguments: parsed.tooLowArguments || ["No arguments provided"],
      blindSpots: parsed.blindSpots || [],
      mostDangerousAssumption: parsed.mostDangerousAssumption || "Unknown",
    };

    debugLog("runDevilsAdvocate", "Devil's Advocate complete", {
      durationMs: Date.now() - startTime,
      tooHighCount: output.tooHighArguments.length,
      tooLowCount: output.tooLowArguments.length,
      blindSpotCount: output.blindSpots.length,
    });

    return output;
  } catch (error) {
    debugError("runDevilsAdvocate", "Error", error);
    throw new Layer3Error("Failed to run Devil's Advocate", "devils_advocate", 2, true, error as Error);
  }
}

/**
 * Run Pre-Mortem analysis
 */
async function runPreMortem(
  ctx: Layer3Context,
  consensus: number,
  layer1Output: Layer1Output
): Promise<PreMortemOutput> {
  const startTime = Date.now();

  debugLog("runPreMortem", "Starting Pre-Mortem", {
    consensus,
    question: layer1Output.parsedQuestion.target,
  });

  ctx.onProgress?.("pre_mortem", "Running Pre-Mortem analysis...");

  try {
    const userPrompt = preMortemUser(
      consensus,
      layer1Output.parsedQuestion.target,
      layer1Output.parsedQuestion.timeframe
    );

    const result = await callReasoningModel(
      ctx.reasoningModel,
      PRE_MORTEM_SYSTEM,
      userPrompt,
      {
        reasoning: true,
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
      }
    );

    const parsed = extractJson<{
      ifConsensusWasTooHigh?: {
        whatActuallyHappened?: string;
        missedSignals?: string[];
        wrongAssumptions?: string[];
      };
      ifConsensusWasTooLow?: {
        whatActuallyHappened?: string;
        missedSignals?: string[];
        wrongAssumptions?: string[];
      };
      mostVulnerableAssumption?: string;
    }>(result.content);

    if (!parsed) {
      throw new Error("Failed to parse Pre-Mortem response");
    }

    const output: PreMortemOutput = {
      ifConsensusWasTooHigh: {
        whatActuallyHappened: parsed.ifConsensusWasTooHigh?.whatActuallyHappened || "Not provided",
        missedSignals: parsed.ifConsensusWasTooHigh?.missedSignals || [],
        wrongAssumptions: parsed.ifConsensusWasTooHigh?.wrongAssumptions || [],
      },
      ifConsensusWasTooLow: {
        whatActuallyHappened: parsed.ifConsensusWasTooLow?.whatActuallyHappened || "Not provided",
        missedSignals: parsed.ifConsensusWasTooLow?.missedSignals || [],
        wrongAssumptions: parsed.ifConsensusWasTooLow?.wrongAssumptions || [],
      },
      mostVulnerableAssumption: parsed.mostVulnerableAssumption || "Unknown",
    };

    debugLog("runPreMortem", "Pre-Mortem complete", {
      durationMs: Date.now() - startTime,
      mostVulnerableAssumption: output.mostVulnerableAssumption,
    });

    return output;
  } catch (error) {
    debugError("runPreMortem", "Error", error);
    throw new Layer3Error("Failed to run Pre-Mortem", "pre_mortem", 2, true, error as Error);
  }
}

/**
 * Run adversarial injection round (parallel)
 */
async function runAdversarialRound(
  ctx: Layer3Context,
  round1Estimates: Partial<Record<AgentPersonaId, number>>,
  consensus: number,
  layer1Output: Layer1Output
): Promise<Round2Output> {
  debugLog("runAdversarialRound", "Starting Round 2: Adversarial Injection", {
    consensus,
  });

  // Run Devil's Advocate and Pre-Mortem in parallel
  const [devilsAdvocateResult, preMortemResult] = await Promise.allSettled([
    runDevilsAdvocate(ctx, round1Estimates, consensus),
    runPreMortem(ctx, consensus, layer1Output),
  ]);

  const devilsAdvocate =
    devilsAdvocateResult.status === "fulfilled"
      ? devilsAdvocateResult.value
      : createFallbackDevilsAdvocate(consensus);

  const preMortem =
    preMortemResult.status === "fulfilled"
      ? preMortemResult.value
      : createFallbackPreMortem();

  if (devilsAdvocateResult.status === "rejected") {
    debugError("runAdversarialRound", "Devil's Advocate failed, using fallback", devilsAdvocateResult.reason);
  }

  if (preMortemResult.status === "rejected") {
    debugError("runAdversarialRound", "Pre-Mortem failed, using fallback", preMortemResult.reason);
  }

  debugLog("runAdversarialRound", "Round 2 complete", {
    devilsAdvocateSuccess: devilsAdvocateResult.status === "fulfilled",
    preMortemSuccess: preMortemResult.status === "fulfilled",
  });

  return { devilsAdvocate, preMortem };
}

// ============================================================
// Round 3: Bayesian Update (Parallel)
// ============================================================

/**
 * Run Bayesian update for a single agent
 */
async function runAgentBayesianUpdate(
  ctx: Layer3Context,
  agent: AgentEstimate,
  round1: Round1Output,
  round2: Round2Output
): Promise<BayesianUpdate> {
  const startTime = Date.now();
  const round1Estimate = round1.estimatesAfterRound[agent.agentId] ?? agent.mainEstimate;

  debugLog("runAgentBayesianUpdate", `Starting ${agent.agentId}`, {
    agentName: agent.agentName,
    round1Estimate,
  });

  ctx.onProgress?.("round3_agent", agent.agentName);

  try {
    const persona = AGENT_PERSONAS[agent.agentId];

    const userPrompt = bayesianUpdateUser(
      JSON.stringify(round1, null, 2),
      JSON.stringify(round2.devilsAdvocate, null, 2),
      JSON.stringify(round2.preMortem, null, 2),
      round1Estimate
    );

    const result = await callReasoningModel(
      ctx.reasoningModel,
      persona.systemPrompt + "\n\n" + BAYESIAN_UPDATE_SYSTEM,
      userPrompt,
      {
        reasoning: true,
        temperature: CONFIG.temperature,
        maxTokens: CONFIG.maxReasoningTokens,
      }
    );

    const parsed = extractJson<{
      previousEstimate?: number;
      finalEstimate?: number;
      delta?: number;
      mostInfluentialArgument?: string;
      updateReasoning?: string;
      remainingDisagreement?: string;
    }>(result.content);

    if (!parsed) {
      throw new Error(`Failed to parse Bayesian update response for ${agent.agentId}`);
    }

    const finalEstimate = Math.max(0, Math.min(1, parsed.finalEstimate ?? round1Estimate));
    const calculatedDelta = finalEstimate - round1Estimate;

    const update: BayesianUpdate = {
      agentId: agent.agentId,
      agentName: agent.agentName,
      previousEstimate: round1Estimate,
      finalEstimate,
      delta: parsed.delta ?? calculatedDelta,
      mostInfluentialArgument: parsed.mostInfluentialArgument || "Not specified",
      updateReasoning: parsed.updateReasoning || "Not specified",
      remainingDisagreement: parsed.remainingDisagreement || "None specified",
    };

    debugLog("runAgentBayesianUpdate", `${agent.agentId} complete`, {
      previousEstimate: update.previousEstimate,
      finalEstimate: update.finalEstimate,
      delta: update.delta,
      durationMs: Date.now() - startTime,
    });

    return update;
  } catch (error) {
    debugError("runAgentBayesianUpdate", `Error for ${agent.agentId}`, error);
    throw error;
  }
}

/**
 * Run Bayesian update round (parallel)
 */
async function runBayesianUpdateRound(
  ctx: Layer3Context,
  round1: Round1Output,
  round2: Round2Output,
  originalAgents: AgentEstimate[]
): Promise<Round3Output> {
  debugLog("runBayesianUpdateRound", "Starting Round 3: Bayesian Update", {
    agentCount: originalAgents.length,
  });

  // Run all agents in parallel
  const updatePromises = originalAgents.map((agent) =>
    runAgentBayesianUpdate(ctx, agent, round1, round2)
  );

  const results = await Promise.allSettled(updatePromises);
  const finalEstimates: BayesianUpdate[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const agent = originalAgents[i];

    if (result.status === "fulfilled") {
      finalEstimates.push(result.value);
    } else {
      // Fallback: Use Round 1 estimate with no update
      const round1Estimate = round1.estimatesAfterRound[agent.agentId] ?? agent.mainEstimate;
      finalEstimates.push({
        agentId: agent.agentId,
        agentName: agent.agentName,
        previousEstimate: round1Estimate,
        finalEstimate: round1Estimate,
        delta: 0,
        mostInfluentialArgument: "Update failed - maintaining previous estimate",
        updateReasoning: "Error during Bayesian update",
        remainingDisagreement: "Unknown due to error",
      });
      debugError("runBayesianUpdateRound", `Agent ${agent.agentId} failed, using fallback`, result.reason);
    }
  }

  // Check minimum successful agents
  const successfulCount = results.filter((r) => r.status === "fulfilled").length;
  if (successfulCount < CONFIG.minSuccessfulAgents) {
    throw new Layer3Error(
      `Only ${successfulCount} agents completed Round 3, minimum is ${CONFIG.minSuccessfulAgents}`,
      "round3",
      3,
      false
    );
  }

  debugLog("runBayesianUpdateRound", "Round 3 complete", {
    successfulCount,
    totalCount: originalAgents.length,
    estimates: finalEstimates.map((e) => ({
      agent: e.agentId,
      previous: e.previousEstimate,
      final: e.finalEstimate,
      delta: e.delta,
    })),
  });

  return { finalEstimates };
}

// ============================================================
// Main Layer 3 Execution
// ============================================================

/**
 * Execute Layer 3: Adversarial Debate
 *
 * Three-round debate process (all rounds now parallel for performance):
 * - Round 1: Steel-Manning (parallel) - each agent steel-mans and defends ~5x faster
 * - Round 2: Adversarial Injection (parallel) - Devil's Advocate + Pre-Mortem
 * - Round 3: Bayesian Update (parallel) - all agents update based on debate
 */
export async function executeLayer3(
  ctx: Layer3Context,
  layer2Output: Layer2Output,
  layer1Output: Layer1Output
): Promise<Layer3Output> {
  const startTime = Date.now();

  debugLog("executeLayer3", "=== LAYER 3 EXECUTION STARTED ===", {
    agentCount: layer2Output.agents.length,
    reasoningModel: ctx.reasoningModel,
    initialMean: layer2Output.aggregateStats.mean,
    initialMedian: layer2Output.aggregateStats.median,
  });

  ctx.onProgress?.("debate_start", "Starting adversarial debate...");

  // Prepare initial estimates from Layer 2
  const initialEstimates = layer2Output.agents.map((a) => ({
    agentId: a.agentId,
    agentName: a.agentName,
    estimate: a.mainEstimate,
    reasoning: a.reasoning,
  }));

  // Calculate initial variance for convergence metrics
  const initialVariance = calculateVariance(initialEstimates.map((e) => e.estimate));

  debugLog("executeLayer3", "Initial state", {
    initialVariance,
    estimates: initialEstimates.map((e) => ({ agent: e.agentId, estimate: e.estimate })),
  });

  // Round 1: Steel-Manning (sequential)
  const round1Start = Date.now();
  ctx.onProgress?.("round1_start", "Round 1: Steel-Manning...");
  const round1 = await runSteelManningRound(ctx, initialEstimates);
  const round1Duration = Date.now() - round1Start;
  ctx.onProgress?.("round1_complete", `Round 1 complete (${round1.exchanges.length} exchanges)`);

  debugLog("executeLayer3", "Round 1 complete", {
    exchangeCount: round1.exchanges.length,
    durationMs: round1Duration,
    estimatesAfterRound: round1.estimatesAfterRound,
  });

  // Calculate consensus for Round 2
  const round1EstimateValues = Object.values(round1.estimatesAfterRound);
  const consensus = calculateConsensus(round1EstimateValues);

  debugLog("executeLayer3", "Consensus calculated", {
    consensus,
    round1Estimates: round1EstimateValues,
  });

  // Round 2: Adversarial Injection (parallel)
  const round2Start = Date.now();
  ctx.onProgress?.("round2_start", "Round 2: Adversarial Injection...");
  const round2 = await runAdversarialRound(ctx, round1.estimatesAfterRound, consensus, layer1Output);
  const round2Duration = Date.now() - round2Start;
  ctx.onProgress?.("round2_complete", "Round 2 complete");

  debugLog("executeLayer3", "Round 2 complete", {
    durationMs: round2Duration,
    mostDangerousAssumption: round2.devilsAdvocate.mostDangerousAssumption,
    mostVulnerableAssumption: round2.preMortem.mostVulnerableAssumption,
  });

  // Round 3: Bayesian Update (parallel)
  const round3Start = Date.now();
  ctx.onProgress?.("round3_start", "Round 3: Bayesian Update...");
  const round3 = await runBayesianUpdateRound(ctx, round1, round2, layer2Output.agents);
  const round3Duration = Date.now() - round3Start;
  ctx.onProgress?.("round3_complete", `Round 3 complete (${round3.finalEstimates.length} updates)`);

  debugLog("executeLayer3", "Round 3 complete", {
    updateCount: round3.finalEstimates.length,
    durationMs: round3Duration,
    finalEstimates: round3.finalEstimates.map((e) => ({
      agent: e.agentId,
      final: e.finalEstimate,
      delta: e.delta,
    })),
  });

  // Calculate convergence metrics
  ctx.onProgress?.("convergence_calculation", "Calculating convergence metrics...");
  const finalVariance = calculateVariance(round3.finalEstimates.map((e) => e.finalEstimate));
  const convergenceMetrics = calculateConvergenceMetrics(initialVariance, finalVariance);

  debugLog("executeLayer3", "Convergence metrics calculated", {
    initialVariance: convergenceMetrics.initialVariance,
    finalVariance: convergenceMetrics.finalVariance,
    varianceChange: convergenceMetrics.varianceChange,
    convergenceScore: convergenceMetrics.convergenceScore,
    interpretation: convergenceMetrics.convergenceInterpretation,
  });

  const totalDuration = Date.now() - startTime;

  const output: Layer3Output = {
    round1,
    round2,
    round3,
    convergenceMetrics,
    metadata: {
      round1DurationMs: round1Duration,
      round2DurationMs: round2Duration,
      round3DurationMs: round3Duration,
      totalDurationMs: totalDuration,
      tokensUsed: 0, // Token tracking would need to be aggregated from calls
      successfulAgents: round3.finalEstimates.length,
      failedAgents: layer2Output.agents.length - round3.finalEstimates.length,
    },
  };

  debugLog("executeLayer3", "=== LAYER 3 EXECUTION COMPLETE ===", {
    totalDurationMs: totalDuration,
    convergenceScore: convergenceMetrics.convergenceScore,
    convergenceInterpretation: convergenceMetrics.convergenceInterpretation,
    finalEstimates: round3.finalEstimates.map((e) => e.finalEstimate),
    finalMean: round3.finalEstimates.reduce((sum, e) => sum + e.finalEstimate, 0) / round3.finalEstimates.length,
  });

  ctx.onProgress?.("layer3_complete", `Debate complete in ${(totalDuration / 1000).toFixed(1)}s`);

  return output;
}

// ============================================================
// Multi-Outcome Layer 3: Pairwise Debate Implementation
// ============================================================

export interface MultiOutcomeLayer3Context {
  reasoningModel: string;
  outcomes: OutcomeDefinition[]; // Full outcome definitions with isOther, order, etc.
  onProgress?: (stage: string, message: string) => void;
}

interface AdvocateResponse {
  mainArgument: string;
  supportingPoints: string[];
  counterToOpposition?: string;
  oddsRatio: number;
  confidence: number;
}

interface JudgeResponse {
  winningOutcome: string;
  oddsRatio: number;
  strengthOfPreference: string;
  keyReasonForDecision: string;
  qualityAssessment: {
    outcomeAArguments: number;
    outcomeBArguments: number;
  };
  uncertaintyNotes: string[];
}

// Conduct a single pairwise debate between two outcomes
async function conductPairwiseDebate(
  ctx: MultiOutcomeLayer3Context,
  outcomeA: { id: string; label: string; currentProb: number },
  outcomeB: { id: string; label: string; currentProb: number },
  questionContext: string
): Promise<PairwiseComparison> {
  const startTime = Date.now();

  debugLog("conductPairwiseDebate", `Starting debate: ${outcomeA.id} vs ${outcomeB.id}`);

  // Round 1: Advocate A argues for outcome A
  const advocateAResult = await callReasoningModel(
    ctx.reasoningModel,
    PAIRWISE_ADVOCATE_SYSTEM,
    pairwiseAdvocateUser(outcomeA, outcomeB, questionContext, "A"),
    { reasoning: true, temperature: CONFIG.temperature }
  );

  const advocateAParsed = extractJson<AdvocateResponse>(advocateAResult.content);
  if (!advocateAParsed) {
    debugError("conductPairwiseDebate", `Advocate A failed for ${outcomeA.id}`);
    throw new Layer3Error(`Advocate A failed for ${outcomeA.id}`, "pairwise_debate", 1, true);
  }

  // Round 2: Advocate B argues for outcome B (with A's arguments)
  const advocateBResult = await callReasoningModel(
    ctx.reasoningModel,
    PAIRWISE_ADVOCATE_SYSTEM,
    pairwiseAdvocateUser(
      outcomeA,
      outcomeB,
      questionContext,
      "B",
      advocateAParsed.mainArgument
    ),
    { reasoning: true, temperature: CONFIG.temperature }
  );

  const advocateBParsed = extractJson<AdvocateResponse>(advocateBResult.content);
  if (!advocateBParsed) {
    debugError("conductPairwiseDebate", `Advocate B failed for ${outcomeB.id}`);
    throw new Layer3Error(`Advocate B failed for ${outcomeB.id}`, "pairwise_debate", 2, true);
  }

  // Round 3: Judge evaluates both arguments
  const judgeResult = await callReasoningModel(
    ctx.reasoningModel,
    PAIRWISE_JUDGE_SYSTEM,
    pairwiseJudgeUser(
      outcomeA,
      outcomeB,
      questionContext,
      [advocateAParsed.mainArgument, ...advocateAParsed.supportingPoints],
      [advocateBParsed.mainArgument, ...advocateBParsed.supportingPoints]
    ),
    { reasoning: true, temperature: CONFIG.temperature }
  );

  const judgeParsed = extractJson<JudgeResponse>(judgeResult.content);
  if (!judgeParsed) {
    debugError("conductPairwiseDebate", `Judge failed for ${outcomeA.id} vs ${outcomeB.id}`);
    throw new Layer3Error(`Judge failed for ${outcomeA.id} vs ${outcomeB.id}`, "pairwise_debate", 3, true);
  }

  // Build the pairwise comparison result matching the schema
  const pairwiseResult: PairwiseComparison = {
    id: `${outcomeA.id}-vs-${outcomeB.id}`,
    outcomeA: outcomeA.id,
    outcomeB: outcomeB.id,
    rounds: [
      {
        roundNumber: 1,
        advocateA: {
          argument: `${advocateAParsed.mainArgument}\n\nSupporting points:\n${advocateAParsed.supportingPoints.map((p, i) => `${i + 1}. ${p}`).join("\n")}`,
          evidenceCited: advocateAParsed.supportingPoints,
          strengthScore: advocateAParsed.confidence,
        },
        advocateB: {
          argument: `${advocateBParsed.mainArgument}\n\nSupporting points:\n${advocateBParsed.supportingPoints.map((p, i) => `${i + 1}. ${p}`).join("\n")}`,
          evidenceCited: advocateBParsed.supportingPoints,
          strengthScore: advocateBParsed.confidence,
        },
        judgeAssessment: {
          relativeOdds: judgeParsed.oddsRatio,
          confidence: (judgeParsed.qualityAssessment.outcomeAArguments + judgeParsed.qualityAssessment.outcomeBArguments) / 2,
          reasoning: judgeParsed.keyReasonForDecision,
        },
      },
    ],
    finalRelativeOdds: judgeParsed.oddsRatio,
    convergenceAchieved: true, // Single round, so we consider it converged
  };

  debugLog("conductPairwiseDebate", `Debate complete: ${outcomeA.id} vs ${outcomeB.id}`, {
    winner: judgeParsed.winningOutcome,
    oddsRatio: judgeParsed.oddsRatio,
    strength: judgeParsed.strengthOfPreference,
    durationMs: Date.now() - startTime,
  });

  return pairwiseResult;
}

// Build odds matrix from pairwise comparisons
function buildOddsMatrix(
  outcomes: Array<{ id: string }>,
  comparisons: PairwiseComparison[]
): Map<string, Map<string, number>> {
  const matrix = new Map<string, Map<string, number>>();

  // Initialize matrix
  for (const outcome of outcomes) {
    matrix.set(outcome.id, new Map<string, number>());
    for (const other of outcomes) {
      if (outcome.id !== other.id) {
        matrix.get(outcome.id)!.set(other.id, 1.0); // Default equal odds
      }
    }
  }

  // Fill in from comparisons
  // finalRelativeOdds > 1 means A is favored, < 1 means B is favored
  for (const comp of comparisons) {
    const aRow = matrix.get(comp.outcomeA);
    const bRow = matrix.get(comp.outcomeB);

    if (aRow && bRow) {
      // finalRelativeOdds represents P(A)/P(B)
      aRow.set(comp.outcomeB, comp.finalRelativeOdds);
      bRow.set(comp.outcomeA, 1 / comp.finalRelativeOdds);
    }
  }

  return matrix;
}

// Main multi-outcome Layer 3 execution
export async function executeMultiOutcomeLayer3(
  ctx: MultiOutcomeLayer3Context,
  layer1Output: MultiOutcomeLayer1Output,
  layer2Output: MultiOutcomeLayer2Output
): Promise<MultiOutcomeLayer3Output> {
  const startTime = Date.now();

  // Use full outcome definitions from context
  const outcomeDefinitions = ctx.outcomes;

  // Create outcomes with current probabilities for debate context
  const outcomesWithProbs = layer2Output.aggregatedDistribution.outcomes.map((o) => {
    const fullDef = outcomeDefinitions.find((def) => def.id === o.outcomeId);
    return {
      id: o.outcomeId,
      label: fullDef?.label ?? o.outcomeId,
      currentProb: o.probability,
    };
  });

  const questionContext = layer1Output.parsedQuestion.clarifiedQuestion;

  debugLog("executeMultiOutcomeLayer3", "=== MULTI-OUTCOME LAYER 3 STARTED ===", {
    outcomeCount: outcomeDefinitions.length,
    reasoningModel: ctx.reasoningModel,
  });

  // Generate all pairs using outcomes with probability info
  const pairs = generateComparisonPairs(outcomesWithProbs);
  const pairCount = pairs.length;

  debugLog("executeMultiOutcomeLayer3", `Generated ${pairCount} pairwise comparisons`);
  ctx.onProgress?.("pairwise_start", `Starting ${pairCount} pairwise debates...`);

  // Run debates in batches of 4 for efficiency
  const BATCH_SIZE = 4;
  const comparisons: PairwiseComparison[] = [];
  const failed: { pairId: string; error: string }[] = [];

  for (let i = 0; i < pairs.length; i += BATCH_SIZE) {
    const batch = pairs.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(pairs.length / BATCH_SIZE);

    ctx.onProgress?.("pairwise_batch", `Debate batch ${batchNum}/${totalBatches}...`);

    const results = await Promise.allSettled(
      batch.map((pair) =>
        conductPairwiseDebate(
          ctx,
          { ...pair.outcomeA, currentProb: outcomesWithProbs.find((o) => o.id === pair.outcomeA.id)?.currentProb || 0 },
          { ...pair.outcomeB, currentProb: outcomesWithProbs.find((o) => o.id === pair.outcomeB.id)?.currentProb || 0 },
          questionContext
        )
      )
    );

    for (let j = 0; j < results.length; j++) {
      const result = results[j];
      const pair = batch[j];
      const pairId = `${pair.outcomeA.id}-${pair.outcomeB.id}`;

      if (result.status === "fulfilled") {
        comparisons.push(result.value);
      } else {
        failed.push({
          pairId,
          error: result.reason?.message || "Unknown error",
        });
        debugError("executeMultiOutcomeLayer3", `Debate failed: ${pairId}`, result.reason);
      }
    }
  }

  debugLog("executeMultiOutcomeLayer3", "Pairwise debates complete", {
    successful: comparisons.length,
    failed: failed.length,
  });

  // Check if we have enough comparisons
  if (comparisons.length < pairCount / 2) {
    throw new Layer3Error(
      `Insufficient pairwise comparisons: ${comparisons.length}/${pairCount}`,
      "pairwise_debate",
      1, // Round 1 as default for general failures
      false // Not recoverable
    );
  }

  // Build odds matrix from comparisons
  const oddsMatrixObj: Record<string, Record<string, number>> = {};
  const outcomeIds = outcomeDefinitions.map((o) => o.id);

  // Initialize matrix with default odds of 1.0
  for (const id of outcomeIds) {
    oddsMatrixObj[id] = {};
    for (const otherId of outcomeIds) {
      if (id !== otherId) {
        oddsMatrixObj[id][otherId] = 1.0;
      }
    }
  }

  // Fill in from pairwise comparisons
  for (const comp of comparisons) {
    oddsMatrixObj[comp.outcomeA][comp.outcomeB] = comp.finalRelativeOdds;
    oddsMatrixObj[comp.outcomeB][comp.outcomeA] = 1 / comp.finalRelativeOdds;
  }

  // Check consistency (returns a number 0-1, where 1 is perfectly consistent)
  const consistencyScore = checkPairwiseConsistency(comparisons, outcomeDefinitions);

  debugLog("executeMultiOutcomeLayer3", "Consistency check", {
    consistencyScore,
    isHighlyConsistent: consistencyScore > 0.8,
  });

  // Synthesize using Bradley-Terry
  ctx.onProgress?.("synthesis", "Synthesizing distribution via Bradley-Terry...");

  const synthesizedDistribution = bradleyTerrySynthesis(comparisons, outcomeDefinitions);

  debugLog("executeMultiOutcomeLayer3", "Bradley-Terry synthesis complete", {
    distribution: synthesizedDistribution.outcomes.map((o) => ({
      id: o.outcomeId,
      prob: (o.probability * 100).toFixed(1) + "%",
    })),
  });

  // Analyze the "Other" outcome if present
  const otherOutcome = outcomeDefinitions.find((o) => o.isOther);
  const otherAnalysis = otherOutcome
    ? {
        totalOtherProbability:
          synthesizedDistribution.outcomes.find((o) => o.outcomeId === otherOutcome.id)
            ?.probability ?? 0,
        mainContributors: ["Unexpected scenarios", "Unmodeled factors"],
        reasoning: "Represents probability mass for outcomes not explicitly enumerated",
      }
    : undefined;

  const totalDurationMs = Date.now() - startTime;

  const output: MultiOutcomeLayer3Output = {
    pairwiseComparisons: comparisons,
    oddsMatrix: oddsMatrixObj,
    synthesizedDistribution,
    synthesisMethod: "bradley_terry",
    consistencyScore,
    otherOutcomeAnalysis: otherAnalysis,
    metadata: {
      // Using binary Layer3 metadata schema - adapting for pairwise context
      round1DurationMs: Math.floor(totalDurationMs * 0.33), // Advocate A phase
      round2DurationMs: Math.floor(totalDurationMs * 0.33), // Advocate B phase
      round3DurationMs: Math.floor(totalDurationMs * 0.34), // Judge phase
      totalDurationMs,
      tokensUsed: 0, // Would need to track from API calls
      successfulAgents: comparisons.length,
      failedAgents: failed.length,
    },
  };

  debugLog("executeMultiOutcomeLayer3", "=== MULTI-OUTCOME LAYER 3 COMPLETE ===", {
    durationMs: Date.now() - startTime,
    comparisons: comparisons.length,
    consistencyScore,
  });

  ctx.onProgress?.("layer3_complete", "Pairwise debate complete");

  return output;
}

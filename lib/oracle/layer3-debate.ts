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
} from "./prompts";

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

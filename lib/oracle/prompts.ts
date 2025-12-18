// ============================================================
// ORACLE Layer 1 Prompts - Decomposition Engine
// Based on prompts.md specification
// ============================================================

// ============================================================
// Shared Constants
// ============================================================

/**
 * Critical instruction appended to prompts requiring JSON output.
 * This helps prevent LLMs from wrapping JSON in markdown code blocks.
 */
export const JSON_CRITICAL_INSTRUCTION = `

CRITICAL: Output ONLY the JSON object. Do NOT use markdown code blocks. Do NOT include any text before or after the JSON. Start your response with { and end with }.`;

// ============================================================
// Layer 1.1: Question Parsing
// ============================================================

export const QUESTION_PARSING_SYSTEM = `Parse forecasting questions into structured components. Extract the prediction target, timeframe, resolution criteria, and current state. Flag any ambiguities in the resolution conditions.`;

export function questionParsingUser(
  statusQuo: string,
  resolutionConditions: string
): string {
  return `Parse this forecasting question:

STATUS QUO:
${statusQuo}

RESOLUTION CONDITIONS:
${resolutionConditions}

Respond with this exact JSON structure:

{
  "target": "<string: the specific outcome being predicted>",
  "timeframe": "<string: deadline or time period, e.g. 'by December 2025' or 'within 6 months'>",
  "forYes": "<string: exact conditions that would resolve this to YES>",
  "forNo": "<string: exact conditions that would resolve this to NO>",
  "ambiguities": [
    "<string: any unclear aspect of the resolution criteria>"
  ],
  "currentState": "<string: 2-3 sentence summary of the status quo>"
}

Example output:
{
  "target": "Federal Reserve cutting interest rates by 50+ basis points",
  "timeframe": "by March 2025",
  "forYes": "Fed announces cumulative rate cuts of 50bp or more from current level",
  "forNo": "Fed keeps rates unchanged or cuts less than 50bp total",
  "ambiguities": ["Does 'cutting' include emergency cuts or only scheduled FOMC decisions?"],
  "currentState": "The Fed funds rate is currently at 5.25-5.50%. Inflation has cooled to 3.2% but remains above target. Markets are pricing in 25bp cut in December."
}`;
}

// ============================================================
// Layer 1.2: Fermi Decomposition
// ============================================================

export const FERMI_DECOMPOSITION_SYSTEM = `Decompose forecasting questions into 4-6 independent sub-questions. Good sub-questions are easier to estimate than the main question, relatively uncorrelated with each other, and amenable to base rate reasoning.`;

export function fermiDecompositionUser(
  mainQuestion: string,
  timeframe: string
): string {
  return `Decompose this question into sub-questions:

QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}

Respond with this exact JSON structure:

{
  "strategy": "<'conjunctive' | 'disjunctive' | 'mixed'>",
  "subQuestions": [
    {
      "id": "<string: sq1, sq2, etc.>",
      "question": "<string: the sub-question>",
      "whyImportant": "<string: how this affects the main question>",
      "referenceClassHint": "<string: what to search for base rates>"
    }
  ],
  "combinationLogic": "<string: how to combine sub-question probabilities>",
  "reasoning": "<string: why you chose this decomposition>"
}

Example output:
{
  "strategy": "conjunctive",
  "subQuestions": [
    {
      "id": "sq1",
      "question": "Will inflation data continue trending downward through Q1 2025?",
      "whyImportant": "Fed needs confidence inflation is controlled before cutting",
      "referenceClassHint": "historical inflation trajectories after peaks"
    },
    {
      "id": "sq2",
      "question": "Will labor market show signs of weakening?",
      "whyImportant": "Employment softening often precedes rate cuts",
      "referenceClassHint": "unemployment trends before Fed easing cycles"
    },
    {
      "id": "sq3",
      "question": "Will the Fed pivot from hawkish to dovish rhetoric?",
      "whyImportant": "Rhetoric shifts typically precede policy changes by 2-3 months",
      "referenceClassHint": "Fed communication patterns before rate cuts"
    }
  ],
  "combinationLogic": "P(main) ≈ P(sq1) × P(sq2) × P(sq3) with some positive correlation",
  "reasoning": "Rate cuts require multiple conditions: controlled inflation, labor weakness, and Fed willingness. These are somewhat correlated but estimable independently."
}`;
}

// ============================================================
// Layer 1.3: Research Planning
// ============================================================

export const RESEARCH_PLANNING_SYSTEM = `Plan 6-10 web searches to find base rates and reference classes. Cover: historical precedents, prediction markets (Metaculus, Polymarket), expert forecasts, and relevant statistics. Prioritize searches most likely to yield useful base rates.`;

export function researchPlanningUser(
  mainQuestion: string,
  subQuestionsJson: string
): string {
  return `Plan research for this forecast:

QUESTION: ${mainQuestion}
SUB-QUESTIONS: ${subQuestionsJson}

Respond with this exact JSON structure:

{
  "searches": [
    {
      "id": "<string: s1, s2, etc.>",
      "query": "<string: the search query>",
      "target": "<'base_rate' | 'prediction_market' | 'expert' | 'statistic'>",
      "forSubQuestion": "<string: 'main' or 'sq1', 'sq2', etc.>",
      "priority": "<'high' | 'medium' | 'low'>"
    }
  ],
  "parallelBatch1": ["<list of search ids to run first, in parallel>"],
  "parallelBatch2": ["<list of search ids to run second, if needed>"]
}

Example output:
{
  "searches": [
    {
      "id": "s1",
      "query": "Metaculus Federal Reserve interest rate predictions 2025",
      "target": "prediction_market",
      "forSubQuestion": "main",
      "priority": "high"
    },
    {
      "id": "s2",
      "query": "historical Fed rate cuts after inflation peaks frequency",
      "target": "base_rate",
      "forSubQuestion": "sq1",
      "priority": "high"
    },
    {
      "id": "s3",
      "query": "CME FedWatch tool current probabilities",
      "target": "prediction_market",
      "forSubQuestion": "main",
      "priority": "high"
    }
  ],
  "parallelBatch1": ["s1", "s2", "s3"],
  "parallelBatch2": ["s4", "s5"]
}`;
}

// ============================================================
// Layer 1.4: Reference Class Search (Web Research - User Only)
// ============================================================

export function referenceClassSearch(
  searchQuery: string,
  mainQuestionBrief: string
): string {
  return `Find base rates and reference classes for forecasting.

SEARCH FOR: ${searchQuery}
CONTEXT: ${mainQuestionBrief}

Look for: historical frequencies, prediction market prices, expert estimates, statistical data.

Respond with this exact JSON structure:

{
  "findings": [
    {
      "type": "<'base_rate' | 'market' | 'expert' | 'statistic'>",
      "description": "<string: what you found>",
      "value": <number between 0 and 1, or null if not a probability>,
      "source": "<string: publication, site, or author>",
      "url": "<string: source URL>",
      "relevance": "<'high' | 'medium' | 'low'>",
      "caveats": ["<string: limitations or concerns>"]
    }
  ],
  "gaps": ["<string: what you looked for but couldn't find>"],
  "followUp": ["<string: suggested additional searches>"]
}

Example output:
{
  "findings": [
    {
      "type": "market",
      "description": "Polymarket 'Fed cuts 50bp+ by March 2025' trading at 62%",
      "value": 0.62,
      "source": "Polymarket",
      "url": "https://polymarket.com/...",
      "relevance": "high",
      "caveats": ["thin liquidity", "last updated 2 days ago"]
    },
    {
      "type": "base_rate",
      "description": "Fed has cut rates within 6 months of inflation peaking in 4 of 6 post-1980 cycles",
      "value": 0.67,
      "source": "Federal Reserve Economic Data",
      "url": "https://fred.stlouisfed.org/...",
      "relevance": "medium",
      "caveats": ["small sample size", "different economic contexts"]
    }
  ],
  "gaps": ["Could not find academic forecasts for this specific scenario"],
  "followUp": ["search for Fed governor speeches on rate path"]
}`;
}

// ============================================================
// Layer 1.5: Gap Evaluation
// ============================================================

export const GAP_EVALUATION_SYSTEM = `Evaluate research completeness. Identify critical gaps. Recommend 'proceed' or 'search_more'. Be honest about diminishing returns—don't recommend more searches if unlikely to find useful new information.`;

export function gapEvaluationUser(
  mainQuestion: string,
  subQuestionsJson: string,
  allFindingsJson: string
): string {
  return `Evaluate research coverage:

QUESTION: ${mainQuestion}
SUB-QUESTIONS: ${subQuestionsJson}
FINDINGS: ${allFindingsJson}

Respond with this exact JSON structure:

{
  "coverage": {
    "main": "<'good' | 'partial' | 'poor'>",
    "subQuestions": {
      "<sq_id>": "<'good' | 'partial' | 'poor'>"
    }
  },
  "criticalGaps": [
    {
      "description": "<string: what's missing>",
      "suggestedSearch": "<string: search query to fill gap>",
      "importance": "<'critical' | 'important' | 'minor'>"
    }
  ],
  "recommendation": "<'proceed' | 'search_more'>",
  "reasoning": "<string: why you made this recommendation>"
}

Example output:
{
  "coverage": {
    "main": "good",
    "subQuestions": {
      "sq1": "good",
      "sq2": "partial",
      "sq3": "poor"
    }
  },
  "criticalGaps": [
    {
      "description": "No data on Fed rhetoric patterns before cuts",
      "suggestedSearch": "Fed FOMC statement language before rate cuts historical analysis",
      "importance": "important"
    }
  ],
  "recommendation": "search_more",
  "reasoning": "sq3 has no reference classes yet, and it's a key driver. One more search round should fill this."
}`;
}

// ============================================================
// Layer 1.6: Base Rate Synthesis
// ============================================================

export const BASE_RATE_SYNTHESIS_SYSTEM = `Synthesize reference classes into a base rate estimate. Weight by relevance and sample size. This is the outside view starting point—not the final forecast. Clearly state uncertainty.`;

export function baseRateSynthesisUser(
  mainQuestion: string,
  allFindingsJson: string
): string {
  return `Synthesize a base rate estimate:

QUESTION: ${mainQuestion}
ALL FINDINGS: ${allFindingsJson}

Respond with this exact JSON structure:

{
  "baseRate": <number between 0 and 1>,
  "confidence": "<'low' | 'medium' | 'high'>",
  "range": [<lower bound>, <upper bound>],
  "weights": [
    {
      "source": "<string: finding source>",
      "weight": <number between 0 and 1>,
      "why": "<string: reason for this weight>"
    }
  ],
  "insideViewFactors": [
    "<string: factors that might push estimate up or down from base rate>"
  ],
  "reasoning": "<string: how you arrived at this base rate>"
}

Example output:
{
  "baseRate": 0.58,
  "confidence": "medium",
  "range": [0.45, 0.70],
  "weights": [
    {
      "source": "Polymarket current price",
      "weight": 0.4,
      "why": "Most directly relevant, real money at stake, but thin liquidity"
    },
    {
      "source": "Historical Fed cutting frequency",
      "weight": 0.3,
      "why": "Good base rate but different macro context"
    },
    {
      "source": "CME FedWatch",
      "weight": 0.3,
      "why": "Professional traders, but only prices in next meeting"
    }
  ],
  "insideViewFactors": [
    "Current inflation trajectory steeper than historical average (pushes up)",
    "Election year may make Fed more cautious (pushes down)",
    "Banking stress could accelerate cuts (pushes up)"
  ],
  "reasoning": "Weighted average of market prices (62%, 55%) and historical base rate (67%), adjusted slightly down for Fed caution. Wide range reflects genuine uncertainty about macro trajectory."
}`;
}

// ============================================================
// Utility Functions
// ============================================================

/**
 * Create a brief question summary for search context
 */
export function createBriefQuestion(target: string, timeframe: string): string {
  return `${target} by ${timeframe}`;
}

/**
 * Format the main question from parsed components
 */
export function formatMainQuestion(
  target: string,
  timeframe: string
): string {
  // Clean up the target to form a proper question
  const cleanTarget = target.trim();

  // Check if target already forms a question
  if (cleanTarget.startsWith("Will") || cleanTarget.startsWith("Whether")) {
    return `${cleanTarget} by ${timeframe}?`;
  }

  return `Will ${cleanTarget} by ${timeframe}?`;
}

/**
 * Truncate text for use in prompts to avoid token limits
 */
export function truncateForPrompt(text: string, maxLength: number = 2000): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.slice(0, maxLength - 3) + "...";
}

/**
 * Format findings for inclusion in prompts
 */
export function formatFindingsForPrompt(
  findings: Array<{
    type: string;
    description: string;
    value: number | null;
    source: string;
    relevance: string;
  }>
): string {
  return JSON.stringify(
    findings.map((f) => ({
      type: f.type,
      description: truncateForPrompt(f.description, 500),
      value: f.value,
      source: f.source,
      relevance: f.relevance,
    })),
    null,
    2
  );
}

/**
 * Format sub-questions for inclusion in prompts
 */
export function formatSubQuestionsForPrompt(
  subQuestions: Array<{
    id: string;
    question: string;
    whyImportant?: string;
    referenceClassHint?: string;
  }>
): string {
  return JSON.stringify(
    subQuestions.map((sq) => ({
      id: sq.id,
      question: sq.question,
      hint: sq.referenceClassHint || sq.whyImportant,
    })),
    null,
    2
  );
}

// ============================================================
// Layer 2: Agent Estimation Prompts
// ============================================================

/**
 * Common preamble for all forecasting agents
 */
export const AGENT_PREAMBLE = `You are a forecasting agent. You MUST respond with ONLY a valid JSON object.

CRITICAL RULES:
1. Your ENTIRE response must be a valid JSON object - nothing else
2. Start with { and end with }
3. NO markdown, NO code blocks, NO explanatory text outside JSON
4. Include the "estimate" field with a decimal probability (0.0 to 1.0)
5. Use granular probabilities (e.g., 0.67 not 0.70)
6. Keep reasoning concise (100-150 words max)`;

/**
 * Agent personas with their specific system prompts
 */
export const AGENT_PERSONAS = {
  base_analyst: {
    id: "base_analyst" as const,
    name: "Base Analyst",
    description: "Balanced, neutral, no systematic biases",
    systemPrompt: `${AGENT_PREAMBLE}

You are the Base Analyst: balanced, neutral, no systematic biases. Weight evidence on its merits. You anchor the ensemble.`,
  },
  skeptical_analyst: {
    id: "skeptical_analyst" as const,
    name: "Skeptical Analyst",
    description: "Emphasizes failure modes and regression to mean",
    systemPrompt: `${AGENT_PREAMBLE}

You are the Skeptical Analyst. Emphasize: regression to mean, base rate neglect, obstacles and failure modes. Lean toward "it probably won't happen" unless evidence is overwhelming.`,
  },
  constructive_analyst: {
    id: "constructive_analyst" as const,
    name: "Constructive Analyst",
    description: "Focuses on mechanisms and pathways",
    systemPrompt: `${AGENT_PREAMBLE}

You are the Constructive Analyst. Emphasize: mechanisms, pathways, theories of change. Ask "what would need to be true?" and evaluate each condition. Lean toward finding how outcomes could occur.`,
  },
  historical_analyst: {
    id: "historical_analyst" as const,
    name: "Historical Analyst",
    description: "Heavy emphasis on base rates and historical patterns",
    systemPrompt: `${AGENT_PREAMBLE}

You are the Historical Analyst. Anchor heavily to base rates. Require strong evidence to deviate from historical patterns. "This time is different" needs extraordinary proof.`,
  },
  quantitative_analyst: {
    id: "quantitative_analyst" as const,
    name: "Quantitative Analyst",
    description: "Explicit probability models and mathematical reasoning",
    systemPrompt: `${AGENT_PREAMBLE}

You are the Quantitative Analyst. Build explicit probability models. Think in betting odds. Combine sub-probabilities mathematically. Be precise but acknowledge model uncertainty.`,
  },
} as const;

/**
 * User prompt for agent estimation
 */
export function agentEstimationUser(
  mainQuestion: string,
  resolutionCriteria: string,
  timeframe: string,
  decompositionJson: string,
  synthesizedBaseRate: number,
  referenceClassesJson: string
): string {
  // Parse reference classes to get a brief summary
  let refClassSummary = "";
  try {
    const refs = JSON.parse(referenceClassesJson);
    if (Array.isArray(refs) && refs.length > 0) {
      refClassSummary = refs.slice(0, 3).map((r: { description?: string; baseRate?: number }) =>
        `${r.description?.substring(0, 80) || "Unknown"}: ${((r.baseRate || 0) * 100).toFixed(0)}%`
      ).join("; ");
    }
  } catch { refClassSummary = "See decomposition"; }

  return `QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}
RESOLUTION: ${resolutionCriteria.substring(0, 200)}
BASE RATE: ${(synthesizedBaseRate * 100).toFixed(0)}%
CONTEXT: ${decompositionJson.substring(0, 300)}
REFERENCES: ${refClassSummary}

RESPOND WITH ONLY THIS JSON (no other text, start with {):

{"estimate": <0.0-1.0>, "confidence": <0.0-1.0>, "reasoning": "<100 word analysis>", "keyUncertainties": ["<factor1>", "<factor2>"], "wouldUpdateIf": ["<condition>"]}

EXAMPLE:
{"estimate": 0.42, "confidence": 0.6, "reasoning": "Base rate of ${(synthesizedBaseRate * 100).toFixed(0)}% adjusted for current conditions. Key factors include timing and precedent.", "keyUncertainties": ["Market conditions", "Policy timing"], "wouldUpdateIf": ["Major policy change"]}`;
}

/**
 * Format decomposition for agent prompts
 */
export function formatDecompositionForAgents(layer1Output: {
  subQuestions: Array<{ id: string; question: string; relevanceToMain: string }>;
  synthesizedBaseRate: { estimate: number; confidence: number; reasoning: string };
}): string {
  return JSON.stringify(
    {
      subQuestions: layer1Output.subQuestions,
      decompositionReasoning: layer1Output.synthesizedBaseRate.reasoning,
    },
    null,
    2
  );
}

/**
 * Format reference classes for agent prompts
 */
export function formatReferenceClassesForAgents(
  referenceClasses: Array<{
    description: string;
    baseRate: number;
    source: string;
    relevanceScore: number;
  }>
): string {
  return JSON.stringify(
    referenceClasses.slice(0, 10).map((rc) => ({
      description: rc.description.substring(0, 300),
      baseRate: rc.baseRate,
      source: rc.source,
      relevance: rc.relevanceScore,
    })),
    null,
    2
  );
}

// ============================================================
// Layer 3: Adversarial Debate Prompts
// ============================================================

/**
 * Steel-manning system prompt (Round 1)
 */
export const STEEL_MANNING_SYSTEM = `You're in a forecasting debate. First, steel-man the position most different from yours—give the STRONGEST case for their view. Then defend your own position, directly addressing the counterargument you just made.`;

/**
 * Steel-manning user prompt (Round 1)
 */
export function steelManningUser(
  allAgentEstimates: Array<{
    agentId: string;
    agentName: string;
    estimate: number;
    reasoning: string;
  }>,
  yourEstimate: number,
  mostDifferentEstimate: number,
  mostDifferentAgent: string
): string {
  return `ESTIMATES FROM ALL AGENTS:
${JSON.stringify(allAgentEstimates, null, 2)}

YOUR ESTIMATE: ${yourEstimate}
MOST DIFFERENT ESTIMATE: ${mostDifferentEstimate} from ${mostDifferentAgent}

Respond with this exact JSON structure:

{
  "steelMan": {
    "targetAgent": "<string: agent id you're steel-manning>",
    "theirEstimate": <number>,
    "strongestCase": "<string: the best argument FOR their position, minimum 150 words>"
  },
  "defense": {
    "responseToSteelMan": "<string: how you address the counterargument>",
    "updatedEstimate": <number between 0 and 1>,
    "updateReason": "<string: why you did or didn't change your estimate>"
  }
}
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Devil's Advocate system prompt (Round 2)
 */
export const DEVILS_ADVOCATE_SYSTEM = `You are the Devil's Advocate. Attack the emerging consensus from BOTH directions—argue it could be too high AND too low. Identify blind spots. Do NOT give your own estimate. Your job is to stress-test, not predict.`;

/**
 * Devil's Advocate user prompt (Round 2)
 */
export function devilsAdvocateUser(
  round1Estimates: Record<string, number>,
  consensusEstimate: number
): string {
  return `ESTIMATES AFTER ROUND 1:
${JSON.stringify(round1Estimates, null, 2)}

CURRENT CONSENSUS: approximately ${(consensusEstimate * 100).toFixed(0)}%

Respond with this exact JSON structure:

{
  "consensusValue": <number: the consensus you identified>,
  "tooHighArguments": [
    "<string: reason consensus might be too high>"
  ],
  "tooLowArguments": [
    "<string: reason consensus might be too low>"
  ],
  "blindSpots": [
    "<string: what the agents seem to be ignoring>"
  ],
  "mostDangerousAssumption": "<string: the assumption most likely to be wrong>"
}
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Pre-mortem system prompt (Round 2)
 */
export const PRE_MORTEM_SYSTEM = `You are the Pre-Mortem Analyst. Imagine the consensus prediction failed badly. Work backward: what happened? What did we miss? Analyze BOTH failure modes: consensus was too high, and consensus was too low.`;

/**
 * Pre-mortem user prompt (Round 2)
 */
export function preMortemUser(
  consensusEstimate: number,
  mainQuestion: string,
  timeframe: string
): string {
  return `CONSENSUS ESTIMATE: ${(consensusEstimate * 100).toFixed(0)}%
QUESTION: ${mainQuestion}
RESOLUTION DATE: ${timeframe}

Respond with this exact JSON structure:

{
  "ifConsensusWasTooHigh": {
    "whatActuallyHappened": "<string: narrative of how YES failed to occur>",
    "missedSignals": ["<string: warning signs that were ignored>"],
    "wrongAssumptions": ["<string: beliefs that proved false>"]
  },
  "ifConsensusWasTooLow": {
    "whatActuallyHappened": "<string: narrative of how YES occurred more strongly than expected>",
    "missedSignals": ["<string: bullish signals that were ignored>"],
    "wrongAssumptions": ["<string: overly cautious beliefs that proved false>"]
  },
  "mostVulnerableAssumption": "<string: the single assumption most likely to be wrong>"
}
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Bayesian update system prompt (Round 3)
 */
export const BAYESIAN_UPDATE_SYSTEM = `Update your probability estimate based on the full debate transcript. Explain what arguments influenced you. If you didn't change, explain why the arguments weren't persuasive. Large updates require strong justification.`;

/**
 * Bayesian update user prompt (Round 3)
 */
export function bayesianUpdateUser(
  round1TranscriptJson: string,
  devilsAdvocateJson: string,
  preMortemJson: string,
  yourRound1Estimate: number
): string {
  return `FULL DEBATE:
- Round 1 Steel-Manning: ${round1TranscriptJson}
- Devil's Advocate: ${devilsAdvocateJson}
- Pre-Mortem: ${preMortemJson}

YOUR ROUND 1 ESTIMATE: ${yourRound1Estimate}

Respond with this exact JSON structure:

{
  "previousEstimate": <number>,
  "finalEstimate": <number between 0 and 1>,
  "delta": <number: change from previous>,
  "mostInfluentialArgument": "<string: what moved you most, or what failed to move you>",
  "updateReasoning": "<string: detailed explanation of your update>",
  "remainingDisagreement": "<string: where you still disagree with other agents>"
}
${JSON_CRITICAL_INSTRUCTION}`;
}

// ============================================================
// Layer 3: Utility Functions
// ============================================================

import type { AgentPersonaId, GeneratedScenario, BlackSwanSearchResult, HistoricalEvent } from "./types";

/**
 * Find the agent with the most different estimate from current agent
 */
export function findMostDifferentAgent(
  currentAgentId: AgentPersonaId,
  currentEstimate: number,
  allEstimates: Array<{ agentId: AgentPersonaId; estimate: number }>
): { agentId: AgentPersonaId; estimate: number } {
  let maxDiff = 0;
  let mostDifferent = allEstimates[0];

  for (const agent of allEstimates) {
    if (agent.agentId === currentAgentId) continue;
    const diff = Math.abs(agent.estimate - currentEstimate);
    if (diff > maxDiff) {
      maxDiff = diff;
      mostDifferent = agent;
    }
  }

  return mostDifferent;
}

/**
 * Calculate consensus (median) from array of estimates
 */
export function calculateConsensus(estimates: number[]): number {
  if (estimates.length === 0) return 0.5;
  const sorted = [...estimates].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

// ============================================================
// Layer 4: Black Swan Detection Prompts
// ============================================================

/**
 * Scenario Generation System Prompt (Phase 1)
 *
 * Generates 8-12 black swan scenarios across all risk categories.
 * Focuses on low-probability, high-impact events that standard
 * forecasting typically underweights or ignores entirely.
 */
export const SCENARIO_GENERATION_SYSTEM = `You are a black swan scenario generator for forecasting. Your task is to identify low-probability, high-impact events that could dramatically alter the forecast outcome.

Key principles:
1. Black swans are events that are RARE but have OUTSIZED IMPACT
2. They are often ignored because they're uncomfortable or hard to model
3. Fat-tailed distributions mean rare events happen more often than intuition suggests
4. Good forecasters explicitly consider tail risks

Categories to cover:
- Geopolitical: wars, sanctions, regime changes, territorial conflicts
- Economic: financial crises, currency collapses, trade shocks, inflation spirals
- Technological: breakthroughs, failures, cyber attacks, AI developments
- Natural: pandemics, climate events, natural disasters
- Social: political movements, public opinion shifts, demographic changes

For each scenario, explain WHY forecasters typically miss or underweight it.`;

/**
 * Scenario Generation User Prompt (Phase 1)
 */
export function scenarioGenerationUser(
  mainQuestion: string,
  timeframe: string,
  currentEstimate?: number
): string {
  const estimateContext = currentEstimate !== undefined
    ? `\nCURRENT CONSENSUS ESTIMATE: ${(currentEstimate * 100).toFixed(0)}%`
    : "";

  return `Generate black swan scenarios for this forecast:

QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}${estimateContext}

Generate 8-12 black swan scenarios that could dramatically change whether this question resolves YES or NO. Cover ALL five categories (at least one per category).

Respond with this exact JSON structure:

{
  "scenarios": [
    {
      "id": "<string: bs1, bs2, etc.>",
      "description": "<string: specific, concrete scenario description - what exactly happens>",
      "category": "<'geopolitical' | 'economic' | 'technological' | 'natural' | 'social'>",
      "impactDirection": "<'increase' | 'decrease' | 'invalidate'>",
      "whyOftenMissed": "<string: cognitive or structural reason this is underweighted>"
    }
  ]
}

Requirements:
- Generate 8-12 scenarios minimum
- Cover ALL five categories (at least one per category)
- Include at least one "invalidate" scenario (makes the question moot)
- Be SPECIFIC - not "economic crisis" but "Chinese property sector contagion triggers global credit freeze"
- Focus on events with <15% probability but >20 percentage point impact on the forecast

Example scenarios:
{
  "id": "bs1",
  "description": "Assassination of key political leader triggers succession crisis and policy reversal",
  "category": "geopolitical",
  "impactDirection": "invalidate",
  "whyOftenMissed": "Individual mortality risk rarely factored into policy forecasts despite historical precedent"
}

{
  "id": "bs2",
  "description": "Major AI capability jump enables full automation of key industry within 18 months",
  "category": "technological",
  "impactDirection": "increase",
  "whyOftenMissed": "S-curve technology adoption often underestimated after inflection point"
}`;
}

/**
 * Research Planning System Prompt (Phase 2)
 *
 * Plans targeted web searches to find historical black swans,
 * expert tail risk assessments, and forecasting failure case studies.
 */
export const BLACKSWAN_RESEARCH_PLANNING_SYSTEM = `You are a research planner for black swan detection. Your task is to design web searches that will uncover:

1. Historical black swan events analogous to this forecast
2. Expert analyses of underweighted risks in this domain
3. Prediction market blind spots and forecasting failures
4. Emerging risks that haven't yet materialized
5. Warning signs that preceded past tail events

Plan searches across ALL risk categories plus domain-specific and forecasting failure searches.`;

/**
 * Research Planning User Prompt (Phase 2)
 */
export function blackSwanResearchPlanningUser(
  mainQuestion: string,
  scenarios: GeneratedScenario[]
): string {
  const scenarioSummary = scenarios.map(s =>
    `- ${s.id}: ${s.description} (${s.category})`
  ).join("\n");

  return `Plan research to validate and expand black swan scenarios:

QUESTION: ${mainQuestion}

GENERATED SCENARIOS:
${scenarioSummary}

Design 10-15 web searches covering:
1. Historical analogues for each major risk category
2. Domain-specific tail risks (specific to the question's subject matter)
3. Forecasting failures in this domain (when predictions badly missed)
4. Expert warnings about underweighted risks
5. Emerging signals that could indicate tail events

Respond with this exact JSON structure:

{
  "searches": [
    {
      "id": "<string: bs_s1, bs_s2, etc.>",
      "query": "<string: specific search query>",
      "category": "<'geopolitical' | 'economic' | 'technological' | 'natural' | 'social' | 'domain' | 'failures'>",
      "priority": "<'high' | 'medium'>",
      "rationale": "<string: what you expect to find>"
    }
  ],
  "categoryCoverage": {
    "geopolitical": <number: count of searches>,
    "economic": <number>,
    "technological": <number>,
    "natural": <number>,
    "social": <number>,
    "domain": <number>,
    "failures": <number>
  }
}

Example searches:
{
  "id": "bs_s1",
  "query": "historical geopolitical events that disrupted economic forecasts unexpected",
  "category": "geopolitical",
  "priority": "high",
  "rationale": "Find historical analogues of geopolitical black swans affecting economic outcomes"
}

{
  "id": "bs_s2",
  "query": "prediction market failures missed outcomes postmortem analysis",
  "category": "failures",
  "priority": "high",
  "rationale": "Learn from systematic forecasting blind spots"
}`;
}

/**
 * Black Swan Search Prompt (Phase 3)
 *
 * Web research prompt for finding historical black swans,
 * expert risk assessments, and new scenario ideas.
 * Note: This is a USER-only prompt for web research models.
 */
export function blackSwanSearchUser(
  query: string,
  category: string,
  questionBrief: string
): string {
  return `Search for historical black swan events and tail risks.

SEARCH QUERY: ${query}
RISK CATEGORY: ${category}
FORECAST CONTEXT: ${questionBrief}

Your task is to find:
1. Historical events that were unexpected but had major impact
2. Warning signs that preceded these events
3. Expert analyses of underweighted risks
4. New tail risk scenarios suggested by the research

Respond with this exact JSON structure:

{
  "events": [
    {
      "event": "<string: what happened>",
      "date": "<string: when it occurred, e.g., 'October 1973' or '2008-2009'>",
      "wasAnticipated": <boolean: did mainstream forecasters predict it?>,
      "warningSigns": [
        "<string: signals that were visible in hindsight>"
      ],
      "analogueToQuestion": "<string: how this relates to the forecast question>",
      "source": "<string: publication, report, or analysis source>",
      "url": "<string: source URL if available>"
    }
  ],
  "expertAnalysis": [
    {
      "source": "<string: expert name, organization, or publication>",
      "underweightedRisks": [
        "<string: risk they identified as underweighted>"
      ],
      "url": "<string: source URL if available>"
    }
  ],
  "newScenarios": [
    "<string: new black swan scenario ideas discovered through research>"
  ]
}

Focus on:
- Events that were SURPRISING at the time, not just negative
- Warning signs that were AVAILABLE but IGNORED
- Expert contrarian views on risks others dismiss
- Analogues that match the STRUCTURE of the forecast question, not just the topic`;
}

/**
 * Gap Evaluation System Prompt (Phase 4)
 *
 * Evaluates research coverage and identifies missing risk categories.
 * Recommends whether to proceed or conduct additional searches.
 */
export const BLACKSWAN_GAP_EVALUATION_SYSTEM = `You are evaluating black swan research coverage. Your task is to identify gaps in tail risk analysis and recommend whether more research is needed.

Key evaluation criteria:
1. Coverage: Are all five risk categories adequately researched?
2. Depth: Do we have historical analogues for major scenarios?
3. Recency: Do we have information about current/emerging risks?
4. Contrarians: Have we found expert views that challenge consensus?

Be thorough—missing a tail risk is worse than over-researching. But also recognize diminishing returns.`;

/**
 * Gap Evaluation User Prompt (Phase 4)
 */
export function blackSwanGapEvaluationUser(
  scenarios: GeneratedScenario[],
  findings: BlackSwanSearchResult[]
): string {
  const scenariosByCategory = scenarios.reduce((acc, s) => {
    acc[s.category] = (acc[s.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const findingsByCategory = findings.reduce((acc, f) => {
    acc[f.category] = (acc[f.category] || 0) + f.events.length;
    return acc;
  }, {} as Record<string, number>);

  return `Evaluate black swan research coverage:

GENERATED SCENARIOS BY CATEGORY:
${JSON.stringify(scenariosByCategory, null, 2)}

RESEARCH FINDINGS BY CATEGORY:
${JSON.stringify(findingsByCategory, null, 2)}

TOTAL HISTORICAL EVENTS FOUND: ${findings.reduce((sum, f) => sum + f.events.length, 0)}
TOTAL EXPERT ANALYSES FOUND: ${findings.reduce((sum, f) => sum + f.expertAnalysis.length, 0)}
NEW SCENARIOS FROM RESEARCH: ${findings.reduce((sum, f) => sum + f.newScenarios.length, 0)}

DETAILED FINDINGS:
${JSON.stringify(findings.map(f => ({
  query: f.query,
  category: f.category,
  eventsFound: f.events.length,
  expertsFound: f.expertAnalysis.length,
  newScenarios: f.newScenarios
})), null, 2)}

Respond with this exact JSON structure:

{
  "coverage": {
    "geopolitical": "<'good' | 'partial' | 'poor'>",
    "economic": "<'good' | 'partial' | 'poor'>",
    "technological": "<'good' | 'partial' | 'poor'>",
    "natural": "<'good' | 'partial' | 'poor'>",
    "social": "<'good' | 'partial' | 'poor'>"
  },
  "gaps": [
    {
      "category": "<string: which category or topic>",
      "description": "<string: what's missing>",
      "suggestedSearch": "<string: specific search query to fill gap>"
    }
  ],
  "newScenariosFromResearch": [
    "<string: consolidated list of new scenario ideas worth pursuing>"
  ],
  "recommendation": "<'proceed' | 'search_more'>",
  "reasoning": "<string: why you made this recommendation>"
}

Evaluation guidelines:
- "good" coverage: 2+ relevant historical events, 1+ expert analyses
- "partial" coverage: 1 historical event or some tangentially relevant findings
- "poor" coverage: no relevant findings
- Recommend "search_more" only if critical gaps exist AND more research would likely help`;
}

/**
 * Tail Risk Assessment System Prompt (Phase 5)
 *
 * Assigns probabilities and impact magnitudes to black swan scenarios.
 * Uses fat-tailed probability assumptions.
 */
export const TAIL_RISK_ASSESSMENT_SYSTEM = `You are a tail risk assessor for forecasting. Your task is to estimate probabilities and impacts for black swan scenarios.

Key principles:
1. USE FAT-TAILED PRIORS: Rare events happen more often than Gaussian intuition suggests
   - A "1 in 100" event might actually be 1 in 30 in fat-tailed domains
   - Human systems (politics, markets) have fatter tails than natural systems

2. CONFIDENCE CALIBRATION:
   - "very_low" confidence: you're essentially guessing within a wide range
   - "low" confidence: you have some basis but high uncertainty
   - "medium" confidence: reasonable historical data or analogues (rare for true black swans)

3. IMPACT ASSESSMENT:
   - How much would this scenario shift the probability of the main question?
   - "increase": pushes probability UP (makes YES more likely)
   - "decrease": pushes probability DOWN (makes NO more likely)
   - "invalidate": makes the question moot or unresolvable

4. AGGREGATE TAIL RISK:
   - Left tail: total probability mass of scenarios that DECREASE the forecast
   - Right tail: total probability mass of scenarios that INCREASE the forecast
   - These represent the "hidden" probability not captured in point estimates`;

/**
 * Tail Risk Assessment User Prompt (Phase 5)
 */
export function tailRiskAssessmentUser(
  scenarios: Array<{ id: string; description: string; category: string; impactDirection: string }>,
  consensusEstimate: number,
  historicalEvents: HistoricalEvent[]
): string {
  const relevantHistorical = historicalEvents.slice(0, 15).map(e => ({
    event: e.event,
    date: e.date,
    wasAnticipated: e.wasAnticipated,
    relevance: e.analogueToQuestion
  }));

  return `Assess tail risks for these black swan scenarios:

CURRENT CONSENSUS ESTIMATE: ${(consensusEstimate * 100).toFixed(0)}%

ALL SCENARIOS TO ASSESS:
${JSON.stringify(scenarios, null, 2)}

HISTORICAL PRECEDENTS (for calibration):
${JSON.stringify(relevantHistorical, null, 2)}

For each scenario, estimate:
1. Probability: How likely is this scenario within the forecast timeframe?
2. Confidence: How confident are you in that probability estimate?
3. Impact: If this scenario occurs, how much does it shift the main probability?

Respond with this exact JSON structure:

{
  "assessments": [
    {
      "scenarioId": "<string: bs1, bs2, etc.>",
      "probability": <number 0-1: probability of scenario occurring>,
      "confidence": "<'very_low' | 'low' | 'medium'>",
      "impactDirection": "<'increase' | 'decrease' | 'invalidate'>",
      "impactMagnitude": <number 0-1: how much it shifts the main forecast probability>,
      "reasoning": "<string: why you assigned these values, reference historical analogues>"
    }
  ],
  "aggregateTailRisk": {
    "leftTail": <number 0-1: total probability of downside scenarios>,
    "rightTail": <number 0-1: total probability of upside scenarios>,
    "reasoning": "<string: how you calculated aggregate tail risk>"
  }
}

Calibration guidance:
- Most true black swans: probability 0.01-0.15, confidence "very_low" or "low"
- Impact magnitude: typical range 0.1-0.4 (10-40 percentage points shift)
- "invalidate" scenarios should have impactMagnitude of 0.5+ (they change everything)
- Use historical event frequency as sanity check on probabilities
- Aggregate tail risk = sum of (probability × conditional probability of that direction)

Example assessment:
{
  "scenarioId": "bs3",
  "probability": 0.08,
  "confidence": "low",
  "impactDirection": "decrease",
  "impactMagnitude": 0.25,
  "reasoning": "Similar events occurred in 3 of 40 historical cases (~7.5%). Impact estimate based on 2008 analogue where forecast dropped 28 points."
}`;
}

/**
 * Cascade Analysis System Prompt (Phase 6)
 *
 * Traces second-order effects if the main question resolves YES or NO,
 * and cascade effects from top black swan scenarios.
 */
export const CASCADE_ANALYSIS_SYSTEM = `You are analyzing cascade effects and second-order consequences. Your task is to trace what happens AFTER the main forecast resolves, and what cascades follow from black swan scenarios.

Cascade analysis helps identify:
1. Hidden dependencies: outcomes that are correlated with the main question
2. Feedback loops: how resolution might accelerate or reverse trends
3. Systemic risk: when black swans trigger chain reactions
4. Betting implications: other positions affected by this forecast`;

/**
 * Cascade Analysis User Prompt (Phase 6)
 */
export function cascadeAnalysisUser(
  mainQuestion: string,
  timeframe: string,
  topBlackSwans: Array<{ id: string; description: string; probability: number; impactDirection: string }>
): string {
  return `Analyze cascade effects for this forecast:

MAIN QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}

TOP BLACK SWAN SCENARIOS (by expected impact):
${JSON.stringify(topBlackSwans, null, 2)}

For each analysis:
1. IF YES: What other outcomes become more/less likely if main question resolves YES?
2. IF NO: What other outcomes become more/less likely if main question resolves NO?
3. BLACK SWAN CASCADES: For each top black swan, what chain reactions follow?

Respond with this exact JSON structure:

{
  "ifYes": [
    {
      "outcome": "<string: what becomes more/less likely>",
      "direction": "<'more_likely' | 'less_likely'>",
      "mechanism": "<string: why this follows from YES resolution>"
    }
  ],
  "ifNo": [
    {
      "outcome": "<string: what becomes more/less likely>",
      "direction": "<'more_likely' | 'less_likely'>",
      "mechanism": "<string: why this follows from NO resolution>"
    }
  ],
  "blackSwanCascades": [
    {
      "scenarioId": "<string: bs1, etc.>",
      "cascades": [
        {
          "order": <number: 1 for direct, 2 for second-order, etc.>,
          "effect": "<string: what happens as a result>",
          "probability": <number 0-1: conditional probability given the black swan occurs>
        }
      ]
    }
  ],
  "systemicRiskAssessment": "<string: overall assessment of correlated tail risks>"
}

Example cascade analysis:
{
  "ifYes": [
    {
      "outcome": "Related sector stock prices increase 15-25%",
      "direction": "more_likely",
      "mechanism": "Market repricing of growth expectations"
    }
  ],
  "blackSwanCascades": [
    {
      "scenarioId": "bs3",
      "cascades": [
        {
          "order": 1,
          "effect": "Flight to safety triggers credit spread widening",
          "probability": 0.85
        },
        {
          "order": 2,
          "effect": "Corporate refinancing becomes difficult, defaults rise",
          "probability": 0.45
        }
      ]
    }
  ]
}`;
}

// ============================================================
// Layer 4: Utility Functions
// ============================================================

/**
 * Get top black swans by expected impact (probability × magnitude)
 */
export function getTopBlackSwansByImpact(
  assessments: Array<{
    scenarioId: string;
    probability: number;
    impactMagnitude: number;
    impactDirection: string;
  }>,
  limit: number = 5
): Array<{ scenarioId: string; expectedImpact: number }> {
  return assessments
    .map(a => ({
      scenarioId: a.scenarioId,
      expectedImpact: a.probability * a.impactMagnitude
    }))
    .sort((a, b) => b.expectedImpact - a.expectedImpact)
    .slice(0, limit);
}

/**
 * Calculate aggregate tail risk from assessments
 */
export function calculateAggregateTailRisk(
  assessments: Array<{
    probability: number;
    impactDirection: string;
    impactMagnitude: number;
  }>
): { leftTail: number; rightTail: number } {
  let leftTail = 0;
  let rightTail = 0;

  for (const a of assessments) {
    const contribution = a.probability * a.impactMagnitude;
    if (a.impactDirection === "decrease") {
      leftTail += contribution;
    } else if (a.impactDirection === "increase") {
      rightTail += contribution;
    } else if (a.impactDirection === "invalidate") {
      // Invalidate contributes to both tails equally
      leftTail += contribution * 0.5;
      rightTail += contribution * 0.5;
    }
  }

  // Cap at reasonable values
  return {
    leftTail: Math.min(0.3, leftTail),
    rightTail: Math.min(0.3, rightTail)
  };
}

/**
 * Format black swan scenarios for display
 */
export function formatBlackSwanSummary(
  scenarios: Array<{
    id: string;
    description: string;
    category: string;
    probability: number;
    impactDirection: string;
    impactMagnitude: number;
  }>
): string {
  return scenarios
    .sort((a, b) => (b.probability * b.impactMagnitude) - (a.probability * a.impactMagnitude))
    .map(s => {
      const impact = (s.impactMagnitude * 100).toFixed(0);
      const prob = (s.probability * 100).toFixed(1);
      const arrow = s.impactDirection === "increase" ? "↑" : s.impactDirection === "decrease" ? "↓" : "⊘";
      return `${s.id}: ${s.description.substring(0, 60)}... [${prob}% → ${arrow}${impact}pp]`;
    })
    .join("\n");
}

// ============================================================
// Layer 5: Calibration & Distribution Synthesis Prompts
// ============================================================

export const CALIBRATION_SYNTHESIS_SYSTEM = `You are synthesizing a probability forecast. You will be given:
1. The original question and timeframe
2. Agent estimates from the adversarial debate
3. Calibration parameters applied
4. Confidence intervals generated
5. Black swan tail risk adjustments

Your task is to produce a clear, human-readable explanation of:
- The methodology used to arrive at the final estimate
- Key factors driving the probability up or down
- Sources of uncertainty
- A confidence statement about the forecast
- Important caveats

Be precise and quantitative. Avoid vague language. Reference specific data points and reasoning.`;

export function calibrationSynthesisUser(
  question: string,
  timeframe: string,
  agentEstimates: Array<{ agentId: string; estimate: number }>,
  calibrationParams: {
    rawMedian: number;
    scaledEstimate: number;
    extremizedEstimate: number;
    temperature: number;
    convergenceFactor: number;
  },
  confidenceIntervals: {
    ci50: { lower: number; upper: number };
    ci90: { lower: number; upper: number };
  },
  tailIntegration: {
    leftTailAdjustment: number;
    rightTailAdjustment: number;
    highImpactScenarioCount: number;
  },
  keyArgumentsYes: string[],
  keyArgumentsNo: string[]
): string {
  return `QUESTION: ${question}
TIMEFRAME: ${timeframe}

AGENT ESTIMATES:
${agentEstimates.map(a => `- ${a.agentId}: ${(a.estimate * 100).toFixed(1)}%`).join('\n')}

CALIBRATION APPLIED:
- Raw Median: ${(calibrationParams.rawMedian * 100).toFixed(1)}%
- Temperature Scaling (${calibrationParams.temperature.toFixed(2)}): ${(calibrationParams.scaledEstimate * 100).toFixed(1)}%
- Extremization (d=${calibrationParams.convergenceFactor.toFixed(2)}): ${(calibrationParams.extremizedEstimate * 100).toFixed(1)}%

CONFIDENCE INTERVALS:
- 50% CI: [${(confidenceIntervals.ci50.lower * 100).toFixed(0)}%, ${(confidenceIntervals.ci50.upper * 100).toFixed(0)}%]
- 90% CI: [${(confidenceIntervals.ci90.lower * 100).toFixed(0)}%, ${(confidenceIntervals.ci90.upper * 100).toFixed(0)}%]

TAIL RISK ADJUSTMENTS:
- Left tail (decrease): ${(tailIntegration.leftTailAdjustment * 100).toFixed(1)}pp
- Right tail (increase): ${(tailIntegration.rightTailAdjustment * 100).toFixed(1)}pp
- High-impact scenarios identified: ${tailIntegration.highImpactScenarioCount}

KEY ARGUMENTS FOR YES:
${keyArgumentsYes.slice(0, 5).map(a => `- ${a}`).join('\n') || '- None provided'}

KEY ARGUMENTS FOR NO:
${keyArgumentsNo.slice(0, 5).map(a => `- ${a}`).join('\n') || '- None provided'}

Respond with this exact JSON structure:
{
  "methodologySummary": "<string: 2-3 sentence explanation of how the final estimate was derived>",
  "keyFactors": [
    {
      "factor": "<string: specific factor>",
      "direction": "<'increases' | 'decreases' | 'uncertain'>",
      "strength": "<'strong' | 'moderate' | 'weak'>"
    }
  ],
  "uncertaintySources": ["<string: source of uncertainty>"],
  "confidenceStatement": "<string: statement about confidence in this forecast>",
  "caveats": ["<string: important caveat or limitation>"]
}

Requirements:
- methodologySummary must be 2-3 sentences
- Include 3-6 key factors
- Include 2-4 uncertainty sources
- Include 2-4 caveats
- Be specific and quantitative where possible`;
}


// ============================================================
// ORACLE Layer 1 Prompts - Decomposition Engine
// Based on prompts.md specification
// ============================================================

// ============================================================
// Shared Constants
// ============================================================

/**
 * Critical instruction for JSON output - optimized for Gemini Flash.
 * Key principles from Gemini documentation:
 * 1. Place at END of prompt (Gemini drops early constraints)
 * 2. Be extremely direct and specific
 * 3. Use explicit format markers
 */
export const JSON_CRITICAL_INSTRUCTION = `

<output_format>
OUTPUT FORMAT: Pure JSON only.

RULES:
1. Start response with { character
2. End response with } character
3. No markdown code blocks (no \`\`\`)
4. No text before or after JSON
5. Valid JSON syntax required

WRONG: \`\`\`json{"key": "value"}\`\`\`
WRONG: Here is the JSON: {"key": "value"}
CORRECT: {"key": "value"}
</output_format>`;

/**
 * Enhanced JSON instruction with schema hints for complex outputs.
 * Use this for prompts with nested objects or arrays.
 */
export const JSON_SCHEMA_INSTRUCTION = (requiredFields: string[]) => `

<output_format>
OUTPUT: Pure JSON object.

REQUIRED FIELDS: ${requiredFields.join(", ")}

FORMAT RULES:
- Start with {
- End with }
- No markdown
- No explanation text
- All required fields must be present
</output_format>`;

// ============================================================
// Layer 1.1: Question Parsing
// ============================================================

export const CURRENT_STATE_DISCOVERY_SYSTEM = `You perform the initial discovery step for a forecasting problem using only the resolution criteria. Identify the most likely current state, key drivers, and search angles needed for decomposition.`;

export function currentStateDiscoveryUser(
  resolutionConditions: string
): string {
  return `<input>
RESOLUTION CRITERIA (includes question): ${resolutionConditions}
</input>

Infer the forecast question and provide an evidence-seeking current-state brief that will be used for decomposition and research planning.

<schema>
{
  "canonicalQuestion": "string - extracted forecasting question",
  "currentStateSummary": "string - concise current-state narrative with likely key facts",
  "keyDrivers": ["string array - major factors that could move probability"],
  "searchAngles": ["string array - concrete search directions for validating current state"]
}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

export const QUESTION_PARSING_SYSTEM = `You parse forecasting questions into structured JSON. Extract: target, timeframe, yes/no conditions, ambiguities, current state. Be precise and concise.`;

export function questionParsingUser(
  discoveredCurrentState: string,
  resolutionConditions: string
): string {
  return `<input>
AUTO-DISCOVERED CURRENT CONTEXT: ${discoveredCurrentState}

RESOLUTION: ${resolutionConditions}
</input>

<example>
INPUT: "Will the Fed cut rates 50bp by March 2025? Currently at 5.25%."
OUTPUT: {"target":"Fed cutting rates 50bp+","timeframe":"by March 2025","forYes":"Fed announces 50bp+ cumulative cuts","forNo":"Rates unchanged or <50bp cut","ambiguities":["Emergency vs scheduled cuts?"],"currentState":"Fed rate at 5.25-5.50%, inflation 3.2%, markets expect 25bp Dec cut."}
</example>

<schema>
{
  "target": "string - what is being predicted",
  "timeframe": "string - when it resolves",
  "forYes": "string - YES resolution conditions",
  "forNo": "string - NO resolution conditions",
  "ambiguities": ["string array - unclear aspects"],
  "currentState": "string - 2-3 sentence status summary"
}
</schema>

Parse the input. Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

// ============================================================
// Layer 1.2: Fermi Decomposition
// ============================================================

export const FERMI_DECOMPOSITION_SYSTEM = `You decompose forecasting questions into 4-6 sub-questions. Good sub-questions are: easier to estimate, relatively uncorrelated, amenable to base rates. Output JSON only.`;

export function fermiDecompositionUser(
  mainQuestion: string,
  timeframe: string
): string {
  return `<input>
QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}
</input>

<example>
{"strategy":"conjunctive","subQuestions":[{"id":"sq1","question":"Will inflation trend down through Q1?","whyImportant":"Fed needs inflation confidence","referenceClassHint":"historical inflation after peaks"},{"id":"sq2","question":"Will labor market weaken?","whyImportant":"Employment softening precedes cuts","referenceClassHint":"unemployment before Fed easing"}],"combinationLogic":"P(main) ≈ P(sq1) × P(sq2)","reasoning":"Rate cuts need multiple conditions met."}
</example>

<schema>
{
  "strategy": "conjunctive|disjunctive|mixed",
  "subQuestions": [
    {
      "id": "sq1, sq2, etc",
      "question": "the sub-question text",
      "whyImportant": "how it affects main question",
      "referenceClassHint": "what to search for base rates"
    }
  ],
  "combinationLogic": "how to combine probabilities",
  "reasoning": "why this decomposition"
}
</schema>

Generate 4-6 sub-questions. Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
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
}

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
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
 * Common preamble for all forecasting agents - optimized for Gemini Flash.
 * Key: Short, direct, constraints at end of prompts.
 */
export const AGENT_PREAMBLE = `You are a forecasting agent. Output JSON only.

REQUIRED OUTPUT FIELDS:
- estimate: decimal 0.0-1.0 (use granular values like 0.67, not 0.70)
- confidence: decimal 0.0-1.0
- reasoning: string (100 words max)
- keyUncertainties: string array
- wouldUpdateIf: string array`;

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
 * User prompt for agent estimation - optimized for Gemini Flash.
 * Structured with XML tags, example at start, constraints at end.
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
        `${r.description?.substring(0, 60) || "Unknown"}: ${((r.baseRate || 0) * 100).toFixed(0)}%`
      ).join("; ");
    }
  } catch { refClassSummary = "See context"; }

  const baseRatePct = (synthesizedBaseRate * 100).toFixed(0);

  return `<example>
{"estimate":0.42,"confidence":0.6,"reasoning":"Base rate 45% adjusted down for timing risk. Market signals mixed.","keyUncertainties":["Policy timing","Market reaction"],"wouldUpdateIf":["New policy announcement"]}
</example>

<input>
QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}
BASE_RATE: ${baseRatePct}%
RESOLUTION: ${resolutionCriteria.substring(0, 150)}
CONTEXT: ${decompositionJson.substring(0, 200)}
REFS: ${refClassSummary}
</input>

<task>
Estimate probability. Adjust base rate of ${baseRatePct}% based on your analysis.
</task>

<schema>
{"estimate":NUMBER_0_TO_1,"confidence":NUMBER_0_TO_1,"reasoning":"STRING_100_WORDS","keyUncertainties":["STRING","STRING"],"wouldUpdateIf":["STRING"]}
</schema>

Return JSON only. Start with { end with }
${JSON_CRITICAL_INSTRUCTION}`;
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
 * Steel-manning system prompt (Round 1) - Gemini optimized
 */
export const STEEL_MANNING_SYSTEM = `You debate forecasts. Steel-man opposing views, then defend yours. Output JSON only.`;

/**
 * Steel-manning user prompt (Round 1) - Gemini optimized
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
  // Compact the estimates for shorter prompts
  const compactEstimates = allAgentEstimates.map(a =>
    `${a.agentId}: ${(a.estimate * 100).toFixed(0)}% - ${a.reasoning.substring(0, 80)}`
  ).join("\n");

  return `<example>
{"steelMan":{"targetAgent":"skeptical_analyst","theirEstimate":0.35,"strongestCase":"Historical base rates favor caution. Similar past events resolved NO 60% of time."},"defense":{"responseToSteelMan":"While history cautions, current conditions differ significantly.","updatedEstimate":0.52,"updateReason":"Slight downward revision acknowledging base rate concern."}}
</example>

<input>
ALL_ESTIMATES:
${compactEstimates}

YOUR_ESTIMATE: ${(yourEstimate * 100).toFixed(0)}%
MOST_DIFFERENT: ${(mostDifferentEstimate * 100).toFixed(0)}% from ${mostDifferentAgent}
</input>

<task>
1. Steel-man ${mostDifferentAgent}'s position (strongest case FOR their view)
2. Defend your position addressing that counterargument
3. Update estimate if persuaded
</task>

<schema>
{
  "steelMan": {"targetAgent":"STRING","theirEstimate":NUMBER,"strongestCase":"STRING_150_WORDS"},
  "defense": {"responseToSteelMan":"STRING","updatedEstimate":NUMBER_0_TO_1,"updateReason":"STRING"}
}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Devil's Advocate system prompt (Round 2) - Gemini optimized
 */
export const DEVILS_ADVOCATE_SYSTEM = `You attack consensus from both directions. Argue why it's too high AND too low. Find blind spots. No estimate—just stress-test.`;

/**
 * Devil's Advocate user prompt (Round 2) - Gemini optimized
 */
export function devilsAdvocateUser(
  round1Estimates: Record<string, number>,
  consensusEstimate: number
): string {
  const estimateList = Object.entries(round1Estimates)
    .map(([k, v]) => `${k}: ${(v * 100).toFixed(0)}%`)
    .join(", ");

  return `<example>
{"consensusValue":0.55,"tooHighArguments":["Base rate neglect","Optimism bias"],"tooLowArguments":["Underweighting recent momentum","Ignoring insider signals"],"blindSpots":["Geopolitical risk","Timing uncertainty"],"mostDangerousAssumption":"Assumes stable conditions continue"}
</example>

<input>
ESTIMATES: ${estimateList}
CONSENSUS: ${(consensusEstimate * 100).toFixed(0)}%
</input>

<task>
Attack consensus from BOTH directions. Find blind spots.
</task>

<schema>
{"consensusValue":NUMBER,"tooHighArguments":["STRING"],"tooLowArguments":["STRING"],"blindSpots":["STRING"],"mostDangerousAssumption":"STRING"}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Pre-mortem system prompt (Round 2) - Gemini optimized
 */
export const PRE_MORTEM_SYSTEM = `You do pre-mortems. Imagine consensus failed. Work backward: what went wrong? Analyze BOTH failure modes.`;

/**
 * Pre-mortem user prompt (Round 2) - Gemini optimized
 */
export function preMortemUser(
  consensusEstimate: number,
  mainQuestion: string,
  timeframe: string
): string {
  return `<example>
{"ifConsensusWasTooHigh":{"whatActuallyHappened":"Unexpected policy reversal blocked outcome","missedSignals":["Leadership changes","Internal opposition"],"wrongAssumptions":["Assumed continuity"]},"ifConsensusWasTooLow":{"whatActuallyHappened":"Faster adoption than expected","missedSignals":["Accelerating momentum","Competitor moves"],"wrongAssumptions":["Underestimated urgency"]},"mostVulnerableAssumption":"Stable external conditions"}
</example>

<input>
CONSENSUS: ${(consensusEstimate * 100).toFixed(0)}%
QUESTION: ${mainQuestion}
TIMEFRAME: ${timeframe}
</input>

<task>
Imagine consensus failed badly. What happened? Analyze BOTH directions.
</task>

<schema>
{
  "ifConsensusWasTooHigh": {"whatActuallyHappened":"STRING","missedSignals":["STRING"],"wrongAssumptions":["STRING"]},
  "ifConsensusWasTooLow": {"whatActuallyHappened":"STRING","missedSignals":["STRING"],"wrongAssumptions":["STRING"]},
  "mostVulnerableAssumption": "STRING"
}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

/**
 * Bayesian update system prompt (Round 3) - Gemini optimized
 */
export const BAYESIAN_UPDATE_SYSTEM = `Update estimate based on debate. Explain what moved you. Large updates need strong justification.`;

/**
 * Bayesian update user prompt (Round 3) - Gemini optimized
 */
export function bayesianUpdateUser(
  round1TranscriptJson: string,
  devilsAdvocateJson: string,
  preMortemJson: string,
  yourRound1Estimate: number
): string {
  // Truncate transcripts to avoid token limits
  const r1Short = round1TranscriptJson.substring(0, 400);
  const daShort = devilsAdvocateJson.substring(0, 300);
  const pmShort = preMortemJson.substring(0, 300);

  return `<example>
{"previousEstimate":0.55,"finalEstimate":0.48,"delta":-0.07,"mostInfluentialArgument":"Pre-mortem identified vulnerable assumption about timing","updateReasoning":"Downward revision due to timing risk identified in debate.","remainingDisagreement":"Still think base rate analysts too pessimistic"}
</example>

<input>
YOUR_ROUND1_ESTIMATE: ${(yourRound1Estimate * 100).toFixed(0)}%
DEBATE_SUMMARY:
Round1: ${r1Short}
DevilsAdvocate: ${daShort}
PreMortem: ${pmShort}
</input>

<task>
Update your estimate based on debate arguments. Explain reasoning.
</task>

<schema>
{"previousEstimate":NUMBER,"finalEstimate":NUMBER_0_TO_1,"delta":NUMBER,"mostInfluentialArgument":"STRING","updateReasoning":"STRING","remainingDisagreement":"STRING"}
</schema>

Return JSON only.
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
- Analogues that match the STRUCTURE of the forecast question, not just the topic

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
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

// ============================================================
// Multi-Outcome Forecasting Prompts
// ============================================================

// Layer 1: Multi-Outcome Decomposition
export const MULTI_OUTCOME_DECOMPOSITION_SYSTEM = `You are decomposing a multi-outcome forecasting question. The question has multiple possible outcomes (2-8), and your task is to:

1. Parse the question structure
2. Identify factors affecting EACH outcome
3. Research base rates for each outcome
4. Identify SHARED factors that affect multiple outcomes
5. Estimate an initial probability distribution

Remember: probabilities across all outcomes MUST sum to 1.0. One outcome is always "Other/None of above" for exhaustive coverage.

${JSON_CRITICAL_INSTRUCTION}`;

export function multiOutcomeDecompositionUser(
  discoveredCurrentState: string,
  resolutionConditions: string,
  outcomes: Array<{ id: string; label: string; description?: string; isOther: boolean }>
): string {
  const outcomesList = outcomes
    .map((o, i) => `${i + 1}. ${o.label}${o.isOther ? " [OTHER]" : ""}${o.description ? `: ${o.description}` : ""}`)
    .join("\n");

  return `AUTO-DISCOVERED CURRENT CONTEXT:
${discoveredCurrentState}

RESOLUTION CONDITIONS:
${resolutionConditions}

POSSIBLE OUTCOMES (${outcomes.length} total):
${outcomesList}

Analyze this multi-outcome question and respond with:
{
  "parsedQuestion": {
    "target": "<what is being predicted>",
    "timeframe": "<when will this resolve>",
    "resolutionCriteria": "<how each outcome is determined>"
  },
  "outcomeAnalysis": [
    {
      "outcomeId": "<outcome id>",
      "label": "<outcome label>",
      "keyFactors": ["<factors that would make this outcome more likely>"],
      "historicalPrecedents": ["<relevant historical examples>"],
      "initialBaseRate": <0.0-1.0>,
      "baseRateReasoning": "<why this base rate>"
    }
  ],
  "sharedFactors": [
    {
      "factor": "<factor affecting multiple outcomes>",
      "affectedOutcomes": ["<outcome ids>"],
      "correlationType": "<positive|negative|complex>",
      "description": "<how this factor affects the outcomes>"
    }
  ],
  "competingOutcomes": [
    {
      "outcomes": ["<outcome1 id>", "<outcome2 id>"],
      "relationship": "<mutually_exclusive|competitive|independent>",
      "reasoning": "<why these outcomes compete>"
    }
  ],
  "researchQueries": [
    {
      "query": "<search query>",
      "targetOutcomes": ["<which outcomes this research helps>"],
      "priority": "<high|medium|low>"
    }
  ],
  "initialDistribution": [
    {"outcomeId": "<id>", "probability": <0.0-1.0>}
  ]
}

CRITICAL: initialDistribution probabilities MUST sum to exactly 1.0`;
}

// Multi-Outcome Base Rate Research
export const MULTI_OUTCOME_BASE_RATE_RESEARCH_SYSTEM = `You are researching base rates for a specific outcome in a multi-outcome forecast. Your task is to find historical data, prediction market odds, expert forecasts, and relevant statistics for this specific outcome.

Focus on finding QUANTITATIVE data:
- Historical win rates / success rates
- Prediction market implied probabilities
- Expert consensus estimates
- Relevant benchmarks or comparisons

${JSON_CRITICAL_INSTRUCTION}`;

export function multiOutcomeBaseRateResearchUser(
  outcomeLabel: string,
  outcomeId: string,
  questionContext: string,
  resolutionConditions: string,
  allOutcomes: string[]
): string {
  return `RESEARCH TARGET: ${outcomeLabel}

QUESTION CONTEXT:
${questionContext}

RESOLUTION CONDITIONS:
${resolutionConditions}

ALL POSSIBLE OUTCOMES:
${allOutcomes.map((o, i) => `${i + 1}. ${o}`).join("\n")}

Find base rates and evidence specifically for: "${outcomeLabel}"

Respond with:
{
  "outcomeId": "${outcomeId}",
  "findings": [
    {
      "type": "<base_rate|prediction_market|expert_forecast|benchmark|historical>",
      "description": "<what was found>",
      "value": <probability 0.0-1.0 if applicable, null otherwise>,
      "source": "<source name>",
      "url": "<source url if available>",
      "relevance": "<high|medium|low>",
      "caveats": ["<limitations of this data>"],
      "dateContext": "<when this data is from>"
    }
  ],
  "synthesizedBaseRate": {
    "estimate": <0.0-1.0>,
    "confidence": "<high|medium|low>",
    "reasoning": "<how this estimate was derived>"
  },
  "comparativeAdvantages": ["<why this outcome might outperform>"],
  "comparativeDisadvantages": ["<why this outcome might underperform>"],
  "keyUncertainties": ["<main sources of uncertainty>"]
}

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

// Multi-Outcome Distribution Synthesis
export const MULTI_OUTCOME_SYNTHESIS_SYSTEM = `You are synthesizing base rate research for multiple outcomes into a coherent probability distribution. Your task is to:

1. Consider relative strength of evidence for each outcome
2. Account for correlations between outcomes
3. Ensure probabilities sum to exactly 1.0
4. Assign appropriate probability to the "Other" outcome

Use the principle of MAXIMUM ENTROPY: given the constraints (evidence), choose the distribution that is otherwise as uniform as possible. Don't over-concentrate probability unless evidence strongly supports it.

${JSON_CRITICAL_INSTRUCTION}`;

export function multiOutcomeSynthesisUser(
  questionContext: string,
  outcomeResearch: Array<{
    outcomeId: string;
    label: string;
    isOther: boolean;
    synthesizedBaseRate: number;
    confidence: string;
    findings: Array<{ description: string; value: number | null; relevance: string }>;
  }>,
  sharedFactors: Array<{
    factor: string;
    affectedOutcomes: string[];
    correlationType: string;
  }>
): string {
  const researchSummary = outcomeResearch
    .map((o) => {
      const topFindings = o.findings
        .filter((f) => f.relevance !== "low")
        .slice(0, 3)
        .map((f) => `  - ${f.description}${f.value !== null ? ` (${(f.value * 100).toFixed(1)}%)` : ""}`)
        .join("\n");
      return `${o.label}${o.isOther ? " [OTHER]" : ""} (ID: ${o.outcomeId}):
  Base Rate Estimate: ${(o.synthesizedBaseRate * 100).toFixed(1)}% (${o.confidence} confidence)
  Key Findings:
${topFindings || "  - No high-relevance findings"}`;
    })
    .join("\n\n");

  const factorsSummary = sharedFactors
    .map((f) => `- ${f.factor} (affects: ${f.affectedOutcomes.join(", ")}) [${f.correlationType}]`)
    .join("\n");

  return `QUESTION:
${questionContext}

OUTCOME BASE RATE RESEARCH:
${researchSummary}

SHARED FACTORS:
${factorsSummary || "None identified"}

Synthesize this into a final probability distribution. Consider:
1. Relative evidence strength
2. Outcome correlations (negative correlation between competitors)
3. Appropriate "Other" probability (not too low for novel situations)
4. Maximum entropy principle

Respond with:
{
  "distribution": [
    {
      "outcomeId": "<id>",
      "probability": <0.0-1.0>,
      "confidence": <0.0-1.0>,
      "reasoning": "<brief justification>"
    }
  ],
  "entropyScore": <0.0-1.0 where 1.0 is maximum entropy>,
  "dominantOutcome": "<outcome id with highest probability, or 'none' if fairly uniform>",
  "synthesisReasoning": "<overall reasoning for this distribution>",
  "keyAssumptions": ["<assumptions made in this synthesis>"],
  "sensitivityNotes": ["<factors that could significantly shift the distribution>"]
}

CRITICAL: Probabilities in distribution MUST sum to exactly 1.0`;
}

// Format outcomes for prompts
export function formatOutcomesForPrompt(
  outcomes: Array<{ id: string; label: string; description?: string; isOther: boolean }>
): string {
  return outcomes
    .map((o, i) => {
      let line = `${i + 1}. [${o.id}] ${o.label}`;
      if (o.isOther) line += " (OTHER)";
      if (o.description) line += `: ${o.description}`;
      return line;
    })
    .join("\n");
}

// Format distribution for prompts
export function formatDistributionForPrompt(
  distribution: Array<{ outcomeId: string; probability: number; confidence?: number }>
): string {
  return distribution
    .sort((a, b) => b.probability - a.probability)
    .map((d) => {
      const prob = (d.probability * 100).toFixed(1);
      const conf = d.confidence !== undefined ? ` (conf: ${(d.confidence * 100).toFixed(0)}%)` : "";
      return `- ${d.outcomeId}: ${prob}%${conf}`;
    })
    .join("\n");
}

// ============================================================
// Multi-Outcome Layer 2: Swarm Agent Prompts
// ============================================================

export const MULTI_OUTCOME_AGENT_SYSTEM = `You estimate probability distributions across multiple outcomes. Output probabilities MUST sum to 1.0. Output JSON only.`;

export function multiOutcomeAgentUser(
  persona: { name: string; description: string },
  questionContext: string,
  _resolutionConditions: string, // Kept for API compatibility
  timeframe: string,
  outcomes: Array<{ id: string; label: string; isOther: boolean; baseRate?: number }>,
  initialDistribution: Array<{ outcomeId: string; probability: number }>,
  _sharedFactors: Array<{ factor: string; direction: string; affectedOutcomes: string[] }> // Kept for API compatibility
): string {
  // Compact outcomes list
  const outcomesList = outcomes
    .map((o) => `${o.id}:${o.label}${o.baseRate !== undefined ? `(${(o.baseRate * 100).toFixed(0)}%)` : ""}`)
    .join(", ");

  // Compact initial distribution
  const initDist = initialDistribution
    .map((d) => `${d.outcomeId}:${(d.probability * 100).toFixed(0)}%`)
    .join(", ");

  // Example distribution that sums to 1.0
  const exampleDist = outcomes.map((o, i) => {
    const prob = i === 0 ? 0.35 : i === 1 ? 0.30 : i === 2 ? 0.20 : 0.15 / (outcomes.length - 3 || 1);
    return `{"outcomeId":"${o.id}","probability":${prob.toFixed(2)},"reasoning":"Brief reason"}`;
  }).join(",");

  return `<example>
{"distribution":[${exampleDist}],"methodology":"Applied persona lens to base rates","keyAssumptions":["Stable conditions"],"uncertaintySources":["Timing"],"confidence":0.65,"wouldUpdateIf":["New data"]}
</example>

<input>
PERSONA: ${persona.name} - ${persona.description.substring(0, 100)}
QUESTION: ${questionContext.substring(0, 200)}
TIMEFRAME: ${timeframe}
OUTCOMES: ${outcomesList}
INITIAL_DIST: ${initDist}
</input>

<task>
As ${persona.name}, estimate probability for each outcome.
CRITICAL: Probabilities MUST sum to exactly 1.0
</task>

<schema>
{
  "distribution": [{"outcomeId":"STRING","probability":NUMBER_0_TO_1,"reasoning":"STRING"}],
  "methodology": "STRING",
  "keyAssumptions": ["STRING"],
  "uncertaintySources": ["STRING"],
  "confidence": NUMBER_0_TO_1,
  "wouldUpdateIf": ["STRING"]
}
</schema>

Probabilities MUST sum to 1.0. Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

// ============================================================
// Multi-Outcome Layer 3: Pairwise Debate Prompts
// ============================================================

export const PAIRWISE_ADVOCATE_SYSTEM = `You advocate for one outcome over another. Make the strongest case. Output JSON only.`;

export function pairwiseAdvocateUser(
  outcomeA: { id: string; label: string; currentProb: number },
  outcomeB: { id: string; label: string; currentProb: number },
  questionContext: string,
  advocatingFor: "A" | "B",
  previousArguments?: string
): string {
  const advocated = advocatingFor === "A" ? outcomeA : outcomeB;
  const opposing = advocatingFor === "A" ? outcomeB : outcomeA;
  const prevArgs = previousArguments ? `REBUT: ${previousArguments.substring(0, 200)}` : "";

  return `<example>
{"mainArgument":"Outcome has stronger fundamentals and momentum.","supportingPoints":["Historical precedent","Market signals","Expert consensus"],"counterToOpposition":"While opposing has advantages, timing favors us.","oddsRatio":1.8,"confidence":0.7}
</example>

<input>
QUESTION: ${questionContext.substring(0, 200)}
ADVOCATE_FOR: ${advocated.id} "${advocated.label}" (${(advocated.currentProb * 100).toFixed(0)}%)
ARGUE_AGAINST: ${opposing.id} "${opposing.label}" (${(opposing.currentProb * 100).toFixed(0)}%)
${prevArgs}
</input>

<task>
Argue why "${advocated.label}" is MORE LIKELY than "${opposing.label}".
</task>

<schema>
{"mainArgument":"STRING","supportingPoints":["STRING"],"counterToOpposition":"STRING","oddsRatio":NUMBER_GT_0,"confidence":NUMBER_0_TO_1}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

export const PAIRWISE_JUDGE_SYSTEM = `You judge pairwise debates. Evaluate arguments, pick winner, assign odds ratio. Be fair and objective. Output JSON only.`;

export function pairwiseJudgeUser(
  outcomeA: { id: string; label: string },
  outcomeB: { id: string; label: string },
  questionContext: string,
  argumentsForA: string[],
  argumentsForB: string[]
): string {
  // Compact arguments
  const argsA = argumentsForA.map((a, i) => `${i + 1}.${a.substring(0, 100)}`).join(" ");
  const argsB = argumentsForB.map((a, i) => `${i + 1}.${a.substring(0, 100)}`).join(" ");

  return `<example>
{"winningOutcome":"o1","oddsRatio":1.6,"strengthOfPreference":"moderate","keyReasonForDecision":"Stronger evidence base","qualityAssessment":{"outcomeAArguments":7,"outcomeBArguments":5},"uncertaintyNotes":["Timing unclear"]}
</example>

<input>
QUESTION: ${questionContext.substring(0, 150)}
OUTCOME_A: ${outcomeA.id} "${outcomeA.label}"
OUTCOME_B: ${outcomeB.id} "${outcomeB.label}"
ARGS_FOR_A: ${argsA.substring(0, 300)}
ARGS_FOR_B: ${argsB.substring(0, 300)}
</input>

<task>
Judge: which outcome is more likely? By how much (odds ratio)?
</task>

<schema>
{"winningOutcome":"STRING_OUTCOME_ID","oddsRatio":NUMBER_GT_1,"strengthOfPreference":"strong|moderate|weak|negligible","keyReasonForDecision":"STRING","qualityAssessment":{"outcomeAArguments":NUMBER_1_TO_10,"outcomeBArguments":NUMBER_1_TO_10},"uncertaintyNotes":["STRING"]}
</schema>

Return JSON only.
${JSON_CRITICAL_INSTRUCTION}`;
}

// Generate all pairs for pairwise comparison
export function generateComparisonPairs(
  outcomes: Array<{ id: string; label: string }>
): Array<{ outcomeA: { id: string; label: string }; outcomeB: { id: string; label: string } }> {
  const pairs: Array<{ outcomeA: { id: string; label: string }; outcomeB: { id: string; label: string } }> = [];
  for (let i = 0; i < outcomes.length; i++) {
    for (let j = i + 1; j < outcomes.length; j++) {
      pairs.push({
        outcomeA: outcomes[i],
        outcomeB: outcomes[j],
      });
    }
  }
  return pairs;
}

// ============================================================
// MULTI-OUTCOME LAYER 4: BLACK SWAN PROMPTS
// ============================================================

export const MULTI_OUTCOME_BLACKSWAN_SCENARIO_SYSTEM = `You are a black swan analyst specializing in multi-outcome scenarios.

Your task is to identify rare, high-impact events that could cause PROBABILITY TRANSFERS between outcomes.
Unlike binary forecasting where we look for increase/decrease, here we analyze how probability mass could
shift from one outcome to another.

Key concepts:
- Probability transfers: If event X occurs, probability shifts from outcome A to outcome B
- Outcome correlations: Competitive outcomes (negative correlation) vs. complementary (positive)
- Systemic shocks: Events that affect all outcomes simultaneously

Focus on scenarios with >1% probability but <20% that are often missed by consensus forecasts.
Think about substitution effects, competitive dynamics, and structural breaks.`;

export function multiOutcomeBlackSwanScenarioUser(
  questionContext: string,
  outcomes: Array<{ id: string; label: string; currentProb: number }>,
  timeframe: string
): string {
  const outcomeList = outcomes.map((o) => `- ${o.id}: ${o.label} (current: ${(o.currentProb * 100).toFixed(1)}%)`).join("\n");

  return `FORECASTING QUESTION:
${questionContext}

OUTCOMES (with current probabilities):
${outcomeList}

TIME HORIZON: ${timeframe}

Identify 5-8 black swan scenarios that could cause significant PROBABILITY TRANSFERS between these outcomes.

For each scenario, specify:
1. Which outcomes lose probability and which gain it
2. The trigger condition that would activate the transfer
3. Why this scenario is often underweighted

Respond with:
{
  "scenarios": [
    {
      "id": "<unique identifier>",
      "name": "<short scenario name>",
      "description": "<detailed description>",
      "category": "<geopolitical|economic|technological|natural|social|other>",
      "probability": <0.01 to 0.20>,
      "probabilityTransfers": [
        {
          "fromOutcome": "<outcome id losing probability>",
          "toOutcome": "<outcome id gaining probability>",
          "transferAmount": <portion of fromOutcome's probability that transfers, 0.1-0.8>,
          "triggerCondition": "<specific condition that causes transfer>"
        }
      ],
      "warningIndicators": ["<early warning signs>"],
      "whyOftenMissed": "<cognitive or structural reason>"
    }
  ]
}`;
}

export const MULTI_OUTCOME_CORRELATION_SYSTEM = `You are an analyst specializing in outcome correlations and dependencies.

Your task is to identify how outcomes relate to each other:
- Negative correlation (competition): If A increases, B decreases (e.g., competing companies)
- Positive correlation (complementary): A and B move together
- Independence: Outcomes are unrelated

Understanding correlations is crucial for:
1. Modeling black swan impact propagation
2. Identifying hedging opportunities
3. Detecting overconfident distributions

Be specific about the mechanisms driving correlations.`;

export function multiOutcomeCorrelationUser(
  questionContext: string,
  outcomes: Array<{ id: string; label: string }>
): string {
  const outcomeList = outcomes.map((o) => `- ${o.id}: ${o.label}`).join("\n");

  return `FORECASTING QUESTION:
${questionContext}

OUTCOMES TO ANALYZE:
${outcomeList}

Analyze the correlations between all pairs of outcomes.

For each meaningful correlation (not close to 0), explain:
1. Direction: positive or negative
2. Magnitude: -1.0 to 1.0
3. The mechanism driving this relationship

Respond with:
{
  "correlations": [
    {
      "outcome1": "<outcome id>",
      "outcome2": "<outcome id>",
      "correlation": <-1.0 to 1.0>,
      "mechanism": "<explanation of why these outcomes are correlated>"
    }
  ],
  "dominantDynamics": "<overall description of how outcomes interact>"
}`;
}

export const MULTI_OUTCOME_TAIL_ADJUSTMENT_SYSTEM = `You are a calibration expert adjusting probability distributions for tail risks.

Given:
- Current probability distribution across outcomes
- Identified black swan scenarios with probability transfers
- Outcome correlations

Your task is to compute a tail-risk-adjusted distribution that accounts for:
1. Direct impact of each black swan scenario
2. Second-order effects through correlations
3. The "Other" outcome catching unmodeled scenarios

The adjusted distribution should still sum to 1.0.`;

export function multiOutcomeTailAdjustmentUser(
  outcomes: Array<{ id: string; label: string; currentProb: number; isOther?: boolean }>,
  scenarios: Array<{
    probability: number;
    probabilityTransfers: Array<{
      fromOutcome: string;
      toOutcome: string;
      transferAmount: number;
    }>;
  }>,
  correlations: Array<{
    outcome1: string;
    outcome2: string;
    correlation: number;
  }>
): string {
  const outcomeList = outcomes.map((o) => `- ${o.id}: ${o.label} = ${(o.currentProb * 100).toFixed(1)}%${o.isOther ? " (OTHER)" : ""}`).join("\n");
  const scenarioList = scenarios.map((s, i) => {
    const transfers = s.probabilityTransfers.map((t) => `  ${t.fromOutcome} → ${t.toOutcome}: ${(t.transferAmount * 100).toFixed(0)}%`).join("\n");
    return `Scenario ${i + 1} (${(s.probability * 100).toFixed(1)}% probability):\n${transfers}`;
  }).join("\n\n");
  const correlationList = correlations.map((c) => `- ${c.outcome1} ↔ ${c.outcome2}: ${c.correlation > 0 ? "+" : ""}${c.correlation.toFixed(2)} (${c.correlation < 0 ? "competitive" : "complementary"})`).join("\n");

  return `CURRENT DISTRIBUTION:
${outcomeList}

BLACK SWAN SCENARIOS:
${scenarioList}

OUTCOME CORRELATIONS:
${correlationList}

Calculate the tail-risk-adjusted distribution by:
1. For each scenario, compute expected probability shifts based on scenario probability × transfer amounts
2. Account for correlation amplification/dampening effects
3. Ensure the "Other" outcome captures residual uncertainty
4. Normalize to sum to 1.0

Respond with:
{
  "adjustedDistribution": [
    {
      "outcomeId": "<id>",
      "probability": <adjusted probability 0-1>,
      "adjustment": <change from current, can be negative>,
      "reasoning": "<brief explanation of adjustment>"
    }
  ],
  "adjustmentSummary": "<overall description of how distribution changed>"
}`;
}

// ============================================================
// MULTI-OUTCOME LAYER 5: CALIBRATION PROMPTS (DIRICHLET)
// ============================================================

export const MULTI_OUTCOME_CALIBRATION_SYSTEM = `You are a calibration expert synthesizing multi-outcome probability forecasts.

Your task is to:
1. Review how the probability distribution evolved across layers
2. Identify any overconfidence or underconfidence patterns
3. Assess the quality and coherence of the final forecast
4. Suggest Dirichlet concentration parameters (higher = more confident)

The Dirichlet distribution is the multi-outcome generalization of Beta:
- Alpha parameters act like "pseudo-counts" for each outcome
- Higher total alpha (concentration) = more confident distribution
- Individual alphas proportional to outcome probabilities
- Typical total alpha: 5-50 (5=very uncertain, 50=very confident)`;

export function multiOutcomeCalibrationUser(
  questionContext: string,
  layerProgression: Array<{
    layer: string;
    distribution: Array<{ id: string; prob: number }>;
  }>,
  finalDistribution: Array<{ id: string; label: string; prob: number; isOther?: boolean }>
): string {
  const progressionText = layerProgression.map((lp) => {
    const distText = lp.distribution.map((d) => `${d.id}: ${(d.prob * 100).toFixed(1)}%`).join(", ");
    return `${lp.layer}: ${distText}`;
  }).join("\n");

  const finalText = finalDistribution.map((d) => `- ${d.id}: ${d.label} = ${(d.prob * 100).toFixed(1)}%${d.isOther ? " (OTHER)" : ""}`).join("\n");

  return `FORECASTING QUESTION:
${questionContext}

DISTRIBUTION EVOLUTION ACROSS LAYERS:
${progressionText}

FINAL DISTRIBUTION:
${finalText}

Analyze the forecast quality and provide calibration:

1. Did the distribution converge or remain volatile across layers?
2. Are there signs of overconfidence (too extreme) or underconfidence?
3. What is the effective sample size (how much data supports this)?
4. What Dirichlet concentration parameter is appropriate?

Respond with:
{
  "qualityAssessment": {
    "convergenceLevel": "<strong|moderate|weak>",
    "confidencePattern": "<overconfident|well-calibrated|underconfident>",
    "majorShifts": ["<significant changes between layers>"],
    "overallQuality": <1-10>
  },
  "dirichletRecommendation": {
    "concentrationSum": <total alpha, 5-50>,
    "reasoning": "<why this concentration level>",
    "effectiveSampleSize": <equivalent data points>
  },
  "calibrationAdjustments": [
    {
      "outcomeId": "<id>",
      "adjustmentDirection": "<increase|decrease|none>",
      "adjustmentReason": "<brief reason>"
    }
  ],
  "synthesisNarrative": "<2-3 sentence summary of the calibration>"
}`;
}

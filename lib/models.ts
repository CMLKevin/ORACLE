import { ModelConfig, ModelType } from "./types";

export const WEB_RESEARCH_MODELS: ModelConfig[] = [
  {
    id: "perplexity/sonar-deep-research",
    name: "Perplexity Sonar Deep Research",
    description: "Deep research with comprehensive web search. Best for thorough reference class retrieval.",
    provider: "Perplexity",
    type: "web_research",
    supportsSystemPrompt: false,
    supportsReasoning: false,
    estimatedLatency: "slow",
    costTier: "high",
  },
  {
    id: "perplexity/sonar-pro-search",
    name: "Perplexity Sonar Pro Search",
    description: "Fast professional-grade search. Good balance of speed and quality.",
    provider: "Perplexity",
    type: "web_research",
    supportsSystemPrompt: false,
    supportsReasoning: false,
    estimatedLatency: "fast",
    costTier: "medium",
  },
  {
    id: "perplexity/sonar-reasoning-pro",
    name: "Perplexity Sonar Reasoning Pro",
    description: "Search with reasoning capabilities. Useful for complex searches.",
    provider: "Perplexity",
    type: "web_research",
    supportsSystemPrompt: false,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "openai/o3-deep-research",
    name: "OpenAI o3 Deep Research",
    description: "OpenAI's deep research model. Most comprehensive but highest latency.",
    provider: "OpenAI",
    type: "web_research",
    supportsSystemPrompt: false,
    supportsReasoning: true,
    estimatedLatency: "slow",
    costTier: "high",
  },
];

export const REASONING_MODELS: ModelConfig[] = [
  {
    id: "anthropic/claude-sonnet-4.6",
    name: "Claude Sonnet 4.6",
    description:
      "Anthropic's latest Sonnet-class model with frontier performance in coding, agents, and professional reasoning workflows.",
    provider: "Anthropic",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "anthropic/claude-opus-4.6",
    name: "Claude Opus 4.6",
    description:
      "Anthropic's strongest model for long-running coding and multi-step professional tasks across large codebases and complex execution chains.",
    provider: "Anthropic",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "slow",
    costTier: "high",
  },
  {
    id: "openai/gpt-5.2",
    name: "OpenAI GPT-5.2",
    description:
      "Latest GPT-5 series frontier model with stronger adaptive reasoning, long-context reliability, and improved coding/tool-calling performance.",
    provider: "OpenAI",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "anthropic/claude-opus-4.5",
    name: "Claude Opus 4.5",
    description: "Anthropic's most capable model. Excellent for nuanced reasoning. Recommended default.",
    provider: "Anthropic",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "deepseek/deepseek-v3.2-speciale",
    name: "DeepSeek V3.2 Speciale",
    description: "Strong reasoning capabilities with competitive pricing.",
    provider: "DeepSeek",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "fast",
    costTier: "low",
  },
  {
    id: "google/gemini-3-pro-preview",
    name: "Google Gemini 3 Pro Preview",
    description:
      "Google's flagship Gemini 3 reasoning model for high-precision multimodal analysis, agentic workflows, and 1M-token context tasks.",
    provider: "Google",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "google/gemini-3.1-pro-preview",
    name: "Google Gemini 3.1 Pro Preview",
    description:
      "Gemini 3.1 Pro improves coding reliability, agentic execution stability, and token efficiency for complex long-horizon workflows.",
    provider: "Google",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "medium",
    costTier: "high",
  },
  {
    id: "google/gemini-3-flash-preview",
    name: "Google Gemini 3 Flash Preview",
    description:
      "High-speed, high-value Gemini 3 reasoning model with strong agentic/coding performance and substantially lower latency than larger variants.",
    provider: "Google",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "fast",
    costTier: "low",
  },
];

export const DEFAULT_WEB_RESEARCH_MODEL = "perplexity/sonar-reasoning-pro";
export const DEFAULT_REASONING_MODEL = "google/gemini-3-flash-preview";

export function getAllModels(): ModelConfig[] {
  return [...WEB_RESEARCH_MODELS, ...REASONING_MODELS];
}

export function getModelById(modelId: string): ModelConfig | undefined {
  return getAllModels().find((m) => m.id === modelId);
}

export function getModelType(modelId: string): ModelType {
  const webResearchModelIds = WEB_RESEARCH_MODELS.map((m) => m.id);
  return webResearchModelIds.includes(modelId) ? "web_research" : "reasoning";
}

export function isValidModelId(modelId: string): boolean {
  return getAllModels().some((m) => m.id === modelId);
}

export function supportsSystemPrompt(modelId: string): boolean {
  return getModelById(modelId)?.supportsSystemPrompt ?? false;
}

export function supportsReasoning(modelId: string): boolean {
  return getModelById(modelId)?.supportsReasoning ?? false;
}

export function getModelTimeout(modelId: string): number {
  const modelType = getModelType(modelId);
  const model = getModelById(modelId);

  if (modelType === "web_research") {
    switch (model?.estimatedLatency) {
      case "fast": return 60000;
      case "medium": return 120000;
      case "slow": return 300000;
      default: return 180000;
    }
  } else {
    switch (model?.estimatedLatency) {
      case "fast": return 30000;
      case "medium": return 60000;
      case "slow": return 120000;
      default: return 60000;
    }
  }
}

export function estimateTotalForecastTime(webResearchModel: string, reasoningModel: string): string {
  const webModel = getModelById(webResearchModel);
  const reasonModel = getModelById(reasoningModel);

  let totalSeconds = 285; // Base time

  if (webModel?.estimatedLatency === "slow") totalSeconds += 105;
  else if (webModel?.estimatedLatency === "medium") totalSeconds += 50;

  if (reasonModel?.estimatedLatency === "slow") totalSeconds += 165;
  else if (reasonModel?.estimatedLatency === "medium") totalSeconds += 75;

  const minutes = Math.ceil(totalSeconds / 60);
  if (minutes < 5) return "3-5 minutes";
  if (minutes < 8) return "5-8 minutes";
  return "8-12 minutes";
}

export function estimateTokenUsage(): { inputTokens: number; outputTokens: number; totalTokens: number } {
  return { inputTokens: 56000, outputTokens: 37000, totalTokens: 93000 };
}

export const AGENT_PERSONAS = [
  { id: "base", name: "Base Analyst", description: "Neutral, balanced analysis" },
  { id: "skeptical", name: "Skeptical Analyst", description: "Focuses on why predictions fail" },
  { id: "constructive", name: "Constructive Analyst", description: "Focuses on theories of change" },
  { id: "historical", name: "Historical Analyst", description: "Heavy emphasis on base rates" },
  { id: "quantitative", name: "Quantitative Analyst", description: "Explicit probability calculations" },
];

export const CALIBRATION_DEFAULTS = {
  temperatureScalingFactor: 0.9,
  extremizationFactor: 1.5,
  minExtremizationFactor: 1.0,
  maxExtremizationFactor: 2.5,
};

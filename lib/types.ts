export type ForecastStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
export type ModelType = "web_research" | "reasoning";
export type ProbabilityConfidence = "very_low" | "low" | "medium" | "high";
export type ImpactDirection = "increase" | "decrease" | "invalidate";

export interface ForecastInput {
  statusQuo: string;
  resolutionConditions: string;
  webResearchModel: string;
  reasoningModel: string;
}

export interface ModelConfig {
  id: string;
  name: string;
  description: string;
  provider: string;
  type: ModelType;
  supportsSystemPrompt: boolean;
  supportsReasoning: boolean;
  estimatedLatency: "fast" | "medium" | "slow";
  costTier: "low" | "medium" | "high";
}

export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelCallResult {
  content: string;
  reasoning?: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
  latencyMs: number;
}

export interface Forecast {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  statusQuo: string;
  resolutionConditions: string;
  webResearchModel: string;
  reasoningModel: string;
  enableBlackSwan: boolean;
  questionType?: "binary" | "multi_outcome";
  outcomes?: unknown[] | null;
  outcomeCount?: number;
  includesOther?: boolean;
  status: ForecastStatus;
  currentLayer: number;
  errorMessage: string | null;
  decomposition: unknown | null;
  swarmEstimates: unknown | null;
  debateTranscript: unknown | null;
  blackSwans: unknown | null;
  calibration: unknown | null;
  finalDistribution: {
    finalDistribution?: {
      pointEstimate: number;
      ci50: [number, number];
      ci90: [number, number];
      // Source layer
      source?: "layer1_base_rate" | "layer2_swarm" | "layer3_debate" | "layer4_blackswan" | "layer5_calibration";
      swarmMean?: number;
      swarmMedian?: number;
      swarmStdDev?: number;
      swarmRange?: [number, number];
      convergenceScore?: number;
      baseRate?: number;
      successfulAgents?: number;
      // Layer 3 debate fields
      debateConvergenceScore?: number;
      debateConvergenceInterpretation?: "strong_convergence" | "moderate_convergence" | "no_change" | "divergence";
      initialVariance?: number;
      finalVariance?: number;
      // Layer 4 black swan fields
      blackSwanAdjusted?: boolean;
      blackSwanSkipped?: boolean;
      tailAdjustments?: unknown[];
      highImpactScenarioCount?: number;
      totalBlackSwanScenarios?: number;
      aggregateTailRisk?: { leftTail: number; rightTail: number };
      // Layer 5 calibration fields
      calibrationApplied?: boolean;
      extremizationApplied?: boolean;
      temperatureScaling?: number;
      extremizationD?: number;
      agentAgreement?: number;
      calibrationConfidence?: "high" | "medium" | "low";
      betaAlpha?: number;
      betaBeta?: number;
      distributionPoints?: unknown[];
      percentiles?: {
        p5: number;
        p10: number;
        p25: number;
        p50: number;
        p75: number;
        p90: number;
        p95: number;
      };
      methodologySummary?: string;
      keyFactors?: unknown[];
      uncertaintySources?: string[];
      confidenceStatement?: string;
      caveats?: string[];
      qualityWarnings?: string[];
      dataQuality?: "excellent" | "good" | "fair" | "poor";
    };
  } | null;
  startedAt: Date | null;
  completedAt: Date | null;
  totalTokensUsed: number;
}

export interface ForecastSummary {
  id: string;
  createdAt: Date;
  statusQuo: string;
  status: ForecastStatus;
  pointEstimate: number | null;
  ci90: [number, number] | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface UserSettings {
  defaultWebResearchModel: string;
  defaultReasoningModel: string;
  probabilityFormat: "percentage" | "decimal";
  defaultConfidenceInterval: "50" | "90" | "both";
  viewDensity: "compact" | "detailed";
  customApiKey?: string;
}

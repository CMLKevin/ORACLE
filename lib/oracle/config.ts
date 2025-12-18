// ============================================================
// Runtime Configuration for ORACLE Pipeline
// ============================================================

export interface OracleConfig {
  // Layer 1 Search limits
  layer1MaxSearches: number;
  layer1BatchSize: number;
  layer1MaxResearchRounds: number;

  // Layer 4 Search limits
  layer4MaxSearches: number;
  layer4BatchSize: number;
  layer4MaxResearchRounds: number;

  // Caching
  enableWebSearchCache: boolean;
  enableLLMCache: boolean;
  webSearchCacheTTLMs: number;
  llmCacheTTLMs: number;

  // Parallel execution
  maxConcurrentSearches: number;
  maxConcurrentLLMCalls: number;

  // Timeouts
  webSearchTimeoutMs: number;
  llmCallTimeoutMs: number;
  forecastTimeoutMs: number;

  // Retry configuration
  maxRetries: number;
  retryBaseDelayMs: number;
  retryMaxDelayMs: number;

  // Debug
  debugMode: boolean;
}

const DEFAULT_CONFIG: OracleConfig = {
  // Layer 1: 24 searches (4 rounds × 6 batch) - DOUBLED from 12
  layer1MaxSearches: 24,
  layer1BatchSize: 6,
  layer1MaxResearchRounds: 4,

  // Layer 4: 40 searches (5 rounds × 8 batch) - DOUBLED from 20
  layer4MaxSearches: 40,
  layer4BatchSize: 8,
  layer4MaxResearchRounds: 5,

  // Caching enabled by default
  enableWebSearchCache: true,
  enableLLMCache: true,
  webSearchCacheTTLMs: 30 * 60 * 1000, // 30 minutes
  llmCacheTTLMs: 60 * 60 * 1000, // 1 hour

  // Parallel execution limits
  maxConcurrentSearches: 10,
  maxConcurrentLLMCalls: 5,

  // Timeouts
  webSearchTimeoutMs: 30000, // 30 seconds
  llmCallTimeoutMs: 120000, // 2 minutes
  forecastTimeoutMs: 600000, // 10 minutes

  // Retry configuration
  maxRetries: 3,
  retryBaseDelayMs: 1000,
  retryMaxDelayMs: 30000,

  // Debug mode
  debugMode: process.env.DEBUG === "true",
};

let currentConfig: OracleConfig = { ...DEFAULT_CONFIG };

// ============================================================
// Configuration Access
// ============================================================

export function getConfig(): OracleConfig {
  return { ...currentConfig };
}

export function updateConfig(updates: Partial<OracleConfig>): void {
  currentConfig = { ...currentConfig, ...updates };
}

export function resetConfig(): void {
  currentConfig = { ...DEFAULT_CONFIG };
}

// ============================================================
// Convenience Getters
// ============================================================

export function getLayer1Config() {
  return {
    maxSearches: currentConfig.layer1MaxSearches,
    batchSize: currentConfig.layer1BatchSize,
    maxResearchRounds: currentConfig.layer1MaxResearchRounds,
  };
}

export function getLayer4Config() {
  return {
    maxSearches: currentConfig.layer4MaxSearches,
    batchSize: currentConfig.layer4BatchSize,
    maxResearchRounds: currentConfig.layer4MaxResearchRounds,
  };
}

export function getCacheConfig() {
  return {
    enableWebSearchCache: currentConfig.enableWebSearchCache,
    enableLLMCache: currentConfig.enableLLMCache,
    webSearchTTLMs: currentConfig.webSearchCacheTTLMs,
    llmTTLMs: currentConfig.llmCacheTTLMs,
  };
}

export function getRetryConfig() {
  return {
    maxRetries: currentConfig.maxRetries,
    baseDelayMs: currentConfig.retryBaseDelayMs,
    maxDelayMs: currentConfig.retryMaxDelayMs,
  };
}

export function getTimeoutConfig() {
  return {
    webSearch: currentConfig.webSearchTimeoutMs,
    llmCall: currentConfig.llmCallTimeoutMs,
    forecast: currentConfig.forecastTimeoutMs,
  };
}

export function isDebugMode(): boolean {
  return currentConfig.debugMode;
}

// ============================================================
// Preset Configurations
// ============================================================

export function applyFastPreset(): void {
  updateConfig({
    layer1MaxSearches: 12,
    layer1BatchSize: 4,
    layer1MaxResearchRounds: 3,
    layer4MaxSearches: 20,
    layer4BatchSize: 5,
    layer4MaxResearchRounds: 4,
  });
}

export function applyThoroughPreset(): void {
  updateConfig({
    layer1MaxSearches: 36,
    layer1BatchSize: 6,
    layer1MaxResearchRounds: 6,
    layer4MaxSearches: 60,
    layer4BatchSize: 10,
    layer4MaxResearchRounds: 6,
  });
}

export function applyBalancedPreset(): void {
  // This is the default - doubled from original
  resetConfig();
}

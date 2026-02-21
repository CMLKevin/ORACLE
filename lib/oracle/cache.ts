import { LRUCache } from "lru-cache";
import crypto from "crypto";

// ============================================================
// Cache Configuration
// ============================================================

const CACHE_CONFIG = {
  webSearch: {
    maxSize: 500, // Max cached searches
    ttlMs: 30 * 60 * 1000, // 30 minutes TTL
  },
  llmResponse: {
    maxSize: 200, // Max cached LLM responses
    ttlMs: 60 * 60 * 1000, // 1 hour TTL (for identical prompts)
  },
};

// ============================================================
// Cache Types
// ============================================================

interface CacheEntry<T> {
  value: T;
  timestamp: number;
  hits: number;
}

export interface WebSearchCacheKey {
  query: string;
  maxResults?: number;
  model?: string;
}

export interface LLMCacheKey {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}

export interface CacheStats {
  webSearch: {
    size: number;
    maxSize: number;
    hitCount: number;
    missCount: number;
    hitRate: number;
  };
  llmResponse: {
    size: number;
    maxSize: number;
    hitCount: number;
    missCount: number;
    hitRate: number;
  };
}

// ============================================================
// Cache Instances
// ============================================================

const webSearchCache = new LRUCache<string, CacheEntry<unknown>>({
  max: CACHE_CONFIG.webSearch.maxSize,
  ttl: CACHE_CONFIG.webSearch.ttlMs,
});

const llmResponseCache = new LRUCache<string, CacheEntry<unknown>>({
  max: CACHE_CONFIG.llmResponse.maxSize,
  ttl: CACHE_CONFIG.llmResponse.ttlMs,
});

// Track hit/miss statistics
let webSearchHits = 0;
let webSearchMisses = 0;
let llmHits = 0;
let llmMisses = 0;

// ============================================================
// Hash Functions
// ============================================================

function hashKey(key: unknown): string {
  const json = JSON.stringify(key);
  return crypto.createHash("sha256").update(json).digest("hex").slice(0, 16);
}

// ============================================================
// Web Search Cache
// ============================================================

export function getCachedWebSearch<T>(key: WebSearchCacheKey): T | null {
  const hash = hashKey(key);
  const entry = webSearchCache.get(hash);
  if (entry) {
    entry.hits++;
    webSearchHits++;
    return entry.value as T;
  }
  webSearchMisses++;
  return null;
}

export function setCachedWebSearch<T>(key: WebSearchCacheKey, value: T): void {
  const hash = hashKey(key);
  webSearchCache.set(hash, {
    value,
    timestamp: Date.now(),
    hits: 0,
  });
}

export function hasCachedWebSearch(key: WebSearchCacheKey): boolean {
  const hash = hashKey(key);
  return webSearchCache.has(hash);
}

// ============================================================
// LLM Response Cache
// ============================================================

export function getCachedLLMResponse<T>(key: LLMCacheKey): T | null {
  // Only cache deterministic responses (temperature = 0 or undefined)
  if (key.temperature && key.temperature > 0) {
    return null;
  }
  const hash = hashKey(key);
  const entry = llmResponseCache.get(hash);
  if (entry) {
    entry.hits++;
    llmHits++;
    return entry.value as T;
  }
  llmMisses++;
  return null;
}

export function setCachedLLMResponse<T>(key: LLMCacheKey, value: T): void {
  // Only cache deterministic responses
  if (key.temperature && key.temperature > 0) {
    return;
  }
  const hash = hashKey(key);
  llmResponseCache.set(hash, {
    value,
    timestamp: Date.now(),
    hits: 0,
  });
}

export function hasCachedLLMResponse(key: LLMCacheKey): boolean {
  if (key.temperature && key.temperature > 0) {
    return false;
  }
  const hash = hashKey(key);
  return llmResponseCache.has(hash);
}

// ============================================================
// Cache Statistics
// ============================================================

export function getCacheStats(): CacheStats {
  const webSearchTotal = webSearchHits + webSearchMisses;
  const llmTotal = llmHits + llmMisses;

  return {
    webSearch: {
      size: webSearchCache.size,
      maxSize: CACHE_CONFIG.webSearch.maxSize,
      hitCount: webSearchHits,
      missCount: webSearchMisses,
      hitRate: webSearchTotal > 0 ? webSearchHits / webSearchTotal : 0,
    },
    llmResponse: {
      size: llmResponseCache.size,
      maxSize: CACHE_CONFIG.llmResponse.maxSize,
      hitCount: llmHits,
      missCount: llmMisses,
      hitRate: llmTotal > 0 ? llmHits / llmTotal : 0,
    },
  };
}

export function logCacheStats(): void {
  const stats = getCacheStats();
  console.log("[Cache Stats]", {
    webSearch: {
      size: stats.webSearch.size,
      hitRate: `${(stats.webSearch.hitRate * 100).toFixed(1)}%`,
      hits: stats.webSearch.hitCount,
      misses: stats.webSearch.missCount,
    },
    llmResponse: {
      size: stats.llmResponse.size,
      hitRate: `${(stats.llmResponse.hitRate * 100).toFixed(1)}%`,
      hits: stats.llmResponse.hitCount,
      misses: stats.llmResponse.missCount,
    },
  });
}

// ============================================================
// Cache Clear Functions
// ============================================================

export function clearAllCaches(): void {
  webSearchCache.clear();
  llmResponseCache.clear();
  webSearchHits = 0;
  webSearchMisses = 0;
  llmHits = 0;
  llmMisses = 0;
}

export function clearWebSearchCache(): void {
  webSearchCache.clear();
  webSearchHits = 0;
  webSearchMisses = 0;
}

export function clearLLMCache(): void {
  llmResponseCache.clear();
  llmHits = 0;
  llmMisses = 0;
}

// ============================================================
// Cache Configuration Update
// ============================================================

export function updateCacheConfig(config: {
  webSearchTtlMs?: number;
  llmResponseTtlMs?: number;
}): void {
  if (config.webSearchTtlMs) {
    CACHE_CONFIG.webSearch.ttlMs = config.webSearchTtlMs;
  }
  if (config.llmResponseTtlMs) {
    CACHE_CONFIG.llmResponse.ttlMs = config.llmResponseTtlMs;
  }
}

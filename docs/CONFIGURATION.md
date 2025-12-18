# ORACLE Configuration Guide

This guide covers all configuration options for the ORACLE forecasting system.

## Environment Variables

Create a `.env.local` file in the project root with the following variables:

### Required Variables

```env
# OpenRouter API Key (required)
# Get your key at: https://openrouter.ai/keys
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Optional Variables

```env
# Database URL (default: SQLite in project root)
DATABASE_URL="file:./dev.db"

# For PostgreSQL:
# DATABASE_URL="postgresql://user:password@localhost:5432/oracle"

# Site configuration (used in OpenRouter headers)
SITE_URL="http://localhost:3000"
SITE_NAME="ORACLE"

# Debug mode (enables verbose logging)
DEBUG=false
```

## Pipeline Configuration

The ORACLE pipeline can be configured at runtime via `lib/oracle/config.ts`.

### Configuration Options

```typescript
interface OracleConfig {
  // Layer 1 Search limits
  layer1MaxSearches: number;      // Max total searches (default: 24)
  layer1BatchSize: number;        // Searches per batch (default: 6)
  layer1MaxResearchRounds: number; // Max research iterations (default: 4)

  // Layer 4 Search limits
  layer4MaxSearches: number;      // Max total searches (default: 40)
  layer4BatchSize: number;        // Searches per batch (default: 8)
  layer4MaxResearchRounds: number; // Max research iterations (default: 5)

  // Caching
  enableWebSearchCache: boolean;  // Cache web search results (default: true)
  enableLLMCache: boolean;        // Cache LLM responses (default: true)
  webSearchCacheTTLMs: number;    // Web cache TTL in ms (default: 30 min)
  llmCacheTTLMs: number;          // LLM cache TTL in ms (default: 1 hour)

  // Parallel execution
  maxConcurrentSearches: number;  // Max parallel searches (default: 10)
  maxConcurrentLLMCalls: number;  // Max parallel LLM calls (default: 5)

  // Timeouts
  webSearchTimeoutMs: number;     // Search timeout in ms (default: 30s)
  llmCallTimeoutMs: number;       // LLM call timeout in ms (default: 2 min)
  forecastTimeoutMs: number;      // Total forecast timeout (default: 10 min)

  // Retry configuration
  maxRetries: number;             // Max retry attempts (default: 3)
  retryBaseDelayMs: number;       // Initial retry delay (default: 1s)
  retryMaxDelayMs: number;        // Maximum retry delay (default: 30s)

  // Debug
  debugMode: boolean;             // Enable debug logging (default: false)
}
```

### Programmatic Configuration

```typescript
import {
  getConfig,
  updateConfig,
  resetConfig
} from '@/lib/oracle/config';

// Get current configuration
const config = getConfig();
console.log(config.layer1MaxSearches); // 24

// Update specific settings
updateConfig({
  layer1MaxSearches: 36,
  enableWebSearchCache: false,
});

// Reset to defaults
resetConfig();
```

### Configuration Presets

ORACLE provides three built-in presets for common use cases:

#### Fast Preset
Optimized for speed, fewer searches, quicker results.

```typescript
import { applyFastPreset } from '@/lib/oracle/config';

applyFastPreset();
// Results in:
// - layer1MaxSearches: 12
// - layer4MaxSearches: 20
// - Faster completion (~3-4 minutes)
```

#### Balanced Preset (Default)
Good balance of thoroughness and speed.

```typescript
import { applyBalancedPreset } from '@/lib/oracle/config';

applyBalancedPreset();
// Results in:
// - layer1MaxSearches: 24
// - layer4MaxSearches: 40
// - Typical completion (~5-7 minutes)
```

#### Thorough Preset
Maximum research depth, best accuracy.

```typescript
import { applyThoroughPreset } from '@/lib/oracle/config';

applyThoroughPreset();
// Results in:
// - layer1MaxSearches: 36
// - layer4MaxSearches: 60
// - Longer completion (~8-12 minutes)
```

### Layer-Specific Configuration

```typescript
import {
  getLayer1Config,
  getLayer4Config,
  getCacheConfig,
  getRetryConfig,
  getTimeoutConfig
} from '@/lib/oracle/config';

// Get Layer 1 settings
const layer1 = getLayer1Config();
// { maxSearches: 24, batchSize: 6, maxResearchRounds: 4 }

// Get Layer 4 settings
const layer4 = getLayer4Config();
// { maxSearches: 40, batchSize: 8, maxResearchRounds: 5 }

// Get cache settings
const cache = getCacheConfig();
// { enableWebSearchCache: true, enableLLMCache: true, ... }
```

## Model Configuration

Models are configured in `lib/models.ts`.

### Available Models

#### Web Research Models

| ID | Name | Speed | Cost |
|----|------|-------|------|
| `perplexity/sonar-reasoning-pro` | Sonar Reasoning Pro | Medium | High |
| `perplexity/sonar-deep-research` | Sonar Deep Research | Slow | High |
| `perplexity/sonar-pro-search` | Sonar Pro Search | Fast | Medium |
| `openai/o3-deep-research` | O3 Deep Research | Slow | High |

#### Reasoning Models

| ID | Name | Speed | Cost |
|----|------|-------|------|
| `google/gemini-3-flash-preview` | Gemini 3 Flash | Fast | Low |
| `anthropic/claude-opus-4.5` | Claude Opus 4.5 | Medium | High |
| `google/gemini-3-pro-preview` | Gemini 3 Pro | Fast | Medium |
| `deepseek/deepseek-v3.2-speciale` | DeepSeek V3.2 | Fast | Low |

### Default Models

```typescript
// lib/models.ts
export const DEFAULT_WEB_RESEARCH_MODEL = "perplexity/sonar-reasoning-pro";
export const DEFAULT_REASONING_MODEL = "google/gemini-3-flash-preview";
```

### Adding Custom Models

To add a new model, update the arrays in `lib/models.ts`:

```typescript
export const REASONING_MODELS: ModelConfig[] = [
  // ... existing models
  {
    id: "custom/my-model",
    name: "My Custom Model",
    description: "Description of capabilities",
    provider: "CustomProvider",
    type: "reasoning",
    supportsSystemPrompt: true,
    supportsReasoning: true,
    estimatedLatency: "fast",
    costTier: "low",
  },
];
```

### Model Timeouts

Model-specific timeouts are configured based on latency:

```typescript
export function getModelTimeout(modelId: string): number {
  const modelType = getModelType(modelId);
  const model = getModelById(modelId);

  if (modelType === "web_research") {
    switch (model?.estimatedLatency) {
      case "fast": return 60000;   // 1 minute
      case "medium": return 120000; // 2 minutes
      case "slow": return 300000;   // 5 minutes
      default: return 180000;       // 3 minutes
    }
  } else {
    switch (model?.estimatedLatency) {
      case "fast": return 30000;   // 30 seconds
      case "medium": return 60000;  // 1 minute
      case "slow": return 120000;   // 2 minutes
      default: return 60000;        // 1 minute
    }
  }
}
```

## Calibration Configuration

Calibration parameters in Layer 5 can be tuned:

```typescript
// lib/models.ts
export const CALIBRATION_DEFAULTS = {
  temperatureScalingFactor: 0.9,    // Default temperature scaling
  extremizationFactor: 1.5,         // Default extremization D
  minExtremizationFactor: 1.0,      // Minimum extremization
  maxExtremizationFactor: 2.5,      // Maximum extremization
};
```

### Temperature Scaling

Temperature scaling adjusts confidence based on typical forecaster overconfidence:

- `temperature < 1.0`: Increases uncertainty (moves toward 50%)
- `temperature = 1.0`: No adjustment
- `temperature > 1.0`: Decreases uncertainty (moves away from 50%)

### Extremization

Extremization moves probabilities away from 50% based on agent agreement:

```
D = 1.0: No extremization
D = 1.5: Moderate extremization (default)
D = 2.0: Strong extremization
D = 2.5: Very strong extremization
```

Formula: `p_extremized = p^D / (p^D + (1-p)^D)`

## Agent Configuration

Agent personas are configured in `lib/models.ts`:

```typescript
export const AGENT_PERSONAS = [
  {
    id: "base",
    name: "Base Analyst",
    description: "Neutral, balanced analysis"
  },
  {
    id: "skeptical",
    name: "Skeptical Analyst",
    description: "Focuses on why predictions fail"
  },
  {
    id: "constructive",
    name: "Constructive Analyst",
    description: "Focuses on theories of change"
  },
  {
    id: "historical",
    name: "Historical Analyst",
    description: "Heavy emphasis on base rates"
  },
  {
    id: "quantitative",
    name: "Quantitative Analyst",
    description: "Explicit probability calculations"
  },
];
```

## Database Configuration

### SQLite (Default)

```env
DATABASE_URL="file:./dev.db"
```

### PostgreSQL

1. Update `prisma/schema.prisma`:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

2. Update `.env.local`:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/oracle"
```

3. Run migrations:

```bash
npx prisma migrate dev --name init
```

### Database Commands

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database (development)
npm run db:push

# Create migration (production)
npm run db:migrate

# Open Prisma Studio (database GUI)
npm run db:studio
```

## UI Configuration

### Theme

Theme is managed by `next-themes` and stored in localStorage:

```typescript
// components/theme-provider.tsx
<ThemeProvider
  attribute="class"
  defaultTheme="system"
  enableSystem
  disableTransitionOnChange
>
```

### User Settings

User settings are stored in Zustand with localStorage persistence:

```typescript
// lib/store.ts
interface SettingsState {
  defaultWebResearchModel: string;
  defaultReasoningModel: string;
  probabilityFormat: 'percentage' | 'decimal';
  defaultConfidenceInterval: '50' | '90' | 'both';
  viewDensity: 'compact' | 'detailed';
}
```

## Logging Configuration

### Debug Mode

Enable debug mode for verbose logging:

```env
DEBUG=true
```

Or programmatically:

```typescript
import { updateConfig, isDebugMode } from '@/lib/oracle/config';

updateConfig({ debugMode: true });

if (isDebugMode()) {
  console.log('Debug info...');
}
```

### Log Output

When debug mode is enabled:

```
[OpenRouter] Cache HIT for web search: "Federal Reserve..."
[Layer1] Starting decomposition...
[Layer1] Found 3 reference classes
[Layer2] Agent 'skeptical' estimate: 0.35
[Layer3] Debate round 1 complete, convergence: 0.72
...
```

## Performance Tuning

### For Faster Forecasts

```typescript
import { updateConfig } from '@/lib/oracle/config';

updateConfig({
  layer1MaxSearches: 12,
  layer4MaxSearches: 20,
  maxConcurrentSearches: 15,
  maxConcurrentLLMCalls: 8,
});
```

Also consider:
- Use faster models (`gemini-3-flash-preview`, `sonar-pro-search`)
- Disable Black Swan detection (`enableBlackSwan: false`)

### For More Accurate Forecasts

```typescript
import { updateConfig } from '@/lib/oracle/config';

updateConfig({
  layer1MaxSearches: 48,
  layer4MaxSearches: 80,
  layer1MaxResearchRounds: 6,
  layer4MaxResearchRounds: 8,
});
```

Also consider:
- Use more capable models (`claude-opus-4.5`, `sonar-deep-research`)
- Keep Black Swan detection enabled

### For Lower Costs

```typescript
import { updateConfig } from '@/lib/oracle/config';

updateConfig({
  enableWebSearchCache: true,
  enableLLMCache: true,
  layer1MaxSearches: 12,
  layer4MaxSearches: 16,
});
```

Also consider:
- Use cost-efficient models (`gemini-3-flash-preview`, `deepseek-v3.2-speciale`)
- Disable Black Swan detection for simple questions

## Troubleshooting

### API Key Issues

```
Error: OPENROUTER_API_KEY environment variable is not set
```

**Solution**: Ensure `.env.local` exists with a valid API key. Restart the dev server after adding the key.

### Rate Limits

```
Error: 429 Too Many Requests
```

**Solution**:
- Wait a few minutes before retrying
- Reduce `maxConcurrentSearches` and `maxConcurrentLLMCalls`
- Enable caching to reduce duplicate requests

### Timeouts

```
Error: Forecast timed out
```

**Solution**:
- Increase `forecastTimeoutMs`
- Use faster models
- Reduce search limits
- Check network connectivity

### Database Errors

```
Error: Cannot find module '.prisma/client/index'
```

**Solution**:
```bash
npx prisma generate
npx prisma db push
```

### Memory Issues

For large forecasts on limited memory:

```typescript
updateConfig({
  maxConcurrentSearches: 5,
  maxConcurrentLLMCalls: 3,
});
```

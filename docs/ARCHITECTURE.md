# ORACLE System Architecture

This document provides a comprehensive overview of the ORACLE forecasting system architecture, including the 5-layer pipeline, component interactions, and data flow.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              ORACLE System                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐         │
│  │   Next.js App   │    │   API Routes    │    │    Database     │         │
│  │   (Frontend)    │───▶│   (Backend)     │───▶│   (SQLite)      │         │
│  └─────────────────┘    └────────┬────────┘    └─────────────────┘         │
│                                  │                                          │
│                                  ▼                                          │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                      ORACLE Pipeline Engine                            │  │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐     │  │
│  │  │ Layer 1 │─▶│ Layer 2 │─▶│ Layer 3 │─▶│ Layer 4 │─▶│ Layer 5 │     │  │
│  │  │Decompose│  │  Swarm  │  │ Debate  │  │BlackSwan│  │Calibrate│     │  │
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘     │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                  │                                          │
│                                  ▼                                          │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                         OpenRouter API                                 │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                 │  │
│  │  │  Perplexity  │  │    Claude    │  │   Gemini     │  ...            │  │
│  │  │  (Research)  │  │  (Reasoning) │  │  (Reasoning) │                 │  │
│  │  └──────────────┘  └──────────────┘  └──────────────┘                 │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Technology Stack

### Frontend
- **Next.js 14**: React framework with App Router
- **React 18**: UI library with Server Components
- **TanStack Query**: Data fetching and caching
- **Zustand**: Client-side state management
- **Tailwind CSS**: Utility-first styling
- **Framer Motion**: Animations
- **Recharts**: Data visualization
- **shadcn/ui**: Component library

### Backend
- **Next.js API Routes**: REST API endpoints
- **Prisma**: Database ORM
- **SQLite**: Default database (PostgreSQL supported)
- **OpenRouter**: Unified AI model API
- **Zod**: Schema validation
- **LRU Cache**: Response caching

## Directory Structure

```
oracle/
├── app/                          # Next.js App Router
│   ├── api/                      # API route handlers
│   │   ├── forecast/
│   │   │   ├── route.ts          # POST, GET /api/forecast
│   │   │   └── [id]/
│   │   │       ├── route.ts      # GET, PATCH, DELETE /api/forecast/:id
│   │   │       └── run/
│   │   │           └── route.ts  # POST /api/forecast/:id/run
│   │   └── models/
│   │       └── route.ts          # GET /api/models
│   ├── forecast/
│   │   └── [id]/
│   │       └── page.tsx          # Forecast detail page
│   ├── history/
│   │   └── page.tsx              # Forecast history page
│   ├── guide/
│   │   └── page.tsx              # User guide
│   ├── methodology/
│   │   └── page.tsx              # Methodology explanation
│   ├── settings/
│   │   └── page.tsx              # User settings
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Home page (new forecast form)
│
├── components/
│   ├── forecast/                 # Forecast-specific components
│   │   ├── input-form.tsx        # Main input form
│   │   ├── decomposition-view.tsx
│   │   ├── swarm-results-view.tsx
│   │   ├── debate-results-view.tsx
│   │   ├── black-swan-results-view.tsx
│   │   ├── calibration-results-view.tsx
│   │   ├── probability-distribution-chart.tsx
│   │   ├── time-estimate.tsx
│   │   └── ...
│   ├── ui/                       # Reusable UI components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── progress-bar.tsx
│   │   ├── animated-number.tsx
│   │   └── ...
│   ├── layout/                   # Layout components
│   │   ├── header.tsx
│   │   ├── footer.tsx
│   │   └── navigation.tsx
│   └── settings/
│       └── model-selector.tsx
│
├── lib/
│   ├── oracle/                   # Core pipeline engine
│   │   ├── pipeline.ts           # Main orchestration
│   │   ├── layer1-decomposition.ts
│   │   ├── layer2-swarm.ts
│   │   ├── layer3-debate.ts
│   │   ├── layer4-blackswan.ts
│   │   ├── layer5-calibration.ts
│   │   ├── prompts.ts            # AI system prompts
│   │   ├── types.ts              # Pipeline types
│   │   ├── config.ts             # Runtime configuration
│   │   ├── cache.ts              # LRU caching
│   │   └── error-recovery.ts     # Error handling
│   ├── openrouter.ts             # OpenRouter API client
│   ├── models.ts                 # Model configurations
│   ├── types.ts                  # Shared TypeScript types
│   ├── validations.ts            # Zod schemas
│   ├── db.ts                     # Prisma client
│   ├── store.ts                  # Zustand store
│   ├── utils.ts                  # Utility functions
│   └── providers.tsx             # React context providers
│
├── hooks/
│   └── use-form-persistence.ts   # Form auto-save hook
│
├── prisma/
│   └── schema.prisma             # Database schema
│
└── docs/                         # Documentation
    ├── API.md
    ├── ARCHITECTURE.md
    └── CONFIGURATION.md
```

## 5-Layer Pipeline Architecture

### Pipeline Flow

```
Input Question
      │
      ▼
┌─────────────────────────────────────────────────────────────┐
│                    Layer 1: Decomposition                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │Parse Question│─▶│Web Research │─▶│Synthesize Base Rate │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                  Layer 2: Estimation Swarm                   │
│  ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐                   │
│  │Agent 1│ │Agent 2│ │Agent 3│ │Agent 4│ ... (8 agents)    │
│  │ Base  │ │Skeptic│ │Constr.│ │Histor.│                   │
│  └───┬───┘ └───┬───┘ └───┬───┘ └───┬───┘                   │
│      └─────────┴─────────┴─────────┘                        │
│                     │                                        │
│              Aggregate Stats                                 │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                 Layer 3: Adversarial Debate                  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Round 1: Agent pairs argue opposing positions      │    │
│  │  Round 2: Rebuttals and counter-arguments          │    │
│  │  Round 3: Final positions                          │    │
│  └─────────────────────────────────────────────────────┘    │
│                     │                                        │
│        Post-debate estimate updates                          │
│              Convergence analysis                            │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│              Layer 4: Black Swan Detection                   │
│               (Optional - can be disabled)                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Generate tail risk scenarios                       │    │
│  │  Research each scenario                             │    │
│  │  Calculate impact adjustments                       │    │
│  └─────────────────────────────────────────────────────┘    │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│             Layer 5: Calibration & Synthesis                 │
│  ┌──────────────────┐  ┌──────────────────┐                 │
│  │Temperature Scaling│─▶│  Extremization   │                 │
│  └──────────────────┘  └──────────────────┘                 │
│                             │                                │
│  ┌──────────────────┐  ┌──────────────────┐                 │
│  │ Beta Distribution │─▶│ Final Synthesis  │                 │
│  └──────────────────┘  └──────────────────┘                 │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
                    Final Probability
                     Distribution
```

### Layer Details

#### Layer 1: Decomposition & Research

**Purpose**: Break down the forecasting question and gather relevant information.

**Components**:
- **Question Parser**: Extracts key components, timeframes, and resolution criteria
- **Reference Class Finder**: Identifies historical analogues and base rates
- **Web Research Engine**: Conducts targeted searches for current information
- **Base Rate Synthesizer**: Combines historical data into initial estimate

**Outputs**:
```typescript
interface Layer1Output {
  subquestions: Subquestion[];
  referenceClasses: ReferenceClass[];
  researchFindings: ResearchFinding[];
  synthesizedBaseRate: {
    estimate: number;
    confidence: ProbabilityConfidence;
    reasoning: string;
  };
}
```

#### Layer 2: Estimation Swarm

**Purpose**: Generate diverse probability estimates from multiple perspectives.

**Agent Personas**:
1. **Base Analyst**: Neutral, balanced analysis
2. **Skeptical Analyst**: Focuses on why predictions fail
3. **Constructive Analyst**: Focuses on theories of change
4. **Historical Analyst**: Heavy emphasis on base rates
5. **Quantitative Analyst**: Explicit probability calculations
6. **Contrarian Analyst**: Challenges consensus views
7. **Domain Expert**: Deep subject matter knowledge
8. **Systems Thinker**: Second-order effects analysis

**Outputs**:
```typescript
interface Layer2Output {
  agents: AgentEstimate[];
  aggregateStats: {
    mean: number;
    median: number;
    standardDeviation: number;
    range: [number, number];
  };
}
```

#### Layer 3: Adversarial Debate

**Purpose**: Stress-test estimates through structured argumentation.

**Debate Structure**:
- Agents paired to argue opposing positions
- Multi-round exchanges with rebuttals
- Post-debate estimate updates
- Convergence analysis

**Outputs**:
```typescript
interface Layer3Output {
  rounds: DebateRound[];
  postDebateEstimates: PostDebateEstimate[];
  convergenceMetrics: {
    initialVariance: number;
    finalVariance: number;
    convergenceScore: number;
    convergenceInterpretation: string;
  };
}
```

#### Layer 4: Black Swan Detection

**Purpose**: Identify low-probability, high-impact scenarios.

**Process**:
1. Generate potential black swan scenarios
2. Research each scenario's plausibility
3. Assess impact magnitude and direction
4. Calculate tail risk adjustments

**Outputs**:
```typescript
interface Layer4Output {
  scenarios: BlackSwanScenario[];
  integrationRecommendations: {
    highImpactScenarios: HighImpactScenario[];
    tailDistributionAdjustments: TailAdjustment[];
  };
}
```

#### Layer 5: Calibration & Synthesis

**Purpose**: Produce well-calibrated final probability distribution.

**Calibration Methods**:
- **Temperature Scaling**: Adjusts confidence based on historical calibration
- **Extremization**: Moves probabilities away from 50% based on agreement
- **Beta Distribution**: Fits continuous distribution to estimates
- **Tail Integration**: Incorporates black swan adjustments

**Outputs**:
```typescript
interface Layer5Output {
  finalDistribution: {
    pointEstimate: number;
    ci50: [number, number];
    ci90: [number, number];
  };
  temperatureScaling: TemperatureScalingResult;
  extremization: ExtremizationResult;
  betaDistribution: BetaDistributionResult;
  qualityMetrics: QualityMetrics;
  methodologySummary: string;
}
```

## Data Flow

### Request Flow

```
User Input
    │
    ▼
┌─────────────────┐
│ React Form      │ ── Validation (Zod) ──▶ Error Display
│ (input-form.tsx)│
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ POST /api/      │
│ forecast        │ ── Creates DB record ──▶ Returns forecast ID
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ POST /api/      │
│ forecast/:id/run│ ── Starts pipeline ──▶ Returns immediately
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Pipeline        │ ── Updates DB after each layer
│ (Async)         │ ── Calls OpenRouter API
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Forecast Page   │ ── Polls GET /api/forecast/:id
│ (polling)       │ ── Displays progress & results
└─────────────────┘
```

### State Management

```
┌─────────────────────────────────────────────────────────────┐
│                     State Management                         │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─────────────────┐    ┌─────────────────────────────────┐ │
│  │ Zustand Store   │    │ TanStack Query Cache            │ │
│  │ (Client State)  │    │ (Server State)                  │ │
│  │                 │    │                                 │ │
│  │ - User settings │    │ - Forecast data                 │ │
│  │ - UI preferences│    │ - Model list                    │ │
│  │ - Form drafts   │    │ - Polling state                 │ │
│  └─────────────────┘    └─────────────────────────────────┘ │
│                                                              │
│  ┌─────────────────────────────────────────────────────────┐│
│  │              localStorage                                ││
│  │  - Form persistence                                      ││
│  │  - User preferences                                      ││
│  └─────────────────────────────────────────────────────────┘│
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Caching Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Caching Layers                            │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─────────────────┐                                        │
│  │ Web Search Cache│ ◀── LRU Cache (30 min TTL)             │
│  │ (cache.ts)      │     Caches Perplexity responses        │
│  └────────┬────────┘                                        │
│           │                                                  │
│  ┌────────▼────────┐                                        │
│  │ LLM Response    │ ◀── LRU Cache (1 hour TTL)             │
│  │ Cache           │     Caches deterministic calls         │
│  └────────┬────────┘     (temperature=0)                    │
│           │                                                  │
│  ┌────────▼────────┐                                        │
│  │ React Query     │ ◀── Client-side cache                  │
│  │ Cache           │     Auto-invalidation                  │
│  └─────────────────┘                                        │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Error Handling

### Pipeline Error Recovery

```typescript
// lib/oracle/error-recovery.ts

class PipelineError extends Error {
  constructor(
    message: string,
    public layer: number,
    public recoverable: boolean,
    public context?: Record<string, unknown>
  ) {
    super(message);
  }
}

// Retry strategies by error type
const RETRY_STRATEGIES = {
  RATE_LIMIT: { maxRetries: 5, backoff: 'exponential' },
  TIMEOUT: { maxRetries: 3, backoff: 'linear' },
  PARSE_ERROR: { maxRetries: 2, backoff: 'none' },
  API_ERROR: { maxRetries: 3, backoff: 'exponential' },
};
```

### Error Flow

```
Pipeline Error
      │
      ▼
┌─────────────────┐
│ Classify Error  │
│ (retryable?)    │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
    ▼         ▼
Retryable   Fatal
    │         │
    ▼         ▼
┌─────────┐ ┌─────────┐
│ Retry   │ │ Update  │
│ with    │ │ status  │
│ backoff │ │ FAILED  │
└─────────┘ └─────────┘
```

## Database Schema

```prisma
model Forecast {
  id                   String    @id @default(cuid())
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt

  // Input
  statusQuo            String    // Question context
  resolutionConditions String    // Resolution criteria

  // Configuration
  webResearchModel     String    // e.g., "perplexity/sonar-reasoning-pro"
  reasoningModel       String    // e.g., "google/gemini-3-flash-preview"
  enableBlackSwan      Boolean   @default(true)

  // Status
  status               String    @default("PENDING")  // PENDING|RUNNING|COMPLETED|FAILED
  currentLayer         Int       @default(0)          // 0-5
  errorMessage         String?

  // Layer outputs (JSON stored as text)
  decomposition        String?
  swarmEstimates       String?
  debateTranscript     String?
  blackSwans           String?
  calibration          String?
  finalDistribution    String?

  // Timing
  startedAt            DateTime?
  completedAt          DateTime?

  // Metrics
  totalTokensUsed      Int       @default(0)

  @@index([status])
  @@index([createdAt])
}
```

## Security Considerations

### API Key Management
- OpenRouter API key stored in environment variables
- Never exposed to client-side code
- API calls made server-side only

### Input Validation
- All inputs validated with Zod schemas
- Maximum character limits enforced
- Model IDs validated against allowed list

### Rate Limiting
- Depends on OpenRouter plan limits
- Exponential backoff on retries
- Caching reduces duplicate requests

## Performance Optimization

### Pipeline Optimizations
- Parallel agent execution in Layer 2
- Batched web searches
- Response caching
- Configurable concurrency limits

### Frontend Optimizations
- React Query caching
- Optimistic updates
- Lazy loading of heavy components
- Skeleton loading states

### Database Optimizations
- Indexed status and createdAt columns
- JSON stored as text (SQLite limitation)
- Pagination for list queries

## Monitoring & Debugging

### Debug Mode
```typescript
// Enable in environment
DEBUG=true npm run dev

// Or via config
import { updateConfig } from '@/lib/oracle/config';
updateConfig({ debugMode: true });
```

### Logging
- Pipeline progress logged to console
- API latency tracking
- Token usage tracking
- Cache hit/miss logging

## Scaling Considerations

### Current Limitations
- SQLite single-writer limitation
- In-process pipeline execution
- No job queue

### Production Recommendations
1. **Database**: Migrate to PostgreSQL
2. **Job Queue**: Add Bull/Redis for pipeline jobs
3. **Caching**: Add Redis for distributed cache
4. **Monitoring**: Add APM (DataDog, New Relic)
5. **Rate Limiting**: Add API rate limiting middleware

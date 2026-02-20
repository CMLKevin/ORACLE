import { Suspense, type ComponentType } from "react";
import {
  TrendingUp,
  Layers,
  Users,
  Shield,
  BarChart3,
  FlaskConical,
  FileSearch,
} from "lucide-react";

import { ForecastInputForm } from "@/components/forecast/input-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PortfolioOverview } from "@/components/forecast/portfolio-overview";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Badge variant="outline" className="mb-3 text-[10px] uppercase tracking-wide">
            Forecast Design Workspace
          </Badge>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Build a New Forecast
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground sm:text-base">
            Structured input, layer-aware controls, and calibration-first outputs for quant collaborators who need to inspect every assumption.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info" className="text-xs">
            Private Repository
          </Badge>
          <Badge variant="secondary" className="text-xs">
            Multi-Outcome Ready
          </Badge>
        </div>
      </div>

      <div className="mb-8 grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        <FeatureCard
          icon={Layers}
          title="5-Layer Pipeline"
          description="Decomposition to calibration"
        />
        <FeatureCard
          icon={Users}
          title="Multi-Agent Swarm"
          description="5 diverse estimation agents"
        />
        <FeatureCard
          icon={Shield}
          title="Adversarial Debate"
          description="Devil's advocate stress-testing"
        />
        <FeatureCard
          icon={TrendingUp}
          title="Black Swan Detection"
          description="Tail risk identification"
        />
        <FeatureCard
          icon={BarChart3}
          title="Calibrated Output"
          description="Full probability distribution"
        />
      </div>

      <div className="mb-8">
        <Suspense fallback={<div className="h-[180px] animate-pulse rounded-lg border bg-muted" />}>
          <PortfolioOverview />
        </Suspense>
      </div>

      <div className="mb-6 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="quant-surface">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Workflow Guidance</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <WorkflowTile
              icon={FileSearch}
              title="Context Quality"
              description="Add enough current-state evidence so decomposition has meaningful priors."
            />
            <WorkflowTile
              icon={FlaskConical}
              title="Outcome Design"
              description="For multi-outcome, define mutually exclusive outcomes plus a clear Other bucket."
            />
            <WorkflowTile
              icon={Shield}
              title="Control Surface"
              description="Use model + black swan controls intentionally and track impact in forecast detail."
            />
          </CardContent>
        </Card>
        <Card className="quant-surface">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Operator Checklist</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="rounded-md border bg-muted/30 p-2">1. Ensure resolution criteria are objectively verifiable.</p>
            <p className="rounded-md border bg-muted/30 p-2">2. Confirm model choices align with speed/cost constraints.</p>
            <p className="rounded-md border bg-muted/30 p-2">3. Decide whether tail-risk capture is mandatory for this run.</p>
            <p className="rounded-md border bg-muted/30 p-2">4. Use history to benchmark consistency and failure modes.</p>
          </CardContent>
        </Card>
      </div>

      <Suspense fallback={<FormSkeleton />}>
        <ForecastInputForm />
      </Suspense>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="quant-surface flex items-center gap-3 rounded-lg p-3 sm:p-3.5 transition-all duration-200 hover:border-primary/30">
      <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
        <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{title}</p>
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      </div>
    </div>
  );
}

function WorkflowTile({
  icon: Icon,
  title,
  description,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="mb-2 flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <p className="text-sm font-medium">{title}</p>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <div className="h-[300px] animate-pulse rounded-lg border bg-muted" />
        <div className="h-[200px] animate-pulse rounded-lg border bg-muted" />
      </div>
      <div className="space-y-6">
        <div className="h-[350px] animate-pulse rounded-lg border bg-muted" />
        <div className="h-[200px] animate-pulse rounded-lg border bg-muted" />
      </div>
    </div>
  );
}

import { Suspense } from "react";
import { TrendingUp, Layers, Users, Shield, BarChart3 } from "lucide-react";

import { ForecastInputForm } from "@/components/forecast/input-form";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Create a New Forecast
        </h1>
        <p className="mt-2 text-muted-foreground">
          Generate well-calibrated probability distributions using multi-agent
          deliberation
        </p>
      </div>

      {/* Features Overview */}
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

      {/* Main Form */}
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
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3 sm:p-3.5 transition-all duration-200 hover:shadow-sm hover:border-primary/30">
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

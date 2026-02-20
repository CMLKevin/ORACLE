import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function Footer() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
          <div className="space-y-2">
            <p className="font-display text-sm font-semibold">
              ORACLE: Calibrated Likelihood Estimation Console
            </p>
            <p className="text-xs text-muted-foreground">
              Built for serious forecast operations, multi-outcome scenario analysis, and collaborator-grade auditability.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                5-Layer Pipeline
              </Badge>
              <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                Multi-Agent Deliberation
              </Badge>
              <Badge variant="info" className="text-[10px] uppercase tracking-wide">
                Private Workspace
              </Badge>
            </div>
          </div>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">References</p>
            <div className="flex items-center gap-3">
              <Link
                href="https://en.wikipedia.org/wiki/Forecasting"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-foreground"
              >
                Forecasting
                <ExternalLink className="h-3 w-3" />
              </Link>
              <Link
                href="https://en.wikipedia.org/wiki/Calibration_(statistics)"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-foreground"
              >
                Calibration
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <p>Version 0.1.0</p>
          </div>
        </div>
        <div className="mt-4 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            Pipeline: Decomposition -&gt; Estimation Swarm -&gt; Adversarial Debate -&gt; Black Swan Analysis -&gt; Calibration Synthesis.
          </p>
        </div>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          {/* Left Section - Branding */}
          <div className="flex flex-col items-center gap-1 sm:items-start">
            <p className="text-sm font-medium">
              ORACLE - Orchestrated Reasoning for Calibrated Likelihood
              Estimation
            </p>
            <p className="text-xs text-muted-foreground">
              Multi-agent deliberation for probability forecasting
            </p>
          </div>

          {/* Right Section - Links */}
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <Link
              href="https://en.wikipedia.org/wiki/Forecasting"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-foreground"
            >
              About Forecasting
              <ExternalLink className="h-3 w-3" />
            </Link>
            <span className="text-muted-foreground/50">|</span>
            <Link
              href="https://en.wikipedia.org/wiki/Calibration_(statistics)"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-foreground"
            >
              Calibration
              <ExternalLink className="h-3 w-3" />
            </Link>
            <span className="text-muted-foreground/50">|</span>
            <span className="text-xs">v0.1.0</span>
          </div>
        </div>

        {/* Bottom Section - Methodology Summary */}
        <div className="mt-4 border-t pt-4">
          <p className="text-center text-xs text-muted-foreground">
            ORACLE uses a 5-layer pipeline: Question Decomposition → Multi-Agent
            Estimation → Adversarial Debate → Black Swan Analysis → Probability
            Calibration
          </p>
        </div>
      </div>
    </footer>
  );
}

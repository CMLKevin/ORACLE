"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Lightbulb,
  Target,
  BarChart3,
  AlertTriangle,
  CheckCircle,
  XCircle,
  HelpCircle,
  BookOpen,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

export default function GuidePage() {
  return (
    <div className="container max-w-4xl py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {/* Back navigation */}
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Forecasts
          </Button>
        </Link>

        {/* Page header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">User Guide</h1>
          <p className="mt-2 text-muted-foreground">
            Learn how to create accurate forecasts and interpret results with ORACLE.
          </p>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="getting-started" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="getting-started">Getting Started</TabsTrigger>
            <TabsTrigger value="creating">Creating Forecasts</TabsTrigger>
            <TabsTrigger value="interpreting">Interpreting Results</TabsTrigger>
            <TabsTrigger value="best-practices">Best Practices</TabsTrigger>
          </TabsList>

          {/* Getting Started Tab */}
          <TabsContent value="getting-started" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  What is ORACLE?
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p>
                  ORACLE (Orchestrated Reasoning for Calibrated Likelihood Estimation) is an
                  advanced AI forecasting system that generates well-calibrated probability
                  estimates for future events.
                </p>
                <p>
                  Unlike simple predictions, ORACLE uses a multi-layered approach with
                  multiple AI agents that research, debate, and refine their estimates to
                  produce more accurate and reliable forecasts.
                </p>

                <div className="grid gap-4 md:grid-cols-2 mt-6">
                  <div className="p-4 rounded-lg border bg-muted/50">
                    <h4 className="font-medium mb-2">Key Features</h4>
                    <ul className="space-y-2 text-sm text-muted-foreground">
                      <li className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        Multi-agent deliberation
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        Real-time web research
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        Adversarial debate refinement
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        Black swan risk detection
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        Calibrated confidence intervals
                      </li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg border bg-muted/50">
                    <h4 className="font-medium mb-2">Best For</h4>
                    <ul className="space-y-2 text-sm text-muted-foreground">
                      <li className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-blue-500" />
                        Geopolitical events
                      </li>
                      <li className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-blue-500" />
                        Technology developments
                      </li>
                      <li className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-blue-500" />
                        Economic trends
                      </li>
                      <li className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-blue-500" />
                        Scientific breakthroughs
                      </li>
                      <li className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-blue-500" />
                        Business outcomes
                      </li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-primary" />
                  Types of Questions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p>
                  ORACLE works best with specific, time-bound questions that have
                  objectively verifiable outcomes.
                </p>

                <div className="space-y-4 mt-4">
                  <div>
                    <h4 className="font-medium text-green-600 dark:text-green-400 flex items-center gap-2 mb-2">
                      <CheckCircle className="h-4 w-4" />
                      Good Questions
                    </h4>
                    <ul className="space-y-2 text-sm">
                      <li className="p-2 rounded bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900">
                        &quot;Will the Federal Reserve cut interest rates before June 2025?&quot;
                      </li>
                      <li className="p-2 rounded bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900">
                        &quot;Will SpaceX successfully launch Starship to orbit by Q2 2025?&quot;
                      </li>
                      <li className="p-2 rounded bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900">
                        &quot;Will Apple release a foldable iPhone in 2025?&quot;
                      </li>
                    </ul>
                  </div>

                  <div>
                    <h4 className="font-medium text-red-600 dark:text-red-400 flex items-center gap-2 mb-2">
                      <XCircle className="h-4 w-4" />
                      Avoid These
                    </h4>
                    <ul className="space-y-2 text-sm">
                      <li className="p-2 rounded bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                        &quot;Will the stock market go up?&quot; <span className="text-muted-foreground">(No timeframe)</span>
                      </li>
                      <li className="p-2 rounded bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                        &quot;Is AI good for society?&quot; <span className="text-muted-foreground">(Subjective)</span>
                      </li>
                      <li className="p-2 rounded bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                        &quot;What will happen tomorrow?&quot; <span className="text-muted-foreground">(Too vague)</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Creating Forecasts Tab */}
          <TabsContent value="creating" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-primary" />
                  Step-by-Step Guide
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      1
                    </div>
                    <div>
                      <h4 className="font-medium">Write Your Question</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Enter a specific, time-bound question with a clear yes/no outcome.
                        Include relevant context like dates, thresholds, or conditions.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      2
                    </div>
                    <div>
                      <h4 className="font-medium">Select AI Model</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Choose from available models. More capable models produce better
                        results but take longer and cost more.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant="outline">Claude 3.5 Sonnet</Badge>
                        <Badge variant="outline">GPT-4o</Badge>
                        <Badge variant="outline">Gemini Pro</Badge>
                        <Badge variant="outline">DeepSeek</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      3
                    </div>
                    <div>
                      <h4 className="font-medium">Start Forecast</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Click &quot;Generate Forecast&quot; and wait for the 5-layer analysis.
                        This typically takes 3-5 minutes depending on the model.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      4
                    </div>
                    <div>
                      <h4 className="font-medium">Review Results</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Examine the probability estimate, confidence intervals, reasoning
                        breakdown, and any black swan warnings.
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  Understanding the Pipeline
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  ORACLE processes your question through 5 specialized layers:
                </p>
                <div className="space-y-3">
                  {[
                    { layer: 1, name: "Decomposition", desc: "Breaks question into sub-components and gathers research" },
                    { layer: 2, name: "Swarm Estimation", desc: "8 diverse AI agents provide independent estimates" },
                    { layer: 3, name: "Adversarial Debate", desc: "Agents argue opposing views and refine positions" },
                    { layer: 4, name: "Black Swan Detection", desc: "Identifies tail risks and unlikely scenarios" },
                    { layer: 5, name: "Calibration", desc: "Final adjustments for well-calibrated probabilities" },
                  ].map((item) => (
                    <div
                      key={item.layer}
                      className="flex items-start gap-3 p-3 rounded-lg border"
                    >
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-primary text-xs font-medium">
                        {item.layer}
                      </div>
                      <div>
                        <h5 className="font-medium text-sm">{item.name}</h5>
                        <p className="text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Interpreting Results Tab */}
          <TabsContent value="interpreting" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-primary" />
                  Understanding Probabilities
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Probabilities represent the likelihood of an event occurring. Here&apos;s how
                  to interpret different ranges:
                </p>

                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                    <div className="text-2xl font-bold text-red-600 dark:text-red-400 w-20">0-15%</div>
                    <div>
                      <h5 className="font-medium">Very Unlikely</h5>
                      <p className="text-xs text-muted-foreground">Event is improbable but not impossible</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900">
                    <div className="text-2xl font-bold text-orange-600 dark:text-orange-400 w-20">15-35%</div>
                    <div>
                      <h5 className="font-medium">Unlikely</h5>
                      <p className="text-xs text-muted-foreground">Possible but not expected</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-900">
                    <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-400 w-20">35-65%</div>
                    <div>
                      <h5 className="font-medium">Uncertain</h5>
                      <p className="text-xs text-muted-foreground">Could go either way</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-lime-50 dark:bg-lime-950/30 border border-lime-200 dark:border-lime-900">
                    <div className="text-2xl font-bold text-lime-600 dark:text-lime-400 w-20">65-85%</div>
                    <div>
                      <h5 className="font-medium">Likely</h5>
                      <p className="text-xs text-muted-foreground">Expected to happen</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900">
                    <div className="text-2xl font-bold text-green-600 dark:text-green-400 w-20">85-100%</div>
                    <div>
                      <h5 className="font-medium">Very Likely</h5>
                      <p className="text-xs text-muted-foreground">High confidence this will occur</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  Confidence Intervals
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  The confidence interval (CI) shows the range where the true probability
                  likely falls. A narrower CI indicates higher certainty in the estimate.
                </p>

                <div className="p-4 rounded-lg border bg-muted/50">
                  <h5 className="font-medium mb-2">Example</h5>
                  <p className="text-sm">
                    Probability: <span className="font-mono font-bold">62%</span>
                    <br />
                    90% CI: <span className="font-mono">48% - 76%</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    This means we&apos;re 90% confident the true probability falls between 48%
                    and 76%, with 62% being our best estimate.
                  </p>
                </div>

                <div className="space-y-2">
                  <h5 className="font-medium text-sm">CI Width Interpretation</h5>
                  <ul className="text-sm space-y-1 text-muted-foreground">
                    <li><span className="font-medium text-foreground">Narrow (&lt;15 points):</span> High confidence in estimate</li>
                    <li><span className="font-medium text-foreground">Medium (15-30 points):</span> Moderate uncertainty</li>
                    <li><span className="font-medium text-foreground">Wide (&gt;30 points):</span> Significant uncertainty</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-primary" />
                  Black Swan Warnings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Black swan warnings highlight low-probability, high-impact scenarios that
                  could dramatically change the outcome.
                </p>

                <div className="p-4 rounded-lg border border-yellow-500/50 bg-yellow-500/10">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Example Warning</h5>
                      <p className="text-sm text-muted-foreground mt-1">
                        &quot;A major cyberattack on financial infrastructure could cause a
                        market crash, dramatically affecting the prediction outcome despite
                        current positive indicators.&quot;
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground">
                  Always review black swan warnings to understand potential risks that may
                  not be reflected in the main probability estimate.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Best Practices Tab */}
          <TabsContent value="best-practices" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-primary" />
                  Tips for Better Forecasts
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Be Specific</h5>
                      <p className="text-sm text-muted-foreground">
                        Include exact dates, thresholds, and conditions. &quot;Will Bitcoin
                        exceed $100,000 by December 31, 2025?&quot; is better than &quot;Will
                        Bitcoin go up?&quot;
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Define Resolution Criteria</h5>
                      <p className="text-sm text-muted-foreground">
                        Make it clear how the question will be resolved. What source will
                        be used? What counts as success?
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Choose Appropriate Timeframes</h5>
                      <p className="text-sm text-muted-foreground">
                        Near-term forecasts (weeks to months) tend to be more accurate than
                        long-term ones (years).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Consider Base Rates</h5>
                      <p className="text-sm text-muted-foreground">
                        Think about how often similar events have occurred historically.
                        This helps calibrate expectations.
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-primary" />
                  Limitations to Know
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Not Crystal Balls</h5>
                      <p className="text-sm text-muted-foreground">
                        ORACLE provides probability estimates, not certain predictions.
                        Even high-probability events can fail to occur.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Knowledge Cutoffs</h5>
                      <p className="text-sm text-muted-foreground">
                        While ORACLE uses web research, it may not have access to the very
                        latest developments or private information.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Unprecedented Events</h5>
                      <p className="text-sm text-muted-foreground">
                        Truly novel situations without historical precedent are inherently
                        harder to forecast accurately.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
                    <div>
                      <h5 className="font-medium">Human Decisions</h5>
                      <p className="text-sm text-muted-foreground">
                        Events that depend heavily on individual human decisions (e.g.,
                        election results, policy changes) have inherent unpredictability.
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Model Selection Guide</CardTitle>
                <CardDescription>
                  Choose the right model for your use case
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="p-3 rounded-lg border">
                    <div className="flex items-center justify-between mb-1">
                      <h5 className="font-medium">Claude 3.5 Sonnet</h5>
                      <Badge>Recommended</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Best balance of quality and speed. Excellent reasoning and nuanced analysis.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg border">
                    <div className="flex items-center justify-between mb-1">
                      <h5 className="font-medium">GPT-4o</h5>
                      <Badge variant="outline">Premium</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      OpenAI&apos;s latest model. Strong analytical capabilities and broad knowledge.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg border">
                    <div className="flex items-center justify-between mb-1">
                      <h5 className="font-medium">DeepSeek</h5>
                      <Badge variant="secondary">Budget</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Cost-effective option for simpler forecasts. Good for testing questions.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </motion.div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Layers,
  Split,
  Users,
  Swords,
  AlertTriangle,
  Target,
  BookOpen,
  ExternalLink,
  ChevronRight,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const layers = [
  {
    number: 1,
    name: "Question Decomposition",
    icon: Split,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    description: "Breaks complex questions into analyzable components using Fermi estimation principles.",
    details: [
      "Identifies up to 5 key sub-questions that influence the main question",
      "Performs real-time web research (up to 24 searches) to gather evidence",
      "Extracts base rates and historical precedents",
      "Categorizes factors into supporting, opposing, and neutral evidence",
      "Limits to 4 factors per category to maintain focus",
    ],
    metrics: {
      "Max Sub-questions": "5",
      "Max Research Searches": "24",
      "Research Rounds": "4",
      "Batch Size": "6 parallel",
    },
  },
  {
    number: 2,
    name: "Swarm Estimation",
    icon: Users,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
    description: "Eight diverse AI agents independently estimate probabilities from different perspectives.",
    details: [
      "8 specialized agents with distinct personas (Analyst, Skeptic, Historian, etc.)",
      "Each agent provides independent probability estimate with reasoning",
      "Agents do not see each other's estimates (blind estimation)",
      "Estimates are aggregated using trimmed mean (removing outliers)",
      "Initial confidence intervals calculated from estimate distribution",
    ],
    metrics: {
      "Agent Count": "8",
      "Aggregation Method": "Trimmed Mean",
      "Outlier Removal": "Top/Bottom 12.5%",
      "Min Valid Estimates": "5",
    },
  },
  {
    number: 3,
    name: "Adversarial Debate",
    icon: Swords,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
    description: "Agents engage in structured debate to stress-test estimates and identify blind spots.",
    details: [
      "Round 1: Steel-manning - agents argue for the opposing position",
      "Round 2: Direct rebuttals between optimistic and pessimistic agents",
      "Round 3: Convergence - agents update estimates based on debate",
      "Identifies points of consensus and persistent disagreement",
      "Tracks reasoning quality and argument strength",
    ],
    metrics: {
      "Debate Rounds": "3",
      "Agents per Round": "5 (parallel)",
      "Min Successful Agents": "3",
      "Convergence Threshold": "< 15% spread",
    },
  },
  {
    number: 4,
    name: "Black Swan Detection",
    icon: AlertTriangle,
    color: "text-orange-500",
    bgColor: "bg-orange-500/10",
    description: "Identifies low-probability, high-impact scenarios that could dramatically shift outcomes.",
    details: [
      "Extensive research (up to 40 searches) for tail risks",
      "Categorizes risks: technological, geopolitical, economic, environmental, social",
      "Estimates impact magnitude if each scenario occurs",
      "Calculates tail risk adjustment to final probability",
      "Generates human-readable warnings for significant risks",
    ],
    metrics: {
      "Max Research Searches": "40",
      "Research Rounds": "5",
      "Batch Size": "8 parallel",
      "Risk Categories": "5",
    },
  },
  {
    number: 5,
    name: "Meta-Calibration",
    icon: Target,
    color: "text-red-500",
    bgColor: "bg-red-500/10",
    description: "Final adjustments to ensure well-calibrated probability outputs.",
    details: [
      "Temperature scaling adjusts for systematic over/under confidence",
      "Extremization pushes probabilities toward 0% or 100% when warranted",
      "Final confidence interval refinement based on all previous layers",
      "Synthesizes reasoning narrative for human consumption",
      "Quality scores assigned to each layer's contribution",
    ],
    metrics: {
      "Temperature Range": "0.8 - 1.2",
      "CI Coverage Target": "90%",
      "Extremization Factor": "1.0 - 1.5",
      "Quality Score Range": "0 - 10",
    },
  },
];

const references = [
  {
    title: "Forecasting Research",
    items: [
      { name: "Good Judgment Project", url: "https://goodjudgment.com" },
      { name: "Tetlock's Superforecasting", url: "https://en.wikipedia.org/wiki/Superforecasting" },
      { name: "Metaculus Calibration", url: "https://www.metaculus.com" },
    ],
  },
  {
    title: "Multi-Agent Systems",
    items: [
      { name: "Debate (Irving et al., 2018)", url: "https://arxiv.org/abs/1805.00899" },
      { name: "Constitutional AI", url: "https://arxiv.org/abs/2212.08073" },
      { name: "Wisdom of Crowds", url: "https://en.wikipedia.org/wiki/The_Wisdom_of_Crowds" },
    ],
  },
  {
    title: "Calibration Methods",
    items: [
      { name: "Temperature Scaling", url: "https://arxiv.org/abs/1706.04599" },
      { name: "Platt Scaling", url: "https://en.wikipedia.org/wiki/Platt_scaling" },
      { name: "Isotonic Regression", url: "https://scikit-learn.org/stable/modules/isotonic.html" },
    ],
  },
];

export default function MethodologyPage() {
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
          <h1 className="text-3xl font-bold tracking-tight">Methodology</h1>
          <p className="mt-2 text-muted-foreground">
            Technical documentation of the ORACLE forecasting pipeline and its research foundations.
          </p>
        </div>

        {/* System Overview */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              System Architecture Overview
            </CardTitle>
            <CardDescription>
              ORACLE processes forecasting questions through a 5-layer pipeline designed for accuracy and calibration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="py-2 px-3 text-left font-medium">Layer</th>
                    <th className="py-2 px-3 text-left font-medium">Name</th>
                    <th className="py-2 px-3 text-left font-medium">Purpose</th>
                    <th className="py-2 px-3 text-left font-medium">Output</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <td className="py-2 px-3"><Badge>1</Badge></td>
                    <td className="py-2 px-3 font-medium">Decomposition</td>
                    <td className="py-2 px-3 text-muted-foreground">Break down & research</td>
                    <td className="py-2 px-3 text-muted-foreground">Sub-questions, evidence</td>
                  </tr>
                  <tr className="border-b">
                    <td className="py-2 px-3"><Badge>2</Badge></td>
                    <td className="py-2 px-3 font-medium">Swarm</td>
                    <td className="py-2 px-3 text-muted-foreground">Independent estimates</td>
                    <td className="py-2 px-3 text-muted-foreground">8 probability estimates</td>
                  </tr>
                  <tr className="border-b">
                    <td className="py-2 px-3"><Badge>3</Badge></td>
                    <td className="py-2 px-3 font-medium">Debate</td>
                    <td className="py-2 px-3 text-muted-foreground">Stress-test reasoning</td>
                    <td className="py-2 px-3 text-muted-foreground">Refined estimate, consensus</td>
                  </tr>
                  <tr className="border-b">
                    <td className="py-2 px-3"><Badge>4</Badge></td>
                    <td className="py-2 px-3 font-medium">Black Swan</td>
                    <td className="py-2 px-3 text-muted-foreground">Tail risk analysis</td>
                    <td className="py-2 px-3 text-muted-foreground">Risk warnings, adjustments</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3"><Badge>5</Badge></td>
                    <td className="py-2 px-3 font-medium">Calibration</td>
                    <td className="py-2 px-3 text-muted-foreground">Final adjustments</td>
                    <td className="py-2 px-3 text-muted-foreground">Calibrated probability + CI</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Layer Details */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4">Layer Details</h2>
          <Accordion type="single" collapsible className="space-y-4">
            {layers.map((layer) => {
              const Icon = layer.icon;
              return (
                <AccordionItem
                  key={layer.number}
                  value={`layer-${layer.number}`}
                  className="border rounded-lg px-4"
                >
                  <AccordionTrigger className="hover:no-underline">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${layer.bgColor}`}>
                        <Icon className={`h-5 w-5 ${layer.color}`} />
                      </div>
                      <div className="text-left">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">Layer {layer.number}</Badge>
                          <span className="font-medium">{layer.name}</span>
                        </div>
                        <p className="text-sm text-muted-foreground font-normal mt-1">
                          {layer.description}
                        </p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-4">
                    <div className="space-y-4">
                      <div>
                        <h4 className="font-medium mb-2">Process Details</h4>
                        <ul className="space-y-1">
                          {layer.details.map((detail, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                              <ChevronRight className="h-4 w-4 shrink-0 mt-0.5" />
                              {detail}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h4 className="font-medium mb-2">Configuration</h4>
                        <div className="grid grid-cols-2 gap-2">
                          {Object.entries(layer.metrics).map(([key, value]) => (
                            <div key={key} className="p-2 rounded bg-muted/50 text-sm">
                              <span className="text-muted-foreground">{key}:</span>{" "}
                              <span className="font-mono font-medium">{value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>

        {/* Mathematical Formulas */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Mathematical Formulas</CardTitle>
            <CardDescription>
              Key equations used in probability aggregation and calibration
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <h4 className="font-medium mb-2">Trimmed Mean Aggregation</h4>
              <div className="p-3 rounded bg-muted font-mono text-sm overflow-x-auto">
                P_aggregated = (1/n) * sum(P_i) for i in [0.125n, 0.875n]
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Removes the top and bottom 12.5% of estimates to reduce outlier impact.
              </p>
            </div>

            <div>
              <h4 className="font-medium mb-2">Temperature Scaling</h4>
              <div className="p-3 rounded bg-muted font-mono text-sm overflow-x-auto">
                P_scaled = sigmoid(logit(P) / T)
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Where T is the temperature parameter (T &gt; 1 increases uncertainty, T &lt; 1 decreases it).
              </p>
            </div>

            <div>
              <h4 className="font-medium mb-2">Extremization Factor</h4>
              <div className="p-3 rounded bg-muted font-mono text-sm overflow-x-auto">
                P_extremized = 0.5 + (P - 0.5) * E
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Where E is the extremization factor (E &gt; 1 pushes toward extremes, E &lt; 1 toward 50%).
              </p>
            </div>

            <div>
              <h4 className="font-medium mb-2">Confidence Interval</h4>
              <div className="p-3 rounded bg-muted font-mono text-sm overflow-x-auto">
                CI_90 = [P - 1.645 * SE, P + 1.645 * SE]
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Where SE is the standard error of estimates across agents.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Agent Personas */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Swarm Agent Personas</CardTitle>
            <CardDescription>
              The 8 specialized perspectives that contribute independent estimates
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2">
              {[
                { name: "Base Rate Analyst", focus: "Historical precedents and statistical patterns" },
                { name: "Domain Expert", focus: "Technical knowledge and field-specific insights" },
                { name: "Contrarian Skeptic", focus: "Challenges assumptions and finds weaknesses" },
                { name: "Trend Extrapolator", focus: "Momentum and trajectory analysis" },
                { name: "Risk Assessor", focus: "Downside scenarios and failure modes" },
                { name: "Optimist", focus: "Upside potential and enabling factors" },
                { name: "Systems Thinker", focus: "Interconnections and second-order effects" },
                { name: "Calibrated Forecaster", focus: "Historical accuracy and probability hygiene" },
              ].map((agent) => (
                <div key={agent.name} className="p-3 rounded-lg border">
                  <h5 className="font-medium text-sm">{agent.name}</h5>
                  <p className="text-xs text-muted-foreground mt-1">{agent.focus}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Research References */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Research Foundations
            </CardTitle>
            <CardDescription>
              Academic and practical sources informing ORACLE&apos;s design
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {references.map((section) => (
                <div key={section.title}>
                  <h4 className="font-medium mb-2">{section.title}</h4>
                  <ul className="space-y-2">
                    {section.items.map((item) => (
                      <li key={item.name}>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                        >
                          {item.name}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* API Efficiency */}
        <Card>
          <CardHeader>
            <CardTitle>Performance Characteristics</CardTitle>
            <CardDescription>
              Typical resource usage per forecast
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="p-4 rounded-lg border text-center">
                <div className="text-2xl font-bold text-primary">60-70</div>
                <div className="text-sm text-muted-foreground">Total API Calls</div>
              </div>
              <div className="p-4 rounded-lg border text-center">
                <div className="text-2xl font-bold text-primary">64</div>
                <div className="text-sm text-muted-foreground">Web Searches (max)</div>
              </div>
              <div className="p-4 rounded-lg border text-center">
                <div className="text-2xl font-bold text-primary">3-5 min</div>
                <div className="text-sm text-muted-foreground">Typical Duration</div>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-lg bg-muted/50">
              <h4 className="font-medium text-sm mb-2">Optimization Features</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>- LRU caching for repeated queries (30min TTL for web, 1hr for LLM)</li>
                <li>- Parallel execution of independent operations</li>
                <li>- Layer 3 Round 1 runs 5 agents in parallel (~4x speedup)</li>
                <li>- Exponential backoff with jitter for rate limit handling</li>
                <li>- Graceful degradation if optional layers fail</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

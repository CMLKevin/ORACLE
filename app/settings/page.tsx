"use client";

import { useEffect, useState } from "react";
import {
  Save,
  RotateCcw,
  Key,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/components/ui/use-toast";
import { ModelSelector } from "@/components/settings/model-selector";
import { useSettingsStore } from "@/lib/store";
import { WEB_RESEARCH_MODELS, REASONING_MODELS } from "@/lib/models";

export default function SettingsPage() {
  const { toast } = useToast();
  const [showApiKey, setShowApiKey] = useState(false);
  const [testApiKey, setTestApiKey] = useState("");

  // Get all settings from store
  const {
    defaultWebResearchModel,
    defaultReasoningModel,
    probabilityFormat,
    defaultConfidenceInterval,
    viewDensity,
    customApiKey,
    setDefaultWebResearchModel,
    setDefaultReasoningModel,
    setProbabilityFormat,
    setDefaultConfidenceInterval,
    setViewDensity,
    setCustomApiKey,
    resetToDefaults,
  } = useSettingsStore();

  // Test API connection mutation
  const testConnectionMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/models", {
        method: "GET",
      });
      if (!response.ok) {
        throw new Error("Connection test failed");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Connection Successful",
        description: "API connection is working correctly.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSaveApiKey = () => {
    setCustomApiKey(testApiKey || null);
    toast({
      title: "API Key Saved",
      description: testApiKey
        ? "Your custom API key has been saved."
        : "Custom API key has been removed.",
    });
  };

  const handleResetDefaults = () => {
    resetToDefaults();
    toast({
      title: "Settings Reset",
      description: "All settings have been reset to defaults.",
    });
  };

  // Keep editable field in sync with persisted key to prevent accidental clearing.
  useEffect(() => {
    setTestApiKey(customApiKey || "");
  }, [customApiKey]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="mt-2 text-muted-foreground">
          Configure your model preferences and display options
        </p>
      </div>

      <div className="space-y-6">
        {/* Model Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Default Models</CardTitle>
            <CardDescription>
              Set your preferred models for new forecasts
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ModelSelector
              label="Default Web Research Model"
              description="Used for reference class retrieval and historical research"
              models={WEB_RESEARCH_MODELS}
              value={defaultWebResearchModel}
              onValueChange={setDefaultWebResearchModel}
            />

            <Separator />

            <ModelSelector
              label="Default Reasoning Model"
              description="Used for analysis, debate, and calibration synthesis"
              models={REASONING_MODELS}
              value={defaultReasoningModel}
              onValueChange={setDefaultReasoningModel}
            />
          </CardContent>
        </Card>

        {/* API Key Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              API Configuration
            </CardTitle>
            <CardDescription>
              Optionally use your own OpenRouter API key
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertDescription>
                By default, ORACLE uses a shared API key. You can provide your
                own OpenRouter API key for faster rate limits and to track your
                own usage.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="apiKey">Custom OpenRouter API Key</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="apiKey"
                    type={showApiKey ? "text" : "password"}
                    placeholder="sk-or-v1-..."
                    value={testApiKey}
                    onChange={(e) => setTestApiKey(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowApiKey(!showApiKey)}
                  >
                    {showApiKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <Button onClick={handleSaveApiKey}>
                  <Save className="mr-2 h-4 w-4" />
                  Save
                </Button>
              </div>
              {customApiKey && (
                <p className="text-xs text-muted-foreground">
                  Custom API key is currently set
                </p>
              )}
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Test Connection</p>
                <p className="text-xs text-muted-foreground">
                  Verify your API connection is working
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => testConnectionMutation.mutate()}
                disabled={testConnectionMutation.isPending}
              >
                {testConnectionMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : testConnectionMutation.isSuccess ? (
                  <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" />
                ) : testConnectionMutation.isError ? (
                  <XCircle className="mr-2 h-4 w-4 text-red-500" />
                ) : null}
                Test Connection
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Display Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Display Preferences</CardTitle>
            <CardDescription>
              Customize how forecast results are displayed
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              {/* Probability Format */}
              <div className="space-y-2">
                <Label>Probability Format</Label>
                <Select
                  value={probabilityFormat}
                  onValueChange={(value: "percentage" | "decimal") =>
                    setProbabilityFormat(value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">
                      Percentage (e.g., 67%)
                    </SelectItem>
                    <SelectItem value="decimal">
                      Decimal (e.g., 0.67)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Default Confidence Interval */}
              <div className="space-y-2">
                <Label>Default Confidence Interval</Label>
                <Select
                  value={defaultConfidenceInterval}
                  onValueChange={(value: "50" | "90" | "both") =>
                    setDefaultConfidenceInterval(value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="50">50% CI only</SelectItem>
                    <SelectItem value="90">90% CI only</SelectItem>
                    <SelectItem value="both">Show both</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* View Density */}
            <div className="space-y-2">
              <Label>Results View Density</Label>
              <Select
                value={viewDensity}
                onValueChange={(value: "compact" | "detailed") =>
                  setViewDensity(value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">
                    Compact - Summary view with expandable details
                  </SelectItem>
                  <SelectItem value="detailed">
                    Detailed - Full information displayed by default
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Reset Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Reset Settings</CardTitle>
            <CardDescription>
              Restore all settings to their default values
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={handleResetDefaults}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset to Defaults
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

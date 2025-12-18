"use client";

import { Info } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { ModelConfig } from "@/lib/types";

interface ModelSelectorProps {
  label: string;
  description?: string;
  models: ModelConfig[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
}

export function ModelSelector({
  label,
  description,
  models,
  value,
  onValueChange,
  disabled = false,
}: ModelSelectorProps) {
  const selectedModel = models.find((m) => m.id === value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">{label}</Label>
        {description && (
          <span className="text-xs text-muted-foreground">{description}</span>
        )}
      </div>

      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select a model">
            {selectedModel && (
              <div className="flex items-center gap-2">
                <span>{selectedModel.name}</span>
              </div>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {models.map((model) => (
            <SelectItem key={model.id} value={model.id} className="py-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{model.name}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {model.description}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Selected Model Details */}
      {selectedModel && (
        <div className="rounded-md border bg-muted/30 p-3">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 text-muted-foreground" />
            <div className="space-y-1 text-sm">
              <p className="text-muted-foreground">
                {selectedModel.description}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Badge variant="outline" className="text-xs">
                  {selectedModel.type === "web_research"
                    ? "Web Research"
                    : "Reasoning"}
                </Badge>
                {selectedModel.supportsSystemPrompt ? (
                  <Badge variant="outline" className="text-xs">
                    System Prompts
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-xs opacity-50">
                    No System Prompts
                  </Badge>
                )}
                {selectedModel.supportsReasoning && (
                  <Badge variant="outline" className="text-xs">
                    Reasoning
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

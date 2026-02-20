"use client";

import { useState, useCallback } from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  generateOutcomeId,
  createOtherOutcome,
  type OutcomeDefinitionSchema,
} from "@/lib/validations";

interface OutcomeEditorProps {
  outcomes: OutcomeDefinitionSchema[];
  onChange: (outcomes: OutcomeDefinitionSchema[]) => void;
  maxOutcomes?: number;
  minOutcomes?: number;
  errors?: string[];
}

/**
 * OutcomeEditor - Dynamic editor for multi-outcome forecasting
 *
 * Features:
 * - Add/remove outcome options (2-8 outcomes)
 * - Auto-generates unique IDs from labels
 * - Mandatory "Other/None of above" outcome (auto-managed)
 * - Optional descriptions for each outcome
 * - Explicit reordering controls (order preserved for display)
 */
export function OutcomeEditor({
  outcomes,
  onChange,
  maxOutcomes = 8,
  minOutcomes = 2,
  errors = [],
}: OutcomeEditorProps) {
  const [expandedOutcome, setExpandedOutcome] = useState<string | null>(null);

  // Filter out the "Other" outcome for editing - it's always auto-added
  const editableOutcomes = outcomes.filter((o) => !o.isOther);
  const otherOutcome = outcomes.find((o) => o.isOther);

  // Calculate if we can add more outcomes (reserve 1 slot for "Other")
  const canAddMore = editableOutcomes.length < maxOutcomes - 1;
  const canRemove = editableOutcomes.length > minOutcomes - 1;

  const handleAddOutcome = useCallback(() => {
    if (!canAddMore) return;

    const existingIds = outcomes.map((o) => o.id);
    const newOrder = editableOutcomes.length;
    const newOutcome: OutcomeDefinitionSchema = {
      id: generateOutcomeId(`Option ${newOrder + 1}`, existingIds),
      label: "",
      description: "",
      isOther: false,
      order: newOrder,
    };

    // Insert before the "Other" outcome
    const newOutcomes = [
      ...editableOutcomes,
      newOutcome,
      createOtherOutcome(newOrder + 1),
    ];

    onChange(newOutcomes);
    setExpandedOutcome(newOutcome.id);
  }, [canAddMore, outcomes, editableOutcomes, onChange]);

  const handleRemoveOutcome = useCallback(
    (id: string) => {
      if (!canRemove) return;

      const filtered = editableOutcomes.filter((o) => o.id !== id);
      // Recompute order values
      const reordered = filtered.map((o, idx) => ({ ...o, order: idx }));
      // Add back "Other" at the end
      const newOutcomes = [...reordered, createOtherOutcome(reordered.length)];

      onChange(newOutcomes);
    },
    [canRemove, editableOutcomes, onChange]
  );

  const handleUpdateOutcome = useCallback(
    (id: string, field: "label" | "description", value: string) => {
      const updated = outcomes.map((o) => {
        if (o.id !== id) return o;

        return { ...o, [field]: value };
      });

      onChange(updated);
    },
    [outcomes, onChange]
  );

  const handleMoveOutcome = useCallback(
    (id: string, direction: "up" | "down") => {
      const index = editableOutcomes.findIndex((o) => o.id === id);
      if (index < 0) return;

      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= editableOutcomes.length) return;

      const reordered = [...editableOutcomes];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);

      const withOrder = reordered.map((outcome, idx) => ({
        ...outcome,
        order: idx,
      }));
      onChange([...withOrder, createOtherOutcome(withOrder.length)]);
    },
    [editableOutcomes, onChange]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <Label className="text-sm font-medium">Possible Outcomes</Label>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define {minOutcomes}-{maxOutcomes - 1} specific outcomes (plus "Other")
          </p>
        </div>
        <Badge variant="secondary" className="text-xs">
          {editableOutcomes.length + 1} / {maxOutcomes} outcomes
        </Badge>
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            {errors.map((error, i) => (
              <div key={i}>{error}</div>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Editable Outcomes */}
      <div className="space-y-3">
        {editableOutcomes.map((outcome, index) => (
          <Card
            key={outcome.id}
            className={cn(
              "transition-all duration-200",
              expandedOutcome === outcome.id && "ring-2 ring-primary/20"
            )}
          >
            <CardContent className="p-3">
              <div className="flex items-start gap-2">
                {/* Main content */}
                <div className="flex-1 space-y-2">
                  {/* Label input */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground w-4">
                      {index + 1}.
                    </span>
                    <Input
                      value={outcome.label}
                      onChange={(e) =>
                        handleUpdateOutcome(outcome.id, "label", e.target.value)
                      }
                      onFocus={() => setExpandedOutcome(outcome.id)}
                      placeholder={`Outcome ${index + 1} (e.g., "OpenAI", "Anthropic")`}
                      className={cn(
                        "h-8 text-sm",
                        !outcome.label && "border-amber-300"
                      )}
                    />
                  </div>

                  {/* Description (collapsed unless focused) */}
                  {expandedOutcome === outcome.id && (
                    <Textarea
                      value={outcome.description || ""}
                      onChange={(e) =>
                        handleUpdateOutcome(outcome.id, "description", e.target.value)
                      }
                      placeholder="Optional: Describe when this outcome applies..."
                      className="min-h-[60px] text-xs resize-none"
                      rows={2}
                    />
                  )}
                </div>

                {/* Remove button */}
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => handleMoveOutcome(outcome.id, "up")}
                    disabled={index === 0}
                    title="Move up"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => handleMoveOutcome(outcome.id, "down")}
                    disabled={index === editableOutcomes.length - 1}
                    title="Move down"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8",
                      !canRemove && "opacity-30 cursor-not-allowed"
                    )}
                    onClick={() => handleRemoveOutcome(outcome.id)}
                    disabled={!canRemove}
                    title="Remove outcome"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {/* "Other" outcome - always shown, not editable */}
        {otherOutcome && (
          <Card className="bg-muted/30 border-dashed">
            <CardContent className="p-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground w-6">
                  {editableOutcomes.length + 1}.
                </span>
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">
                    {otherOutcome.label}
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-0.5">
                    {otherOutcome.description || "Catches any outcome not listed above"}
                  </p>
                </div>
                <Badge variant="outline" className="text-xs">
                  Required
                </Badge>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Add Outcome Button */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("w-full", !canAddMore && "opacity-50 cursor-not-allowed")}
        onClick={handleAddOutcome}
        disabled={!canAddMore}
      >
        <Plus className="h-4 w-4 mr-2" />
        Add Outcome
        {!canAddMore && (
          <span className="ml-2 text-xs text-muted-foreground">
            (max {maxOutcomes - 1} + Other)
          </span>
        )}
      </Button>

      {/* Probability Note */}
      <p className="text-xs text-muted-foreground text-center">
        Probabilities must sum to 100%. The "Other" category ensures exhaustive coverage.
      </p>
    </div>
  );
}

/**
 * Creates initial outcomes for a new multi-outcome question
 */
export function createInitialMultiOutcomes(): OutcomeDefinitionSchema[] {
  return [
    { id: "option-1", label: "", description: "", isOther: false, order: 0 },
    { id: "option-2", label: "", description: "", isOther: false, order: 1 },
    createOtherOutcome(2),
  ];
}

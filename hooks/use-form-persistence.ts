"use client";

import { useEffect, useCallback, useRef, useState } from "react";
import { UseFormReturn, FieldValues } from "react-hook-form";

/**
 * Safe localStorage wrapper that handles SSR and disabled localStorage
 */
function safeLocalStorage() {
  const isAvailable =
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined";

  return {
    getItem: (key: string): string | null => {
      if (!isAvailable) return null;
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key: string, value: string): boolean => {
      if (!isAvailable) return false;
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    removeItem: (key: string): boolean => {
      if (!isAvailable) return false;
      try {
        window.localStorage.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

interface UseFormPersistenceOptions<T extends FieldValues> {
  key: string;
  form: UseFormReturn<T>;
  debounceMs?: number;
  exclude?: (keyof T)[];
  onRestore?: (data: Partial<T>) => void;
}

interface UseFormPersistenceReturn {
  hasSavedDraft: boolean;
  lastSavedAt: Date | null;
  clearDraft: () => void;
  saveDraft: () => void;
}

export function useFormPersistence<T extends FieldValues>({
  key,
  form,
  debounceMs = 500,
  exclude = [],
  onRestore,
}: UseFormPersistenceOptions<T>): UseFormPersistenceReturn {
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRestoringRef = useRef(false);

  const storageKey = `form-draft-${key}`;
  const storage = safeLocalStorage();

  // Load saved data on mount
  useEffect(() => {
    try {
      const saved = storage.getItem(storageKey);
      if (saved) {
        const { data, savedAt } = JSON.parse(saved);

        // Filter out excluded fields
        const filteredData = { ...data };
        exclude.forEach((field) => {
          delete filteredData[field as string];
        });

        // Only restore if we have some data
        if (Object.keys(filteredData).length > 0) {
          isRestoringRef.current = true;

          // Reset form with saved values
          form.reset(filteredData, { keepDefaultValues: true });

          setHasSavedDraft(true);
          setLastSavedAt(savedAt ? new Date(savedAt) : null);

          if (onRestore) {
            onRestore(filteredData);
          }

          // Reset the restoring flag after a tick
          setTimeout(() => {
            isRestoringRef.current = false;
          }, 0);
        }
      }
    } catch (error) {
      console.warn("Failed to restore form draft:", error);
    }
  }, [storageKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save data on change (debounced)
  const saveDraft = useCallback(() => {
    if (isRestoringRef.current) return;

    const values = form.getValues();

    // Filter out excluded fields
    const filteredValues = { ...values };
    exclude.forEach((field) => {
      delete filteredValues[field as string];
    });

    // Check if form has any actual content
    const hasContent = Object.values(filteredValues).some((value) => {
      if (typeof value === "string") return value.trim().length > 0;
      if (Array.isArray(value)) return value.length > 0;
      return value !== null && value !== undefined;
    });

    if (hasContent) {
      const saveData = {
        data: filteredValues,
        savedAt: new Date().toISOString(),
      };
      const saved = storage.setItem(storageKey, JSON.stringify(saveData));
      if (saved) {
        setHasSavedDraft(true);
        setLastSavedAt(new Date());
      }
    }
  }, [form, storageKey, exclude, storage]);

  // Watch for form changes and save with debounce
  useEffect(() => {
    const subscription = form.watch(() => {
      if (isRestoringRef.current) return;

      // Clear existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      // Set new timeout for debounced save
      // Check isRestoringRef again inside callback to prevent race condition
      timeoutRef.current = setTimeout(() => {
        if (!isRestoringRef.current) {
          saveDraft();
        }
      }, debounceMs);
    });

    return () => {
      subscription.unsubscribe();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [form, debounceMs, saveDraft]);

  // Clear the draft from storage
  const clearDraft = useCallback(() => {
    storage.removeItem(storageKey);
    setHasSavedDraft(false);
    setLastSavedAt(null);
  }, [storageKey, storage]);

  return {
    hasSavedDraft,
    lastSavedAt,
    clearDraft,
    saveDraft,
  };
}

// Hook to warn before leaving page with unsaved changes
export function useUnsavedChangesWarning(
  isDirty: boolean,
  message: string = "You have unsaved changes. Are you sure you want to leave?"
) {
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = message;
        return message;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, message]);
}

// Format the "last saved" time for display
export function formatLastSaved(date: Date | null): string {
  if (!date) return "";

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);

  if (diffSecs < 10) return "Just now";
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffMins < 60) return `${diffMins}m ago`;

  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default useFormPersistence;

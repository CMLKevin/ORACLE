import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_WEB_RESEARCH_MODEL, DEFAULT_REASONING_MODEL } from "./models";

interface UserSettingsState {
  defaultWebResearchModel: string;
  defaultReasoningModel: string;
  probabilityFormat: "percentage" | "decimal";
  defaultConfidenceInterval: "50" | "90" | "both";
  viewDensity: "compact" | "detailed";
  customApiKey: string | null;
  setDefaultWebResearchModel: (model: string) => void;
  setDefaultReasoningModel: (model: string) => void;
  setProbabilityFormat: (format: "percentage" | "decimal") => void;
  setDefaultConfidenceInterval: (interval: "50" | "90" | "both") => void;
  setViewDensity: (density: "compact" | "detailed") => void;
  setCustomApiKey: (key: string | null) => void;
  resetToDefaults: () => void;
}

const defaultSettings = {
  defaultWebResearchModel: DEFAULT_WEB_RESEARCH_MODEL,
  defaultReasoningModel: DEFAULT_REASONING_MODEL,
  probabilityFormat: "percentage" as const,
  defaultConfidenceInterval: "90" as const,
  viewDensity: "detailed" as const,
  customApiKey: null,
};

export const useSettingsStore = create<UserSettingsState>()(
  persist(
    (set) => ({
      ...defaultSettings,
      setDefaultWebResearchModel: (model) => set({ defaultWebResearchModel: model }),
      setDefaultReasoningModel: (model) => set({ defaultReasoningModel: model }),
      setProbabilityFormat: (format) => set({ probabilityFormat: format }),
      setDefaultConfidenceInterval: (interval) => set({ defaultConfidenceInterval: interval }),
      setViewDensity: (density) => set({ viewDensity: density }),
      setCustomApiKey: (key) => set({ customApiKey: key }),
      resetToDefaults: () => set(defaultSettings),
    }),
    {
      name: "oracle-settings",
      partialize: (state) => ({
        defaultWebResearchModel: state.defaultWebResearchModel,
        defaultReasoningModel: state.defaultReasoningModel,
        probabilityFormat: state.probabilityFormat,
        defaultConfidenceInterval: state.defaultConfidenceInterval,
        viewDensity: state.viewDensity,
        customApiKey: state.customApiKey,
      }),
    }
  )
);

interface ForecastFormState {
  statusQuo: string;
  resolutionConditions: string;
  webResearchModel: string;
  reasoningModel: string;
  isSubmitting: boolean;
  currentForecastId: string | null;
  setStatusQuo: (value: string) => void;
  setResolutionConditions: (value: string) => void;
  setWebResearchModel: (model: string) => void;
  setReasoningModel: (model: string) => void;
  setIsSubmitting: (value: boolean) => void;
  setCurrentForecastId: (id: string | null) => void;
  resetForm: () => void;
}

export const useForecastFormStore = create<ForecastFormState>()((set) => ({
  statusQuo: "",
  resolutionConditions: "",
  webResearchModel: DEFAULT_WEB_RESEARCH_MODEL,
  reasoningModel: DEFAULT_REASONING_MODEL,
  isSubmitting: false,
  currentForecastId: null,
  setStatusQuo: (value) => set({ statusQuo: value }),
  setResolutionConditions: (value) => set({ resolutionConditions: value }),
  setWebResearchModel: (model) => set({ webResearchModel: model }),
  setReasoningModel: (model) => set({ reasoningModel: model }),
  setIsSubmitting: (value) => set({ isSubmitting: value }),
  setCurrentForecastId: (id) => set({ currentForecastId: id }),
  resetForm: () => set({ statusQuo: "", resolutionConditions: "", isSubmitting: false, currentForecastId: null }),
}));

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type QualityMode = "draft" | "final";

interface QualityModeState {
  mode: QualityMode;
  setMode: (mode: QualityMode) => void;
}

export const useQualityModeStore = create<QualityModeState>()(
  persist(
    (set) => ({
      mode: "draft",
      setMode: (mode) => set({ mode }),
    }),
    {
      name: "zam-quality-mode",
      version: 1,
    }
  )
);

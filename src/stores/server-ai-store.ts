"use client";

import { create } from "zustand";

export interface ServerProviderOverviewItem {
  provider: "gemini" | "groq" | "openai";
  label: string;
  configured: boolean;
  maskedHint: string;
  defaultTextModel: string;
  defaultImageModel: string | null;
  supportedTasks: string[];
  lastCheck: {
    provider: "gemini" | "groq" | "openai";
    configured: boolean;
    connectionVerified: boolean;
    textVerified: boolean;
    imageVerified: boolean;
    selectedModel: string;
    availableModelsSample: string[];
    checkedAt: string;
    error?: string;
  } | null;
}

interface ServerAIState {
  loaded: boolean;
  providers: ServerProviderOverviewItem[];
  capabilities: { text: boolean; image: boolean };
  fetchStatus: () => Promise<void>;
  setFromResponse: (payload: {
    providers: ServerProviderOverviewItem[];
    capabilities?: { text: boolean; image: boolean };
  }) => void;
}

export const useServerAIStore = create<ServerAIState>((set, get) => ({
  loaded: false,
  providers: [],
  capabilities: { text: false, image: false },

  fetchStatus: async () => {
    try {
      const res = await fetch("/api/ai/status", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        providers?: ServerProviderOverviewItem[];
        capabilities?: { text: boolean; image: boolean };
      };
      set({
        loaded: true,
        providers: json.providers || [],
        capabilities: json.capabilities || {
          text: Boolean(json.providers?.some((p) => p.configured)),
          image: Boolean(
            json.providers?.some(
              (p) => p.configured && (p.provider === "gemini" || p.provider === "openai")
            )
          ),
        },
      });
    } catch {
      if (!get().loaded) set({ loaded: true });
    }
  },

  setFromResponse: (payload) => {
    set({
      loaded: true,
      providers: payload.providers,
      capabilities: payload.capabilities || {
        text: payload.providers.some((p) => p.configured),
        image: payload.providers.some(
          (p) => p.configured && (p.provider === "gemini" || p.provider === "openai")
        ),
      },
    });
  },
}));

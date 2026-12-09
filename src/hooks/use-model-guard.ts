"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useModelStore } from "@/stores/model-store";
import { useServerAIStore } from "@/stores/server-ai-store";
import { toast } from "sonner";
import type { Capability } from "@/stores/model-store";

const messageKeys: Record<Capability, string> = {
  text: "notConfiguredText",
  image: "notConfiguredImage",
  video: "notConfiguredVideo",
};

/**
 * Returns a guard() function for the given model capability.
 * Passes immediately when either server-side API keys (.env.local) or browser-local
 * model configs are available, eliminating false blocks in fresh browsers.
 */
export function useModelGuard(capability: Capability): () => boolean {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("settings");
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const serverLoaded = useServerAIStore((s) => s.loaded);
  const serverCaps = useServerAIStore((s) => s.capabilities);
  const fetchServerStatus = useServerAIStore((s) => s.fetchStatus);

  useEffect(() => {
    if (!serverLoaded) {
      void fetchServerStatus();
    }
  }, [serverLoaded, fetchServerStatus]);

  return useCallback((): boolean => {
    if (capability === "text" && (serverCaps.text || !serverLoaded)) {
      return true;
    }
    if (capability === "image" && (serverCaps.image || !serverLoaded)) {
      return true;
    }

    if (!useModelStore.persist.hasHydrated()) {
      return true;
    }

    const config = getModelConfig();
    if (config[capability] === null) {
      toast.warning(t(messageKeys[capability]), {
        action: {
          label: t("goSettings"),
          onClick: () => router.push(`/${locale}/settings`),
        },
      });
      return false;
    }

    return true;
  }, [capability, getModelConfig, locale, router, serverCaps, serverLoaded, t]);
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { useServerAIStore, type ServerProviderOverviewItem } from "@/stores/server-ai-store";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  Sparkles,
  Type,
} from "lucide-react";

export function ProviderHealthCards() {
  const setFromResponse = useServerAIStore((s) => s.setFromResponse);
  const [providers, setProviders] = useState<ServerProviderOverviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await apiFetch("/api/ai/status");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load provider status");
      setProviders(data.providers || []);
      setFromResponse(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Status check failed");
    } finally {
      setLoading(false);
    }
  }, [setFromResponse]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runProviderTest(
    provider: ServerProviderOverviewItem["provider"],
    mode: "connection" | "text" | "image"
  ) {
    if (
      mode === "image" &&
      !window.confirm(
        `Run a 1-image smoke test on ${provider.toUpperCase()}? This may consume API image quota.`
      )
    ) {
      return;
    }
    setTesting(`${provider}:${mode}`);
    setLoadError(null);
    try {
      const response = await apiFetch("/api/ai/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, mode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Provider test failed");
      setProviders(data.providers || []);
      setFromResponse(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Provider test failed");
    } finally {
      setTesting(null);
    }
  }

  return (
    <section className="rounded-2xl border border-[--border-subtle] bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-[--text-muted]">
            <Server className="h-3.5 w-3.5" /> Unified Server AI Orchestration (Gemini · Groq · OpenAI)
          </h3>
          <p className="mt-1 text-xs text-[--text-muted]">
            Credentials are stored strictly server-side in <code>.env.local</code> and never sent to browser storage. Test Connection checks model listing without spending credits; Test Text sends a tiny 1-word prompt.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {loadError && (
        <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-3.5 w-3.5" /> {loadError}
        </p>
      )}

      {loading && providers.length === 0 ? (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="h-52 animate-pulse rounded-2xl bg-[#F2F4F7]" />
          <div className="h-52 animate-pulse rounded-2xl bg-[#F2F4F7]" />
          <div className="h-52 animate-pulse rounded-2xl bg-[#F2F4F7]" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {providers.map((provider) => {
            const chk = provider.lastCheck;
            return (
              <article
                key={provider.provider}
                className="flex flex-col justify-between rounded-xl border border-[--border-subtle] p-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[--text-primary]">{provider.label}</p>
                      <p className="mt-0.5 text-[10px] text-[--text-muted]">
                        {provider.maskedHint}
                      </p>
                    </div>
                    {provider.configured ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <KeyRound className="h-4 w-4 text-amber-600" />
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1 rounded-lg bg-[--surface] p-2 text-[10px] text-[--text-secondary]">
                    <p>
                      <strong>Text:</strong> {provider.defaultTextModel}
                    </p>
                    <p>
                      <strong>Image:</strong>{" "}
                      {provider.defaultImageModel ? provider.defaultImageModel : "Text-only provider"}
                    </p>
                  </div>

                  <p className="mt-2 text-[10px] leading-relaxed text-[--text-muted]">
                    {provider.supportedTasks.slice(0, 3).join(" · ")}
                  </p>

                  {/* Independent Verification Badges */}
                  <div className="mt-2.5 flex flex-wrap gap-1 text-[10px]">
                    <StatusPill label="Connection" ok={chk?.connectionVerified} />
                    <StatusPill label="Text" ok={chk?.textVerified} />
                    {provider.provider !== "groq" && (
                      <StatusPill label="Image" ok={chk?.imageVerified} />
                    )}
                  </div>

                  {chk?.error && (
                    <p className="mt-2 rounded bg-red-50 px-2 py-1 text-[10px] leading-snug text-red-700">
                      {chk.error}
                    </p>
                  )}
                </div>

                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[--border-subtle] pt-3">
                  <Button
                    className="flex-1 text-[11px] rounded-xl"
                    size="sm"
                    variant="outline"
                    disabled={!provider.configured || testing !== null}
                    onClick={() => void runProviderTest(provider.provider, "connection")}
                  >
                    {testing === `${provider.provider}:connection` && (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    )}
                    Test Conn
                  </Button>
                  <Button
                    className="flex-1 text-[11px] rounded-xl"
                    size="sm"
                    variant="outline"
                    disabled={!provider.configured || testing !== null}
                    onClick={() => void runProviderTest(provider.provider, "text")}
                  >
                    {testing === `${provider.provider}:text` ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <Type className="mr-1 h-3 w-3" />
                    )}
                    Test Text
                  </Button>
                  {provider.provider !== "groq" && (
                    <Button
                      className="w-full text-[11px] rounded-xl"
                      size="sm"
                      variant="outline"
                      disabled={!provider.configured || testing !== null}
                      onClick={() => void runProviderTest(provider.provider, "image")}
                    >
                      {testing === `${provider.provider}:image` ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="mr-1 h-3 w-3" />
                      )}
                      Test Image (Quota)
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function StatusPill({ label, ok }: { label: string; ok?: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-semibold ${
        ok === true
          ? "bg-emerald-100 text-emerald-700"
          : ok === false
            ? "bg-slate-100 text-slate-600"
            : "bg-slate-100 text-slate-500"
      }`}
    >
      {label}: {ok ? "Verified" : "Untested"}
    </span>
  );
}

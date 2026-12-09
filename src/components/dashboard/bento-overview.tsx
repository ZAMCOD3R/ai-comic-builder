"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { useServerAIStore, type ServerProviderOverviewItem } from "@/stores/server-ai-store";
import { useQualityModeStore } from "@/stores/quality-mode-store";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Layers,
  Newspaper,
  Settings,
  Sparkles,
  Wand2,
} from "lucide-react";

export interface DashboardProjectSummary {
  id: string;
  title: string;
  status: string;
  creationMode: string | null;
  createdAt: string;
}

export function BentoStatusAndResume({
  projects,
}: {
  projects: DashboardProjectSummary[];
}) {
  const locale = useLocale();
  const { mode, setMode } = useQualityModeStore();
  const setFromResponse = useServerAIStore((s) => s.setFromResponse);
  const [providers, setProviders] = useState<ServerProviderOverviewItem[] | null>(null);

  useEffect(() => {
    let active = true;
    void apiFetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setProviders(data.providers || []);
        setFromResponse(data);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [setFromResponse]);

  const latestProject = projects[0] ?? null;
  const resumeHref = latestProject
    ? latestProject.creationMode === "theory_to_comic"
      ? `/${locale}/project/${latestProject.id}/theory`
      : `/${locale}/project/${latestProject.id}/episodes`
    : null;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
      {/* Continue Creating Bento Card */}
      <article className="bento-card bento-card-interactive p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[--text-muted]">
                Continue Creating
              </p>
              <h2 className="font-display text-base font-bold text-[--text-primary] truncate max-w-[230px]">
                {latestProject ? latestProject.title : "Ready for Issue #1"}
              </h2>
            </div>
          </div>
          {latestProject && (
            <span className="rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-[11px] font-medium text-[--text-secondary]">
              {latestProject.status}
            </span>
          )}
        </div>

        {latestProject && resumeHref ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[--border-subtle] pt-3">
            <div className="flex gap-2">
              <Link
                href={resumeHref}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white transition-transform active:scale-[0.98] hover:opacity-95"
              >
                Resume Studio <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              {latestProject.creationMode === "theory_to_comic" && (
                <Link
                  href={`/${locale}/project/${latestProject.id}/storybook`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[--border-subtle] bg-white px-3 py-2 text-xs font-medium text-[--text-primary] hover:bg-[--surface]"
                >
                  <Newspaper className="h-3.5 w-3.5 text-primary" />
                  Storybook
                </Link>
              )}
            </div>
            <span className="text-[11px] text-[--text-muted]">
              {projects.length} total project{projects.length === 1 ? "" : "s"}
            </span>
          </div>
        ) : (
          <p className="text-xs text-[--text-secondary]">
            Enter a 3-line comic idea on the left to generate your first story, characters, and illustrated PDF.
          </p>
        )}
      </article>

      {/* AI Orchestration + Credit Mode Bento Card */}
      <article className="bento-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[--text-muted]">
                AI Providers
              </p>
              <p className="text-xs font-semibold text-[--text-primary]">
                Gemini · Groq · OpenAI
              </p>
            </div>
          </div>
          <Link
            href={`/${locale}/settings`}
            className="inline-flex items-center gap-1 rounded-xl border border-[--border-subtle] px-2.5 py-1.5 text-[11px] font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
          >
            <Settings className="h-3 w-3" /> Configure
          </Link>
        </div>

        {!providers ? (
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-10 rounded-xl" />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {providers.map((p) => (
              <div
                key={p.provider}
                className="rounded-xl border border-[--border-subtle] bg-[#F7F8FA] px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold capitalize text-[--text-primary]">
                    {p.provider}
                  </span>
                  <CheckCircle2
                    className={`h-3 w-3 ${
                      p.configured ? "text-emerald-600" : "text-[--text-muted]"
                    }`}
                  />
                </div>
                <p className="mt-0.5 truncate text-[10px] text-[--text-secondary]">
                  {p.configured ? "Key ready" : "Not set"}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Quality / Credit Saver Mode */}
        <div className="border-t border-[--border-subtle] pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[--text-secondary]">
              <Gauge className="h-3.5 w-3.5 text-primary" />
              Credit Mode
            </span>
            <div className="inline-flex rounded-xl bg-[#F2F4F7] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMode("draft")}
                className={`rounded-lg px-2.5 py-1 transition-all ${
                  mode === "draft"
                    ? "bg-white font-semibold text-[#171717] shadow-xs"
                    : "text-[#667085] hover:text-[#171717]"
                }`}
              >
                Draft Preview
              </button>
              <button
                type="button"
                onClick={() => setMode("final")}
                className={`rounded-lg px-2.5 py-1 transition-all ${
                  mode === "final"
                    ? "bg-white font-semibold text-[#171717] shadow-xs"
                    : "text-[#667085] hover:text-[#171717]"
                }`}
              >
                Final Quality
              </button>
            </div>
          </div>
        </div>

        {/* Quick Shortcuts */}
        <div className="flex flex-wrap gap-1.5 border-t border-[--border-subtle] pt-3">
          <Link
            href={`/${locale}/settings/prompts`}
            className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8FA] px-2.5 py-1.5 text-[11px] font-medium text-[--text-secondary] hover:bg-[#EAECEF] hover:text-[#171717]"
          >
            <Wand2 className="h-3 w-3" /> Prompt Library
          </Link>
          {latestProject && (
            <Link
              href={`/${locale}/project/${latestProject.id}/comics`}
              className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8FA] px-2.5 py-1.5 text-[11px] font-medium text-[--text-secondary] hover:bg-[#EAECEF] hover:text-[#171717]"
            >
              <Layers className="h-3 w-3" /> Latest Comic Studio
            </Link>
          )}
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8FA] px-2.5 py-1.5 text-[11px] text-[--text-muted]">
            <Sparkles className="h-3 w-3 text-primary" />
            <BookOpen className="h-3 w-3" /> {projects.length} saved
          </span>
        </div>
      </article>
    </div>
  );
}

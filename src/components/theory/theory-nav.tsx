"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { cn } from "@/lib/utils";
import {
  Sparkles,
  BookOpen,
  Users,
  CheckCircle2,
  ArrowLeft,
  AlertTriangle,
  Clapperboard,
  Layers,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { WorkflowStatusSummary } from "@/lib/theory/types";

interface TheoryNavProps {
  projectId: string;
  workflow?: WorkflowStatusSummary | null;
}

const SIDEBAR_STORAGE_KEY = "zam-studio-sidebar-collapsed";
const SIDEBAR_EVENT = "zam-sidebar-toggle";

function subscribeSidebar(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(SIDEBAR_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SIDEBAR_EVENT, cb);
  };
}

function getSidebarSnapshot() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function TheoryNav({ projectId, workflow }: TheoryNavProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    () => false
  );

  function toggleCollapsed() {
    try {
      const next = !getSidebarSnapshot();
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // ignore storage failure
    }
  }

  const basePath = `/${locale}/project/${projectId}/theory`;
  const steps = [
    {
      key: "theory",
      label: "Theory & Analysis",
      shortLabel: "Theory",
      href: basePath,
      icon: Sparkles,
      done: Boolean(workflow?.hasTheory && workflow?.hasAnalysis),
    },
    {
      key: "story",
      label: "Story Foundation",
      shortLabel: "Story",
      href: `${basePath}/story`,
      icon: BookOpen,
      done: Boolean(workflow?.hasApprovedStory),
    },
    {
      key: "characters",
      label: "Characters & Sheets",
      shortLabel: "Chars",
      href: `${basePath}/characters`,
      icon: Users,
      done: Boolean(workflow?.readyForComicPlanning),
    },
    {
      key: "comics",
      label: "Comic Studio",
      shortLabel: "Comics",
      href: `/${locale}/project/${projectId}/comics`,
      icon: Layers,
      done: false,
    },
    {
      key: "storybook",
      label: "Editorial Storybook",
      shortLabel: "Book",
      href: `/${locale}/project/${projectId}/storybook`,
      icon: Newspaper,
      done: false,
    },
  ];

  return (
    <>
      <nav
        aria-label="Comic creation pipeline navigation"
        className={cn(
          "hidden shrink-0 border-r border-[--border-subtle] bg-white lg:flex lg:flex-col self-start sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto transition-[width] duration-200 ease-out",
          collapsed ? "w-[72px]" : "w-60"
        )}
      >
        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <div className="flex items-center justify-between gap-1 px-1 pb-1">
            {!collapsed && (
              <Link
                href={`/${locale}`}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Projects</span>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {!collapsed && (
            <p className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[--text-muted]">
              Studio Pipeline
            </p>
          )}

          {steps.map((step, i) => {
            const isActive =
              step.key === "theory"
                ? pathname === basePath
                : pathname.startsWith(step.href);
            const Icon = step.icon;
            return (
              <Link
                key={step.key}
                href={step.href}
                title={step.label}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all",
                  collapsed ? "justify-center px-2" : "",
                  isActive
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-[--text-secondary] hover:bg-[--surface] hover:text-[--text-primary]"
                )}
              >
                {isActive && !collapsed && (
                  <span className="absolute left-1 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary" />
                )}
                <span
                  className={cn(
                    "flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg text-[11px] font-bold transition-colors",
                    step.done
                      ? "bg-emerald-500 text-white"
                      : isActive
                        ? "bg-primary text-white"
                        : "bg-[--surface] text-[--text-secondary]"
                  )}
                >
                  {step.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {!collapsed && (
                  <>
                    <Icon className="h-3.5 w-3.5 flex-shrink-0 opacity-80" />
                    <span className="truncate">{step.label}</span>
                  </>
                )}
              </Link>
            );
          })}

          {workflow && !collapsed && (
            <div className="mt-3 rounded-2xl border border-[--border-subtle] bg-[#F7F8FA] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[--text-primary]">Stage</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    workflow.readyForComicPlanning
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  {workflow.readyForComicPlanning
                    ? "Ready"
                    : workflow.stage.replace(/_/g, " ")}
                </span>
              </div>
              {workflow.characterCount > 0 && (
                <p className="text-[11px] text-[--text-secondary]">
                  Approved: {workflow.approvedCharacterCount} / {workflow.characterCount} chars
                </p>
              )}
              {workflow.readyForComicPlanning && (
                <Link
                  href={`/${locale}/project/${projectId}/storybook`}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  <Newspaper className="h-3.5 w-3.5" />
                  Open Storybook
                </Link>
              )}
              {workflow.staleCharacterCount > 0 && (
                <p className="flex items-center gap-1 text-[11px] text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                  {workflow.staleCharacterCount} need review
                </p>
              )}
            </div>
          )}

          {!collapsed && (
            <details className="mt-auto border-t border-[--border-subtle] pt-3 pb-2">
              <summary className="cursor-pointer px-2 text-[10px] font-semibold uppercase tracking-wider text-[--text-muted]">
                Legacy Video Workflow
              </summary>
              <Link
                href={`/${locale}/project/${projectId}/episodes`}
                className="mt-1.5 flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-[--text-secondary] hover:bg-[--surface] hover:text-[--text-primary]"
              >
                <Clapperboard className="h-3.5 w-3.5" />
                Storyboard / Episodes
              </Link>
            </details>
          )}
        </div>
      </nav>

      {/* Mobile / Tablet bottom tabs */}
      <nav
        aria-label="Mobile workflow navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[--border-subtle] bg-white/95 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-5 py-1.5 px-1">
          {steps.map((step) => {
            const isActive =
              step.key === "theory"
                ? pathname === basePath
                : pathname.startsWith(step.href);
            const Icon = step.icon;
            return (
              <Link
                key={step.key}
                href={step.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors",
                  isActive ? "text-primary font-semibold" : "text-[--text-secondary]"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{step.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

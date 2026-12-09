"use client";

import { useEffect, useState, use } from "react";
import { useProjectStore } from "@/stores/project-store";

import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, Settings, Wand2, Pencil, AlertCircle } from "lucide-react";
import { LogoIcon } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { DemoSessionPill } from "@/components/auth/demo-session-pill";
import { EditProjectDialog } from "@/components/edit-project-dialog";
import { Button } from "@/components/ui/button";

export default function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const routeParams = useParams<{ episodeId?: string }>();
  const episodeId = routeParams?.episodeId;
  const t = useTranslations("common");
  const td = useTranslations("dashboard");
  const locale = useLocale();
  const { project, loading, error, fetchProject } = useProjectStore();
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    fetchProject(id, episodeId);
  }, [id, episodeId, fetchProject]);

  if (error && (!project || project.id !== id)) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[--border-subtle] bg-white p-6 text-center">
          <AlertCircle className="h-6 w-6 text-red-500" />
          <p className="text-sm font-medium text-[--text-primary]">{t("loadFailed")}</p>
          <p className="text-xs text-[--text-muted]">{error}</p>
          <div className="mt-2 flex items-center gap-2">
            <Link href={`/${locale}`}>
              <Button variant="outline" size="sm">{t("back")}</Button>
            </Link>
            <Button size="sm" onClick={() => fetchProject(id, episodeId)}>{t("retry")}</Button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !project) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">{t("loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 flex-shrink-0 items-center justify-between border-b border-[--border-subtle] bg-white/85 backdrop-blur-xl px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={`/${locale}`}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Projects</span>
          </Link>
          <span className="text-xs text-[--text-muted]">/</span>
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <LogoIcon size={14} />
            </div>
            <h1 className="truncate font-display text-sm font-semibold text-[--text-primary]">
              {project.title}
            </h1>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              title={td("editProject")}
              aria-label={td("editProject")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[--text-muted] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={`/${locale}/settings/prompts?scope=project&projectId=${id}`}
            title={t("promptTemplates")}
            aria-label={t("promptTemplates")}
            className="flex h-8 items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Prompts</span>
          </Link>
          <Link
            href={`/${locale}/settings`}
            aria-label="Settings"
            className="flex h-8 items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Settings</span>
          </Link>
          <LanguageSwitcher />
          <DemoSessionPill />
        </div>
      </header>

      {/* Content */}
      {children}

      <EditProjectDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        project={{
          id: project.id,
          title: project.title,
          idea: project.idea,
          worldSetting: project.worldSetting,
        }}
        fetchLatestOnOpen
      />
    </div>
  );
}

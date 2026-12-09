"use client";

import { useEffect, use } from "react";
import { useProjectStore } from "@/stores/project-store";
import { ProjectNav } from "@/components/editor/project-nav";
import { Loader2, AlertCircle } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function EpisodeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; episodeId: string }>;
}) {
  const { id, episodeId } = use(params);
  const t = useTranslations("common");
  const te = useTranslations("episode");
  const locale = useLocale();
  const { project, loading, error, loadedKey, fetchProject } = useProjectStore();
  const expectedKey = `${id}:${episodeId}`;

  useEffect(() => {
    if (loadedKey !== expectedKey && !loading) {
      fetchProject(id, episodeId);
    }
  }, [id, episodeId, expectedKey, loadedKey, loading, fetchProject]);

  if (error && loadedKey !== expectedKey) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[--border-subtle] bg-white p-6 text-center">
          <AlertCircle className="h-6 w-6 text-red-500" />
          <p className="text-sm font-medium text-[--text-primary]">{t("loadFailed")}</p>
          <p className="text-xs text-[--text-muted]">{error}</p>
          <div className="mt-2 flex items-center gap-2">
            <Link href={`/${locale}/project/${id}/episodes`}>
              <Button variant="outline" size="sm">{te("backToList")}</Button>
            </Link>
            <Button size="sm" onClick={() => fetchProject(id, episodeId)}>{t("retry")}</Button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !project || loadedKey !== expectedKey) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="ml-2 text-sm text-[--text-muted]">{t("loading")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1">
      <ProjectNav projectId={id} episodeId={episodeId} />
      <main className="flex-1 bg-[--surface] p-6 pb-24 lg:pb-6 min-w-0">
        {children}
      </main>
    </div>
  );
}

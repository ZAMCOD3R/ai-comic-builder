import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { ProjectCard } from "@/components/project-card";
import { CreateProjectDialog } from "@/components/create-project-dialog";
import { CreateComicWizard } from "@/components/create-comic-wizard";
import { BentoStatusAndResume } from "@/components/dashboard/bento-overview";
import { BookOpen } from "lucide-react";

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const cookieStore = await cookies();
  const userId = cookieStore.get("ai_comic_uid")?.value ?? "";

  const allProjects = userId
    ? await db
        .select()
        .from(projects)
        .where(eq(projects.userId, userId))
        .orderBy(desc(projects.createdAt))
    : [];

  const serializedProjects = allProjects.map((project) => ({
    id: project.id,
    title: project.title,
    status: project.status,
    creationMode: project.creationMode,
    createdAt: project.createdAt.toISOString(),
  }));

  return (
    <div className="mx-auto max-w-[1440px] animate-page-in space-y-8 pb-12">
      {/* Top Apple Bento Grid */}
      <section className="grid gap-5 xl:grid-cols-12 xl:items-start">
        <div className="xl:col-span-7">
          <CreateComicWizard defaultOpen />
        </div>
        <div className="xl:col-span-5">
          <BentoStatusAndResume projects={serializedProjects} />
        </div>
      </section>

      {/* Comic Library / Recent Projects */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
              <BookOpen className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-[--text-primary]">
                {t("title")}
              </h2>
              {allProjects.length > 0 && (
                <p className="text-xs text-[--text-secondary]">
                  {allProjects.length}{" "}
                  {allProjects.length === 1 ? "project" : "projects"} in your studio library
                </p>
              )}
            </div>
          </div>
          <CreateProjectDialog />
        </div>

        {allProjects.length === 0 ? (
          <div className="bento-card flex flex-col items-center justify-center border-dashed py-14">
            <p className="max-w-sm text-center text-sm text-[--text-secondary]">
              {t("noProjects")}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allProjects.map((project) => (
              <ProjectCard
                key={project.id}
                id={project.id}
                title={project.title}
                idea={project.idea}
                worldSetting={project.worldSetting}
                status={project.status}
                creationMode={project.creationMode}
                createdAt={project.createdAt.toISOString()}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

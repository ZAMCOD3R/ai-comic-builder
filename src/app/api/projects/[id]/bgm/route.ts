import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes, projects } from "@/lib/db/schema";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { id as genId } from "@/lib/id";
import {
  isSafeUploadPath,
  validateAudioUpload,
} from "@/lib/upload-validation";
import { probeAudio } from "@/lib/video/ffmpeg";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

async function resolveOwnedTarget(
  projectId: string,
  episodeId: string | undefined,
  userId: string
) {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  if (!project) return null;
  if (!episodeId) return { project, episode: null };

  const [episode] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(
      and(
        eq(episodes.id, episodeId),
        eq(episodes.projectId, projectId)
      )
    )
    .limit(1);
  return episode ? { project, episode } : null;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const formData = await request.formData();
  const file = formData.get("file");
  const episodeIdValue = formData.get("episodeId");
  const episodeId =
    typeof episodeIdValue === "string" && episodeIdValue.trim()
      ? episodeIdValue.trim()
      : undefined;
  const target = await resolveOwnedTarget(projectId, episodeId, userId);
  if (!target) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
  }

  const validation = validateAudioUpload(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const outputDir = path.resolve(uploadDir, "projects", projectId, "audio");
  const outputPath = path.resolve(
    outputDir,
    `${episodeId ? `episode-${episodeId}` : "project"}-${genId()}.${validation.ext}`
  );
  if (!isSafeUploadPath(outputPath, uploadDir)) {
    return NextResponse.json({ error: "Invalid upload path" }, { status: 400 });
  }

  fs.mkdirSync(outputDir, { recursive: true });
  try {
    fs.writeFileSync(outputPath, Buffer.from(await file.arrayBuffer()));
    await probeAudio(outputPath);
    const storedPath = path
      .relative(process.cwd(), outputPath)
      .replace(/\\/g, "/");
    if (episodeId) {
      await db
        .update(episodes)
        .set({ bgmUrl: storedPath, updatedAt: new Date() })
        .where(
          and(
            eq(episodes.id, episodeId),
            eq(episodes.projectId, projectId)
          )
        );
    } else {
      await db
        .update(projects)
        .set({ bgmUrl: storedPath, updatedAt: new Date() })
        .where(eq(projects.id, projectId));
    }
    return NextResponse.json({
      bgmUrl: storedPath,
      scope: episodeId ? "episode" : "project",
    });
  } catch (error) {
    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath);
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Audio upload validation failed",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const episodeId =
    new URL(request.url).searchParams.get("episodeId")?.trim() || undefined;
  const target = await resolveOwnedTarget(projectId, episodeId, userId);
  if (!target) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (episodeId) {
    await db
      .update(episodes)
      .set({ bgmUrl: "", updatedAt: new Date() })
      .where(
        and(
          eq(episodes.id, episodeId),
          eq(episodes.projectId, projectId)
        )
      );
  } else {
    await db
      .update(projects)
      .set({ bgmUrl: "", updatedAt: new Date() })
      .where(eq(projects.id, projectId));
  }
  return new NextResponse(null, { status: 204 });
}

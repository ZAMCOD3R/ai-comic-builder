import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { normalizeLanguage } from "@/lib/language";
import { hasDemoSession, isDemoAuthEnabled } from "@/lib/demo-auth";

function isAuthorized(request: Request) {
  return !isDemoAuthEnabled() || hasDemoSession(request);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Demo session required" }, { status: 401 });
  }
  const userId = getUserIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const allProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt));
  return NextResponse.json(allProjects);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Demo session required" }, { status: 401 });
  }
  const userId = getUserIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json()) as {
    title?: string;
    script?: string;
    creationMode?: string;
    language?: string;
  };
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  const creationMode =
    body.creationMode === "theory_to_comic" ? "theory_to_comic" : "storyboard";
  const language = normalizeLanguage(body.language);
  const id = genId();

  const [project] = await db
    .insert(projects)
    .values({
      id,
      userId,
      title,
      script: body.script || "",
      creationMode,
      language,
      theoryWorkflowStage: "theory",
    })
    .returning();

  return NextResponse.json(project, { status: 201 });
}

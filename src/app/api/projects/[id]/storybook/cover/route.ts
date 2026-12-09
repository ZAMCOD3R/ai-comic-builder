import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters, storybookDocuments, worldBibles } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { isSafeUploadPath, validateImageUpload } from "@/lib/upload-validation";
import { resolveImageProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const bookId = String(formData.get("bookId") || "");
    const file = formData.get("file") as File | null;
    if (!bookId || !file) {
      return NextResponse.json({ error: "bookId and file are required" }, { status: 400 });
    }
    const [book] = await db
      .select()
      .from(storybookDocuments)
      .where(and(eq(storybookDocuments.id, bookId), eq(storybookDocuments.projectId, projectId)));
    if (!book) return NextResponse.json({ error: "Storybook not found" }, { status: 404 });
    const validation = validateImageUpload(file);
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

    const directory = path.resolve(UPLOAD_DIR, "projects", projectId, "storybooks", bookId, "covers");
    fs.mkdirSync(directory, { recursive: true });
    const absolute = path.join(directory, `${genId()}.${validation.ext}`);
    fs.writeFileSync(absolute, Buffer.from(await file.arrayBuffer()));
    const storedPath = path.relative(process.cwd(), absolute).replace(/\\/g, "/");
    await db
      .update(storybookDocuments)
      .set({ coverImageUrl: storedPath, updatedAt: new Date() })
      .where(eq(storybookDocuments.id, bookId));
    return NextResponse.json({ coverImageUrl: storedPath }, { status: 201 });
  }

  // JSON AI cover generation
  const body = (await request.json().catch(() => ({}))) as {
    bookId?: string;
    customPrompt?: string;
    modelConfig?: ModelConfigPayload;
  };
  if (!body.bookId) {
    return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  }

  const [book] = await db
    .select()
    .from(storybookDocuments)
    .where(and(eq(storybookDocuments.id, body.bookId), eq(storybookDocuments.projectId, projectId)));
  if (!book) return NextResponse.json({ error: "Storybook not found" }, { status: 404 });

  const projectChars = await db.select().from(characters).where(eq(characters.projectId, projectId));
  const worlds = await db.select().from(worldBibles).where(eq(worldBibles.projectId, projectId));

  const refs = projectChars
    .map((c) => (c.referenceImage ? path.resolve(c.referenceImage) : ""))
    .filter((p) => p && isSafeUploadPath(p, UPLOAD_DIR) && fs.existsSync(p))
    .slice(0, 3);

  const prompt = (
    body.customPrompt?.trim() ||
    [
      `DRAMATIC COMIC BOOK COVER ILLUSTRATION — PURE ARTWORK ONLY (NO TITLE TEXT, NO LOGOS, NO WORDS).`,
      `Style: ${book.visualStyle}. Theme: ${book.title} — ${book.subtitle}.`,
      worlds[0]
        ? `Environment: ${worlds[0].universeName}, ${worlds[0].architecturalStyle}, ${worlds[0].atmosphere}, lighting ${worlds[0].lighting}.`
        : "",
      projectChars.length > 0
        ? `Featured Characters: ${projectChars
            .slice(0, 3)
            .map((c) => `${c.name} (${c.visualHint || c.description || c.role})`)
            .join("; ")}.`
        : "",
      "Leave balanced upper sky/backdrop negative space for the editorial cover masthead.",
    ]
      .filter(Boolean)
      .join("\n")
  );

  try {
    const outDir = path.resolve(UPLOAD_DIR, "projects", projectId, "storybooks", book.id, "covers");
    fs.mkdirSync(outDir, { recursive: true });
    const provider = resolveImageProvider(body.modelConfig, outDir, "image_generation");
    const generatedPath = await provider.generateImage(prompt, {
      aspectRatio: "3:4",
      referenceImages: refs,
      referenceLabels: projectChars.slice(0, refs.length).map((c) => c.name),
    });
    const abs = path.resolve(generatedPath);
    const storedPath = path.relative(process.cwd(), abs).replace(/\\/g, "/");
    await db
      .update(storybookDocuments)
      .set({ coverImageUrl: storedPath, updatedAt: new Date() })
      .where(eq(storybookDocuments.id, book.id));
    return NextResponse.json({ coverImageUrl: storedPath }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cover generation failed" },
      { status: 422 }
    );
  }
}

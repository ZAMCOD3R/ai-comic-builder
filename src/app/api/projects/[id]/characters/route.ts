import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters, episodeCharacters, episodes } from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const result = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));

  const charIds = result.map((c) => c.id);
  const links =
    charIds.length > 0
      ? await db
          .select({
            characterId: episodeCharacters.characterId,
            episodeId: episodeCharacters.episodeId,
          })
          .from(episodeCharacters)
          .where(inArray(episodeCharacters.characterId, charIds))
      : [];

  const linkedMap = new Map<string, string[]>();
  for (const l of links) {
    const arr = linkedMap.get(l.characterId) || [];
    if (!arr.includes(l.episodeId)) arr.push(l.episodeId);
    linkedMap.set(l.characterId, arr);
  }

  return NextResponse.json(
    result.map((c) => {
      const epIds = [...(linkedMap.get(c.id) || [])];
      if (c.episodeId && !epIds.includes(c.episodeId)) {
        epIds.push(c.episodeId);
      }
      return { ...c, linkedEpisodeIds: epIds };
    })
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    name?: string;
    description?: string;
    visualHint?: string;
    scope?: string;
    episodeId?: string | null;
    heightCm?: number;
    bodyType?: string;
    performanceStyle?: string;
    role?: string;
    universeName?: string;
    faction?: string;
    aliases?: string[];
    bibleJson?: string;
    visualProfileJson?: string;
  };

  const trimmedName = (body.name || "").trim();
  if (!trimmedName) {
    return NextResponse.json({ error: "Character name is required" }, { status: 400 });
  }

  const scope = body.scope === "guest" ? "guest" : "main";
  const episodeId = body.episodeId || null;
  const universeName = (body.universeName || "").trim();

  if (episodeId) {
    const [ep] = await db
      .select({ id: episodes.id })
      .from(episodes)
      .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)));
    if (!ep) {
      return NextResponse.json({ error: "Episode not found" }, { status: 404 });
    }
  }

  // Prevent unintended duplicate character names in the same universe (allow distinct AU counterparts)
  const existingChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));
  const duplicate = existingChars.find(
    (c) =>
      c.name.toLowerCase().trim() === trimmedName.toLowerCase() &&
      (c.universeName || "").toLowerCase().trim() === universeName.toLowerCase()
  );
  if (duplicate) {
    return NextResponse.json(
      { error: `Character "${trimmedName}" already exists in this project`, existing: duplicate },
      { status: 409 }
    );
  }

  const charId = genId();
  const [created] = await db
    .insert(characters)
    .values({
      id: charId,
      projectId,
      name: trimmedName,
      description: (body.description || "").trim(),
      visualHint: (body.visualHint || "").trim(),
      scope,
      episodeId: scope === "guest" ? episodeId : null,
      heightCm: typeof body.heightCm === "number" && body.heightCm >= 0 ? body.heightCm : 0,
      bodyType: (body.bodyType || "average").trim() || "average",
      performanceStyle: (body.performanceStyle || "").trim(),
      role: body.role || "supporting_hero",
      universeName,
      faction: (body.faction || "").trim(),
      aliases: JSON.stringify(Array.isArray(body.aliases) ? body.aliases : []),
      bibleJson: body.bibleJson || "{}",
      bibleVersion: 1,
      visualProfileJson: body.visualProfileJson || "{}",
      approvalStatus: "draft",
    })
    .returning();

  if (episodeId) {
    await db.insert(episodeCharacters).values({
      id: genId(),
      episodeId,
      characterId: charId,
    });
  }

  return NextResponse.json(
    { ...created, linkedEpisodeIds: episodeId ? [episodeId] : [] },
    { status: 201 }
  );
}

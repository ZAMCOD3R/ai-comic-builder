import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRelations, characters } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { composeLegacyDescriptionFromBible } from "@/lib/theory/character-intelligence";
import { buildDefaultCharacterBible, normalizeRole } from "@/lib/theory/validators";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";
import type { CharacterBible } from "@/lib/theory/types";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    action: "merge" | "create_separate" | "skip";
    existingCharacterId?: string;
    linkAsAlternateUniverse?: boolean;
    candidatePayload?: {
      name?: string;
      aliases?: string[];
      universe?: string;
      faction?: string;
      role?: string;
      bible?: Partial<CharacterBible>;
      sourceStoryVersionId?: string;
    };
  };

  if (body.action === "skip") {
    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ ok: true, action: "skip", workflow });
  }

  const payload = body.candidatePayload;
  if (!payload?.name) {
    return NextResponse.json(
      { error: "candidatePayload with character name is required" },
      { status: 400 }
    );
  }

  if (body.action === "merge") {
    if (!body.existingCharacterId) {
      return NextResponse.json(
        { error: "existingCharacterId is required for merge" },
        { status: 400 }
      );
    }
    const [existing] = await db
      .select()
      .from(characters)
      .where(
        and(
          eq(characters.id, body.existingCharacterId),
          eq(characters.projectId, projectId)
        )
      );
    if (!existing) {
      return NextResponse.json({ error: "Existing character not found" }, { status: 404 });
    }

    let currentAliases: string[] = [];
    try {
      currentAliases = JSON.parse(existing.aliases || "[]");
    } catch {}
    const mergedAliases = Array.from(
      new Set([...currentAliases, payload.name, ...(payload.aliases || [])].filter(Boolean))
    );

    // Preserve approved visual references while cleanly updating narrative aliases/story link
    const [updated] = await db
      .update(characters)
      .set({
        aliases: JSON.stringify(mergedAliases),
        sourceStoryVersionId: payload.sourceStoryVersionId || existing.sourceStoryVersionId,
        isStale: 0,
      })
      .where(eq(characters.id, existing.id))
      .returning();

    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ ok: true, action: "merge", character: updated, workflow });
  }

  if (body.action === "create_separate") {
    const role = normalizeRole(payload.role);
    const bible = buildDefaultCharacterBible({
      ...(payload.bible || {}),
      name: payload.name,
      universe: payload.universe || "",
      role,
    });
    const newId = genId();
    const [created] = await db
      .insert(characters)
      .values({
        id: newId,
        projectId,
        name: payload.name.trim(),
        description: composeLegacyDescriptionFromBible(bible),
        visualHint: `${bible.visualIdentity.costumeDescription} ${bible.visualIdentity.colorPalette}`.trim(),
        scope: "main",
        role,
        universeName: payload.universe || "",
        faction: payload.faction || "",
        aliases: JSON.stringify(payload.aliases || []),
        bibleJson: JSON.stringify(bible),
        bibleVersion: 1,
        visualProfileJson: JSON.stringify(bible.visualIdentity),
        approvalStatus: "draft",
        sourceStoryVersionId: payload.sourceStoryVersionId || null,
        isStale: 0,
      })
      .returning();

    if (body.linkAsAlternateUniverse && body.existingCharacterId) {
      await db.insert(characterRelations).values({
        id: genId(),
        projectId,
        characterAId: body.existingCharacterId,
        characterBId: newId,
        relationType: "alternate_universe",
        description: `Alternate-universe counterpart (${payload.universe || "AU"})`,
      });
    }

    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({
      ok: true,
      action: "create_separate",
      character: created,
      workflow,
    });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  characterAssets,
  characterCostumes,
  characterRelations,
  characters,
} from "@/lib/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";
import { getImageModelCapabilities } from "@/lib/ai/model-limits";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const charRows = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));

  const charIds = charRows.map((c) => c.id);
  const assets =
    charIds.length > 0
      ? await db
          .select()
          .from(characterAssets)
          .where(inArray(characterAssets.characterId, charIds))
          .orderBy(characterAssets.viewType, desc(characterAssets.assetVersion))
      : [];

  const costumes =
    charIds.length > 0
      ? await db
          .select()
          .from(characterCostumes)
          .where(inArray(characterCostumes.characterId, charIds))
      : [];

  const relations = await db
    .select()
    .from(characterRelations)
    .where(eq(characterRelations.projectId, projectId));

  const assetsByChar = new Map<string, typeof assets>();
  for (const a of assets) {
    if (!assetsByChar.has(a.characterId)) assetsByChar.set(a.characterId, []);
    assetsByChar.get(a.characterId)!.push(a);
  }

  const costumesByChar = new Map<string, typeof costumes>();
  for (const co of costumes) {
    if (!costumesByChar.has(co.characterId)) costumesByChar.set(co.characterId, []);
    costumesByChar.get(co.characterId)!.push(co);
  }

  const url = new URL(request.url);
  const protocol = url.searchParams.get("protocol");
  const modelId = url.searchParams.get("modelId");
  const imageCapabilities = getImageModelCapabilities(protocol, modelId);

  const workflow = await syncTheoryWorkflowState(projectId);

  return NextResponse.json({
    workflow,
    imageCapabilities,
    relations,
    characters: charRows.map((c) => ({
      ...c,
      assets: assetsByChar.get(c.id) || [],
      costumes: costumesByChar.get(c.id) || [],
    })),
  });
}

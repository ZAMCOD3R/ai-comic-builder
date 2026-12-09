import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { agents } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { sanitizeAgentRow } from "@/lib/mask-secret";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = getUserIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json()) as Partial<{
    name: string;
    category: string;
    appId: string;
    apiKey: string;
    description: string;
  }>;

  const [existing] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.userId, userId)));

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const trimmedApiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";

  await db
    .update(agents)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.category !== undefined && { category: body.category as typeof agents.$inferInsert.category }),
      ...(body.appId !== undefined && { appId: body.appId }),
      ...(trimmedApiKey && { apiKey: trimmedApiKey }),
      ...(body.description !== undefined && { description: body.description }),
      updatedAt: new Date(),
    })
    .where(eq(agents.id, id));

  const [updated] = await db.select().from(agents).where(eq(agents.id, id));
  return NextResponse.json(sanitizeAgentRow(updated));
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = getUserIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [existing] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.userId, userId)));

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await db.delete(agents).where(eq(agents.id, id));
  return NextResponse.json({ ok: true });
}

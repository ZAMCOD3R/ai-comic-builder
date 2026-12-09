import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { hasDemoSession, isDemoAuthEnabled } from "@/lib/demo-auth";

/**
 * Verify that the request's user owns the given project.
 * Returns the project row if owned, otherwise null.
 */
export async function assertProjectOwnership(
  request: Request,
  projectId: string
) {
  if (isDemoAuthEnabled() && !hasDemoSession(request)) return null;
  const userId = getUserIdFromRequest(request);
  if (!userId) return null;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
  return project ?? null;
}

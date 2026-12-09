import { db } from "@/lib/db";
import { promptTemplates, projects } from "@/lib/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { getPromptDefinition, getDefaultSlotContents } from "./registry";

interface ResolveOptions {
  userId: string;
  projectId?: string;
}

async function shouldUseProjectOverrides(projectId?: string): Promise<boolean> {
  if (!projectId) return false;
  const [proj] = await db
    .select({ useProjectPrompts: projects.useProjectPrompts })
    .from(projects)
    .where(eq(projects.id, projectId));
  return proj?.useProjectPrompts === 1;
}

/**
 * Resolve a prompt's system content by merging:
 *   project-level overrides > global overrides > code defaults
 */
export async function resolvePrompt(
  promptKey: string,
  options: ResolveOptions
): Promise<string> {
  const def = getPromptDefinition(promptKey);
  if (!def) {
    throw new Error(`Unknown prompt key: ${promptKey}`);
  }

  const slotContents = getDefaultSlotContents(promptKey) ?? {};

  // Check for full-prompt override first (advanced mode, slotKey = null)
  const fullOverrides = await db
    .select()
    .from(promptTemplates)
    .where(
      and(
        eq(promptTemplates.userId, options.userId),
        eq(promptTemplates.promptKey, promptKey),
        isNull(promptTemplates.slotKey)
      )
    );

  const allowProject = await shouldUseProjectOverrides(options.projectId);

  // Find project-level full override (if enabled), then global
  const projectFull = allowProject
    ? fullOverrides.find(
        (o) => o.scope === "project" && o.projectId === options.projectId
      )
    : undefined;
  const globalFull = fullOverrides.find((o) => o.scope === "global");

  if (allowProject && projectFull) {
    return projectFull.content;
  }
  if (globalFull) {
    return globalFull.content;
  }

  // No full override — resolve slot by slot
  const slotOverrides = await db
    .select()
    .from(promptTemplates)
    .where(
      and(
        eq(promptTemplates.userId, options.userId),
        eq(promptTemplates.promptKey, promptKey)
      )
    );

  for (const slotKey of Object.keys(slotContents)) {
    // Project-level slot override (only when useProjectPrompts === 1)
    if (allowProject && options.projectId) {
      const projectSlot = slotOverrides.find(
        (o) =>
          o.slotKey === slotKey &&
          o.scope === "project" &&
          o.projectId === options.projectId
      );
      if (projectSlot) {
        slotContents[slotKey] = projectSlot.content;
        continue;
      }
    }
    // Global slot override
    const globalSlot = slotOverrides.find(
      (o) => o.slotKey === slotKey && o.scope === "global"
    );
    if (globalSlot) {
      slotContents[slotKey] = globalSlot.content;
    }
  }

  return def.buildFullPrompt(slotContents);
}

/**
 * Resolve slot contents without building the full prompt.
 * Used for prompts that need dynamic parameters (frame, video, etc.)
 */
export async function resolveSlotContents(
  promptKey: string,
  options: ResolveOptions
): Promise<Record<string, string>> {
  const def = getPromptDefinition(promptKey);
  if (!def) {
    throw new Error(`Unknown prompt key: ${promptKey}`);
  }

  const slotContents = getDefaultSlotContents(promptKey) ?? {};
  const allowProject = await shouldUseProjectOverrides(options.projectId);

  const overrides = await db
    .select()
    .from(promptTemplates)
    .where(
      and(
        eq(promptTemplates.userId, options.userId),
        eq(promptTemplates.promptKey, promptKey)
      )
    );

  for (const slotKey of Object.keys(slotContents)) {
    if (allowProject && options.projectId) {
      const projectSlot = overrides.find(
        (o) =>
          o.slotKey === slotKey &&
          o.scope === "project" &&
          o.projectId === options.projectId
      );
      if (projectSlot) {
        slotContents[slotKey] = projectSlot.content;
        continue;
      }
    }
    const globalSlot = overrides.find(
      (o) => o.slotKey === slotKey && o.scope === "global"
    );
    if (globalSlot) {
      slotContents[slotKey] = globalSlot.content;
    }
  }

  return slotContents;
}

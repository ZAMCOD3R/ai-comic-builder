import type { CharacterBible, CharacterRole, CharacterSheetViewType } from "./types";

export const CHARACTER_SHEET_VIEWS: Array<{
  viewType: Exclude<CharacterSheetViewType, "composite_sheet" | "manual_upload">;
  label: string;
  framing: string;
  defaultAspectRatio: string;
}> = [
  {
    viewType: "master_portrait",
    label: "Master Portrait",
    framing: "Head-and-shoulders canonical master portrait facing camera directly",
    defaultAspectRatio: "3:4",
  },
  {
    viewType: "full_body_front",
    label: "Full-Body Front",
    framing: "Full-body head-to-toe front orthogonal turnaround standing pose, full feet clearly visible, pure white background",
    defaultAspectRatio: "3:4",
  },
  {
    viewType: "full_body_side",
    label: "Full-Body Side",
    framing: "Full-body 90-degree side profile turnaround standing pose, full feet visible, pure white background",
    defaultAspectRatio: "3:4",
  },
  {
    viewType: "full_body_back",
    label: "Full-Body Back",
    framing: "Full-body back view turnaround showing rear hair, cape/backpack/costume details, full feet visible, pure white background",
    defaultAspectRatio: "3:4",
  },
  {
    viewType: "three_quarter",
    label: "Three-Quarter View",
    framing: "Full-body or 3/4-length three-quarter angle turn showing dimensional costume silhouette, pure white background",
    defaultAspectRatio: "3:4",
  },
  {
    viewType: "face_closeup",
    label: "Facial Close-Up",
    framing: "Neutral expression close-up facial study highlighting eyes, bone structure, scars/markings, hair line",
    defaultAspectRatio: "1:1",
  },
  {
    viewType: "expression_sheet",
    label: "Expression Sheet",
    framing: "Multi-expression study (determined, angry battle cry, quiet sorrow, wry smile) aligned neatly on clean white background",
    defaultAspectRatio: "16:9",
  },
  {
    viewType: "costume_ref",
    label: "Costume Reference",
    framing: "Detailed costume and equipment callout sheet showing materials, stitching, emblem, belt, and weapons/accessories cleanly separated",
    defaultAspectRatio: "4:3",
  },
  {
    viewType: "action_pose",
    label: "Action Pose",
    framing: "Signature comic-book dynamic action pose preserving exact costume, anatomy, and lighting mood",
    defaultAspectRatio: "3:4",
  },
];

export function buildDefaultCharacterBible(
  input?: Partial<CharacterBible> & {
    name?: string;
    universe?: string;
    role?: CharacterRole;
  }
): CharacterBible {
  return {
    identity: {
      name: input?.identity?.name || input?.name || "",
      alias: input?.identity?.alias || "",
      universe: input?.identity?.universe || input?.universe || "",
      faction: input?.identity?.faction || "",
      role: input?.identity?.role || input?.role || "supporting_hero",
      customRole: input?.identity?.customRole || "",
      approximateAge: input?.identity?.approximateAge || "Unknown",
      biography: input?.identity?.biography || "",
    },
    personality: {
      traits: input?.personality?.traits || [],
      goals: input?.personality?.goals || "",
      motivations: input?.personality?.motivations || "",
      fears: input?.personality?.fears || "",
      strengths: input?.personality?.strengths || "",
      weaknesses: input?.personality?.weaknesses || "",
      emotionalBehavior: input?.personality?.emotionalBehavior || "",
      dialogueStyle: input?.personality?.dialogueStyle || "",
    },
    visualIdentity: {
      faceDescription: input?.visualIdentity?.faceDescription || "",
      hairDetails: input?.visualIdentity?.hairDetails || "",
      eyeDetails: input?.visualIdentity?.eyeDetails || "",
      skinTone: input?.visualIdentity?.skinTone || "",
      bodyProportions: input?.visualIdentity?.bodyProportions || "",
      heightBuild: input?.visualIdentity?.heightBuild || "",
      distinguishingFeatures: input?.visualIdentity?.distinguishingFeatures || "",
      costumeDescription: input?.visualIdentity?.costumeDescription || "",
      costumeMaterials: input?.visualIdentity?.costumeMaterials || "",
      colorPalette: input?.visualIdentity?.colorPalette || "",
      accessories: input?.visualIdentity?.accessories || "",
      weaponsOrTools: input?.visualIdentity?.weaponsOrTools || "",
      artStyle: input?.visualIdentity?.artStyle || "",
    },
    storyInfo: {
      powersAndAbilities: input?.storyInfo?.powersAndAbilities || "",
      limitations: input?.storyInfo?.limitations || "",
      relationshipsSummary: input?.storyInfo?.relationshipsSummary || "",
      personalConflicts: input?.storyInfo?.personalConflicts || "",
      storyArc: input?.storyInfo?.storyArc || "",
      universeDifferences: input?.storyInfo?.universeDifferences || "",
    },
  };
}

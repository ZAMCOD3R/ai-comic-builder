import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default(""),
  title: text("title").notNull(),
  idea: text("idea").default(""),
  script: text("script").default(""),
  outline: text("outline").default(""),
  status: text("status", {
    enum: ["draft", "processing", "completed"],
  })
    .notNull()
    .default("draft"),
  finalVideoUrl: text("final_video_url"),
  generationMode: text('generation_mode', { enum: ['keyframe', 'reference'] }).notNull().default('keyframe'),
  creationMode: text('creation_mode', { enum: ['storyboard', 'theory_to_comic'] }).notNull().default('storyboard'),
  theoryWorkflowStage: text('theory_workflow_stage', {
    enum: [
      'theory',
      'analysis',
      'story_draft',
      'story_approved',
      'character_bible',
      'character_sheets',
      'ready_for_comic_planning',
    ],
  }).notNull().default('theory'),
  approvedStoryVersionId: text("approved_story_version_id"),
  useProjectPrompts: integer("use_project_prompts").notNull().default(0),
  colorPalette: text("color_palette").default(""),
  worldSetting: text("world_setting").default(""),
  language: text("language").notNull().default("en"),
  targetDuration: integer("target_duration").default(0),
  bgmUrl: text("bgm_url").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const episodes = sqliteTable("episodes", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  sequence: integer("sequence").notNull(),
  idea: text("idea").default(""),
  script: text("script").default(""),
  outline: text("outline").default(""),
  status: text("status", {
    enum: ["draft", "processing", "completed"],
  })
    .notNull()
    .default("draft"),
  generationMode: text("generation_mode", { enum: ["keyframe", "reference"] })
    .notNull()
    .default("keyframe"),
  description: text("description").default(""),
  keywords: text("keywords").default(""),
  scriptHash: text("script_hash").default(""),
  colorPalette: text("color_palette").default(""),
  targetDuration: integer("target_duration").default(0),
  bgmUrl: text("bgm_url").default(""),
  finalVideoUrl: text("final_video_url"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const characters = sqliteTable("characters", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").default(""),
  visualHint: text("visual_hint").default(""),
  referenceImage: text("reference_image"),
  referenceImageHistory: text("reference_image_history").default("[]"),
  scope: text("scope", { enum: ["main", "guest"] }).notNull().default("main"),
  performanceStyle: text("performance_style").default(""),
  heightCm: integer("height_cm").default(0),
  bodyType: text("body_type").default("average"),
  role: text("role").default("supporting_hero"),
  universeName: text("universe_name").default(""),
  faction: text("faction").default(""),
  aliases: text("aliases").default("[]"),
  bibleJson: text("bible_json").default("{}"),
  bibleVersion: integer("bible_version").notNull().default(1),
  visualProfileJson: text("visual_profile_json").default("{}"),
  approvalStatus: text("approval_status", {
    enum: [
      "not_started",
      "draft",
      "generating",
      "ready_for_review",
      "approved",
      "revision_needed",
      "failed",
    ],
  })
    .notNull()
    .default("not_started"),
  approvedAssetId: text("approved_asset_id"),
  sourceStoryVersionId: text("source_story_version_id"),
  approvedAt: integer("approved_at", { mode: "timestamp" }),
  isStale: integer("is_stale").notNull().default(0),
  episodeId: text("episode_id").references(() => episodes.id, {
    onDelete: "cascade",
  }),
});

export const episodeCharacters = sqliteTable("episode_characters", {
  id: text("id").primaryKey(),
  episodeId: text("episode_id")
    .notNull()
    .references(() => episodes.id, { onDelete: "cascade" }),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
});

export const storyboardVersions = sqliteTable("storyboard_versions", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  versionNum: integer("version_num").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  episodeId: text("episode_id").references(() => episodes.id, {
    onDelete: "cascade",
  }),
});

export const scenes = sqliteTable("scenes", {
  id: text("id").primaryKey(),
  episodeId: text("episode_id")
    .notNull()
    .references(() => episodes.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  description: text("description").default(""),
  lighting: text("lighting").default(""),
  colorPalette: text("color_palette").default(""),
  sequence: integer("sequence").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Unified per-shot asset table.
 * One row = one generated artifact (image prompt+file, or video file) bound
 * to a specific shot via shot_id. The `type` column discriminates which
 * generation mode it belongs to:
 *   - 'first_frame' / 'last_frame'  → keyframe mode image assets
 *   - 'reference'                   → reference mode image assets
 *   - 'keyframe_video'              → keyframe mode video output
 *   - 'reference_video'             → reference mode video output
 *
 * Versioning: regenerating the same asset inserts a new row with
 * (asset_version + 1, is_active=1) and flips the previous active row to
 * is_active=0. Active row = "current"; older rows = history.
 *
 * Two modes coexist freely on the same shot — they live in different rows
 * with different `type` values and never collide.
 */
export const shotAssets = sqliteTable("shot_assets", {
  id: text("id").primaryKey(),
  shotId: text("shot_id")
    .notNull()
    .references(() => shots.id, { onDelete: "cascade" }),
  type: text("type", {
    enum: [
      "first_frame",
      "last_frame",
      "reference",
      "keyframe_video",
      "reference_video",
    ],
  }).notNull(),
  sequenceInType: integer("sequence_in_type").notNull().default(0),
  assetVersion: integer("asset_version").notNull().default(1),
  isActive: integer("is_active").notNull().default(1),
  prompt: text("prompt").notNull().default(""),
  fileUrl: text("file_url"),
  status: text("status", {
    enum: ["pending", "generating", "completed", "failed"],
  })
    .notNull()
    .default("pending"),
  characters: text("characters"), // JSON array
  modelProvider: text("model_provider"),
  modelId: text("model_id"),
  meta: text("meta"), // JSON
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const shots = sqliteTable("shots", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),
  prompt: text("prompt").default(""),
  motionScript: text("motion_script"),
  cameraDirection: text("camera_direction").default("static"),
  duration: integer("duration").notNull().default(10),
  videoScript: text("video_script"),
  videoPrompt: text("video_prompt"),
  transitionIn: text("transition_in").default("cut"),
  transitionOut: text("transition_out").default("cut"),
  episodeId: text("episode_id").references(() => episodes.id, {
    onDelete: "cascade",
  }),
  versionId: text("version_id").references(() => storyboardVersions.id, {
    onDelete: "cascade",
  }),
  sceneId: text("scene_id"),
  compositionGuide: text("composition_guide").default(""),
  focalPoint: text("focal_point").default(""),
  depthOfField: text("depth_of_field").default("medium"),
  soundDesign: text("sound_design").default(""),
  musicCue: text("music_cue").default(""),
  costumeOverrides: text("costume_overrides").default(""),
  isStale: integer("is_stale").notNull().default(0),
  status: text("status", {
    enum: ["pending", "generating", "completed", "failed"],
  })
    .notNull()
    .default("pending"),
});

export const dialogues = sqliteTable("dialogues", {
  id: text("id").primaryKey(),
  shotId: text("shot_id")
    .notNull()
    .references(() => shots.id, { onDelete: "cascade" }),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  audioUrl: text("audio_url"),
  sequence: integer("sequence").notNull().default(0),
  startRatio: text("start_ratio").default("0"),
  endRatio: text("end_ratio").default("1"),
});

export const importLogs = sqliteTable("import_logs", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  step: integer("step").notNull(),
  status: text("status", { enum: ["running", "done", "error"] })
    .notNull()
    .default("running"),
  message: text("message").notNull().default(""),
  metadata: text("metadata", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const promptTemplates = sqliteTable("prompt_templates", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  promptKey: text("prompt_key").notNull(),
  slotKey: text("slot_key"),
  scope: text("scope", { enum: ["global", "project"] }).notNull().default("global"),
  projectId: text("project_id"),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const promptVersions = sqliteTable("prompt_versions", {
  id: text("id").primaryKey(),
  templateId: text("template_id")
    .notNull()
    .references(() => promptTemplates.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const promptPresets = sqliteTable("prompt_presets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  userId: text("user_id"),
  promptKey: text("prompt_key").notNull(),
  slots: text("slots", { mode: "json" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const characterRelations = sqliteTable("character_relations", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  characterAId: text("character_a_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  characterBId: text("character_b_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  relationType: text("relation_type").notNull().default("neutral"),
  description: text("description").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const characterCostumes = sqliteTable("character_costumes", {
  id: text("id").primaryKey(),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  name: text("name").notNull().default("default"),
  description: text("description").default(""),
  referenceImage: text("reference_image"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const moodBoardImages = sqliteTable("mood_board_images", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  imageUrl: text("image_url").notNull(),
  annotation: text("annotation").default(""),
  extractedStyle: text("extracted_style").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const shotActions = sqliteTable("shot_actions", {
  id: text("id").primaryKey(),
  shotId: text("shot_id")
    .notNull()
    .references(() => shots.id, { onDelete: "cascade" }),
  characterId: text("character_id"),
  bodyPart: text("body_part").default("full_body"),
  motion: text("motion").notNull().default(""),
  startTime: text("start_time").default("0"),
  endTime: text("end_time").default("0"),
  intensity: text("intensity").default("normal"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const promptAbTests = sqliteTable("prompt_ab_tests", {
  id: text("id").primaryKey(),
  promptKey: text("prompt_key").notNull(),
  variantA: text("variant_a").notNull(),
  variantB: text("variant_b").notNull(),
  shotId: text("shot_id"),
  resultAUrl: text("result_a_url"),
  resultBUrl: text("result_b_url"),
  preferred: text("preferred"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const tasks = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").references(() => projects.id, {
    onDelete: "cascade",
  }),
  type: text("type", {
    enum: [
      "script_outline",
      "script_parse",
      "character_extract",
      "character_image",
      "shot_split",
      "frame_generate",
      "video_generate",
      "video_assemble",
    ],
  }).notNull(),
  status: text("status", {
    enum: ["pending", "running", "completed", "failed"],
  })
    .notNull()
    .default("pending"),
  payload: text("payload", { mode: "json" }),
  result: text("result", { mode: "json" }),
  error: text("error"),
  retries: integer("retries").notNull().default(0),
  maxRetries: integer("max_retries").notNull().default(3),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  scheduledAt: integer("scheduled_at", { mode: "timestamp" }),
  episodeId: text("episode_id").references(() => episodes.id, {
    onDelete: "cascade",
  }),
});

export const agents = sqliteTable("agents", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default(""),
  name: text("name").notNull(),
  category: text("category", {
    enum: ["script_outline", "script_generate", "script_parse", "character_extract", "shot_split", "keyframe_prompts", "video_prompts", "ref_image_prompts", "ref_video_prompts"],
  }).notNull(),
  platform: text("platform", {
    enum: ["bailian", "dify", "coze"],
  }).notNull().default("bailian"),
  appId: text("app_id").notNull(),
  apiKey: text("api_key").notNull(),
  description: text("description").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const agentBindings = sqliteTable("agent_bindings", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  category: text("category", {
    enum: ["script_outline", "script_generate", "script_parse", "character_extract", "shot_split", "keyframe_prompts", "video_prompts", "ref_image_prompts", "ref_video_prompts"],
  }).notNull(),
  agentId: text("agent_id").references(() => agents.id, { onDelete: "set null" }),
});

export const theoryInputs = sqliteTable("theory_inputs", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  rawTheory: text("raw_theory").notNull().default(""),
  genre: text("genre").notNull().default("superhero"),
  tone: text("tone").notNull().default("cinematic"),
  visualStyle: text("visual_style").notNull().default("american_comic"),
  storyLength: text("story_length").notNull().default("medium_issue"),
  language: text("language").notNull().default("en"),
  referenceImageUrl: text("reference_image_url").default(""),
  universeNotes: text("universe_notes").default(""),
  characterNotes: text("character_notes").default(""),
  additionalInstructions: text("additional_instructions").default(""),
  rawTheoryHash: text("raw_theory_hash").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const theoryAnalyses = sqliteTable("theory_analyses", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  theoryId: text("theory_id")
    .notNull()
    .references(() => theoryInputs.id, { onDelete: "cascade" }),
  rawTheoryHash: text("raw_theory_hash").notNull().default(""),
  premise: text("premise").notNull().default(""),
  mainConflict: text("main_conflict").notNull().default(""),
  genreTags: text("genre_tags", { mode: "json" }).notNull().default("[]"),
  toneTags: text("tone_tags", { mode: "json" }).notNull().default("[]"),
  universes: text("universes", { mode: "json" }).notNull().default("[]"),
  entities: text("entities", { mode: "json" }).notNull().default("[]"),
  factions: text("factions", { mode: "json" }).notNull().default("[]"),
  locations: text("locations", { mode: "json" }).notNull().default("[]"),
  relationships: text("relationships", { mode: "json" }).notNull().default("[]"),
  themes: text("themes", { mode: "json" }).notNull().default("[]"),
  plotBeats: text("plot_beats", { mode: "json" }).notNull().default("[]"),
  visualRequirements: text("visual_requirements", { mode: "json" }).notNull().default("{}"),
  ambiguities: text("ambiguities", { mode: "json" }).notNull().default("[]"),
  userFacts: text("user_facts", { mode: "json" }).notNull().default("[]"),
  aiSuggestions: text("ai_suggestions", { mode: "json" }).notNull().default("[]"),
  creativeSuggestions: text("creative_suggestions", { mode: "json" }).notNull().default("[]"),
  modelProvider: text("model_provider").default(""),
  modelId: text("model_id").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const storyFoundations = sqliteTable("story_foundations", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  versionNum: integer("version_num").notNull().default(1),
  label: text("label").notNull().default("v1"),
  status: text("status", { enum: ["draft", "approved", "superseded"] })
    .notNull()
    .default("draft"),
  sourceAnalysisId: text("source_analysis_id"),
  title: text("title").notNull().default(""),
  logline: text("logline").notNull().default(""),
  premise: text("premise").notNull().default(""),
  synopsis: text("synopsis").notNull().default(""),
  storyWorld: text("story_world").notNull().default(""),
  centralConflict: text("central_conflict").notNull().default(""),
  characterMotivations: text("character_motivations", { mode: "json" }).notNull().default("[]"),
  storyStructure: text("story_structure", { mode: "json" }).notNull().default("{}"),
  plotBeats: text("plot_beats", { mode: "json" }).notNull().default("[]"),
  emotionalArc: text("emotional_arc", { mode: "json" }).notNull().default("[]"),
  visualDirection: text("visual_direction", { mode: "json" }).notNull().default("{}"),
  issueOutline: text("issue_outline", { mode: "json" }).notNull().default("[]"),
  editedAfterApproval: integer("edited_after_approval").notNull().default(0),
  approvedAt: integer("approved_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});




export const characterAssets = sqliteTable("character_assets", {
  id: text("id").primaryKey(),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  viewType: text("view_type", {
    enum: [
      "master_portrait",
      "full_body_front",
      "full_body_side",
      "full_body_back",
      "three_quarter",
      "face_closeup",
      "expression_sheet",
      "costume_ref",
      "action_pose",
      "composite_sheet",
      "manual_upload",
    ],
  }).notNull(),
  costumeId: text("costume_id"),
  assetVersion: integer("asset_version").notNull().default(1),
  isActive: integer("is_active").notNull().default(1),
  isMaster: integer("is_master").notNull().default(0),
  approvalStatus: text("approval_status", { enum: ["draft", "approved", "rejected"] })
    .notNull()
    .default("draft"),
  status: text("status", { enum: ["pending", "generating", "completed", "failed"] })
    .notNull()
    .default("pending"),
  prompt: text("prompt").notNull().default(""),
  fileUrl: text("file_url"),
  sourceType: text("source_type", { enum: ["generated", "uploaded", "composed", "mocked"] })
    .notNull()
    .default("generated"),
  modelProvider: text("model_provider"),
  modelId: text("model_id"),
  meta: text("meta", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


// ─── Phase 6D + 6E: Comic Issue, Page, Panel, Lettering, Cover & Export ──

export const comicIssues = sqliteTable("comic_issues", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  seriesTitle: text("series_title").notNull().default(""),
  issueNumber: integer("issue_number").notNull().default(1),
  title: text("title").notNull(),
  storyVersionId: text("story_version_id"),
  targetPageCount: integer("target_page_count").notNull().default(6),
  readingDirection: text("reading_direction", { enum: ["ltr", "rtl"] })
    .notNull()
    .default("ltr"),
  pageWidth: integer("page_width").notNull().default(1200),
  pageHeight: integer("page_height").notNull().default(1800),
  dimensionPreset: text("dimension_preset")
    .notNull()
    .default("digital_portrait"),
  visualStyle: text("visual_style").notNull().default("american_comic"),
  status: text("status", {
    enum: [
      "draft",
      "planned",
      "plan_approved",
      "generating",
      "editing",
      "completed",
    ],
  })
    .notNull()
    .default("draft"),
  planApprovedAt: integer("plan_approved_at", { mode: "timestamp" }),
  includeCover: integer("include_cover").notNull().default(1),
  includeCredits: integer("include_credits").notNull().default(1),
  creditsText: text("credits_text").default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicPages = sqliteTable("comic_pages", {
  id: text("id").primaryKey(),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  pageNumber: integer("page_number").notNull(),
  pageType: text("page_type", { enum: ["story", "splash", "spread", "credits"] })
    .notNull()
    .default("story"),
  title: text("title").notNull().default(""),
  purpose: text("purpose").notNull().default(""),
  beatSummary: text("beat_summary").notNull().default(""),
  pacing: text("pacing", {
    enum: ["slow_emotional", "balanced", "fast_action", "splash", "spread"],
  })
    .notNull()
    .default("balanced"),
  layoutId: text("layout_id").notNull().default("grid_4"),
  layoutOverrideJson: text("layout_override_json"),
  gutterPx: integer("gutter_px").notNull().default(16),
  borderPx: integer("border_px").notNull().default(3),
  backgroundColor: text("background_color").notNull().default("#ffffff"),
  renderedImageUrl: text("rendered_image_url"),
  renderedAt: integer("rendered_at", { mode: "timestamp" }),
  status: text("status", {
    enum: ["planned", "broken_down", "generating", "ready", "approved"],
  })
    .notNull()
    .default("planned"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicPanels = sqliteTable("comic_panels", {
  id: text("id").primaryKey(),
  pageId: text("page_id")
    .notNull()
    .references(() => comicPages.id, { onDelete: "cascade" }),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  panelOrder: integer("panel_order").notNull().default(1),
  sceneId: text("scene_id"),
  description: text("description").notNull().default(""),
  visualObjective: text("visual_objective").notNull().default(""),
  cameraFraming: text("camera_framing").notNull().default("medium"),
  cameraAngle: text("camera_angle").notNull().default("eye_level"),
  characterIds: text("character_ids", { mode: "json" }).notNull().default("[]"),
  costumeOverridesJson: text("costume_overrides_json").default("{}"),
  environmentDesc: text("environment_desc").notNull().default(""),
  actions: text("actions").notNull().default(""),
  expressions: text("expressions").notNull().default(""),
  lighting: text("lighting").notNull().default(""),
  compositionNotes: text("composition_notes").notNull().default(""),
  continuityNotes: text("continuity_notes").notNull().default(""),
  preferredSize: text("preferred_size").notNull().default("medium"),
  prompt: text("prompt").notNull().default(""),
  activeAssetId: text("active_asset_id"),
  cropX: real("crop_x").notNull().default(0.5),
  cropY: real("crop_y").notNull().default(0.5),
  cropScale: real("crop_scale").notNull().default(1),
  qualityStatus: text("quality_status", {
    enum: ["unchecked", "passed", "needs_review", "failed"],
  })
    .notNull()
    .default("unchecked"),
  qualityNotes: text("quality_notes").default("[]"),
  status: text("status", {
    enum: ["pending", "generating", "completed", "failed", "approved"],
  })
    .notNull()
    .default("pending"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicPanelAssets = sqliteTable("comic_panel_assets", {
  id: text("id").primaryKey(),
  panelId: text("panel_id")
    .notNull()
    .references(() => comicPanels.id, { onDelete: "cascade" }),
  pageId: text("page_id")
    .notNull()
    .references(() => comicPages.id, { onDelete: "cascade" }),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  assetVersion: integer("asset_version").notNull().default(1),
  isActive: integer("is_active").notNull().default(1),
  isApproved: integer("is_approved").notNull().default(0),
  status: text("status", { enum: ["pending", "generating", "completed", "failed"] })
    .notNull()
    .default("completed"),
  prompt: text("prompt").notNull().default(""),
  fileUrl: text("file_url"),
  sourceType: text("source_type", { enum: ["generated", "uploaded", "mocked"] })
    .notNull()
    .default("generated"),
  modelProvider: text("model_provider"),
  modelId: text("model_id"),
  referenceAssetIds: text("reference_asset_ids", { mode: "json" }).default("[]"),
  meta: text("meta", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicTextObjects = sqliteTable("comic_text_objects", {
  id: text("id").primaryKey(),
  panelId: text("panel_id").references(() => comicPanels.id, { onDelete: "cascade" }),
  pageId: text("page_id")
    .notNull()
    .references(() => comicPages.id, { onDelete: "cascade" }),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  type: text("type", {
    enum: [
      "speech_bubble",
      "thought_bubble",
      "narration_box",
      "caption_box",
      "sfx",
      "whisper_bubble",
      "shout_bubble",
    ],
  })
    .notNull()
    .default("speech_bubble"),
  speakerCharacterId: text("speaker_character_id"),
  speakerName: text("speaker_name").default(""),
  content: text("content").notNull().default(""),
  x: real("x").notNull().default(0.1),
  y: real("y").notNull().default(0.1),
  width: real("width").notNull().default(0.28),
  height: real("height").notNull().default(0.12),
  fontFamily: text("font_family").notNull().default("comic_sans"),
  fontSize: integer("font_size").notNull().default(24),
  textAlign: text("text_align", { enum: ["left", "center", "right"] })
    .notNull()
    .default("center"),
  bgColor: text("bg_color").notNull().default("#ffffff"),
  borderColor: text("border_color").notNull().default("#111827"),
  textColor: text("text_color").notNull().default("#111827"),
  tailDirection: text("tail_direction", {
    enum: ["bottom_left", "bottom_right", "top_left", "top_right", "left", "right", "none"],
  })
    .notNull()
    .default("bottom_left"),
  tailTargetX: real("tail_target_x"),
  tailTargetY: real("tail_target_y"),
  layerOrder: integer("layer_order").notNull().default(1),
  readingOrder: integer("reading_order").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicCovers = sqliteTable("comic_covers", {
  id: text("id").primaryKey(),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  versionNum: integer("version_num").notNull().default(1),
  titleText: text("title_text").notNull().default(""),
  subtitleText: text("subtitle_text").default(""),
  issueBadgeText: text("issue_badge_text").default("#1"),
  characterIds: text("character_ids", { mode: "json" }).notNull().default("[]"),
  prompt: text("prompt").notNull().default(""),
  artworkUrl: text("artwork_url"),
  renderedCoverUrl: text("rendered_cover_url"),
  sourceType: text("source_type", { enum: ["generated", "uploaded", "mocked"] })
    .notNull()
    .default("generated"),
  modelProvider: text("model_provider"),
  modelId: text("model_id"),
  typographyJson: text("typography_json", { mode: "json" }).notNull().default("{}"),
  isActive: integer("is_active").notNull().default(1),
  isApproved: integer("is_approved").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const comicExportJobs = sqliteTable("comic_export_jobs", {
  id: text("id").primaryKey(),
  issueId: text("issue_id")
    .notNull()
    .references(() => comicIssues.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  format: text("format", {
    enum: ["pdf", "png_zip", "jpg_zip", "full_zip", "single_png"],
  })
    .notNull()
    .default("pdf"),
  resolutionPreset: text("resolution_preset", {
    enum: ["digital_standard", "high_res", "print_300dpi"],
  })
    .notNull()
    .default("digital_standard"),
  includeCover: integer("include_cover").notNull().default(1),
  includeCredits: integer("include_credits").notNull().default(1),
  status: text("status", { enum: ["pending", "running", "completed", "failed"] })
    .notNull()
    .default("pending"),
  progress: integer("progress").notNull().default(0),
  totalPages: integer("total_pages").notNull().default(0),
  completedPages: integer("completed_pages").notNull().default(0),
  fileUrl: text("file_url"),
  fileSizeBytes: integer("file_size_bytes").default(0),
  error: text("error"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});


export const worldBibles = sqliteTable("world_bibles", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  universeName: text("universe_name").notNull().default("Primary Universe"),
  architecturalStyle: text("architectural_style").notNull().default(""),
  landscape: text("landscape").notNull().default(""),
  atmosphere: text("atmosphere").notNull().default(""),
  lighting: text("lighting").notNull().default(""),
  timeOfDay: text("time_of_day").notNull().default("twilight"),
  dominantColors: text("dominant_colors").notNull().default(""),
  techOrMagic: text("tech_or_magic").notNull().default(""),
  hazards: text("hazards").notNull().default(""),
  storyRelevance: text("story_relevance").notNull().default(""),
  visualMotifs: text("visual_motifs", { mode: "json" }).notNull().default("[]"),
  referenceImageUrl: text("reference_image_url"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const storybookDocuments = sqliteTable("storybook_documents", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  storyVersionId: text("story_version_id"),
  title: text("title").notNull().default("Untitled Comic Storybook"),
  subtitle: text("subtitle").notNull().default(""),
  language: text("language").notNull().default("en"),
  visualStyle: text("visual_style").notNull().default("modern_comic"),
  status: text("status", { enum: ["draft", "generating", "ready", "exported"] })
    .notNull()
    .default("draft"),
  coverImageUrl: text("cover_image_url"),
  coverCaption: text("cover_caption").notNull().default(""),
  creditsText: text("credits_text").notNull().default(""),
  qcReportJson: text("qc_report_json", { mode: "json" }).notNull().default("{}"),
  latestPdfUrl: text("latest_pdf_url"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const storybookChapters = sqliteTable("storybook_chapters", {
  id: text("id").primaryKey(),
  bookId: text("book_id")
    .notNull()
    .references(() => storybookDocuments.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  chapterOrder: integer("chapter_order").notNull().default(1),
  heading: text("heading").notNull().default("Chapter 1"),
  summary: text("summary").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const storybookBlocks = sqliteTable("storybook_blocks", {
  id: text("id").primaryKey(),
  chapterId: text("chapter_id")
    .notNull()
    .references(() => storybookChapters.id, { onDelete: "cascade" }),
  bookId: text("book_id")
    .notNull()
    .references(() => storybookDocuments.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  blockOrder: integer("block_order").notNull().default(1),
  blockType: text("block_type").notNull().default("narration"),
  title: text("title").notNull().default(""),
  textContent: text("text_content").notNull().default(""),
  caption: text("caption").notNull().default(""),
  dialogueJson: text("dialogue_json", { mode: "json" }).notNull().default("[]"),
  characterIds: text("character_ids", { mode: "json" }).notNull().default("[]"),
  worldId: text("world_id"),
  visualPrompt: text("visual_prompt").notNull().default(""),
  cameraAngle: text("camera_angle").notNull().default("cinematic medium"),
  mood: text("mood").notNull().default("dramatic"),
  panelCount: integer("panel_count").notNull().default(1),
  panelsJson: text("panels_json", { mode: "json" }).notNull().default("[]"),
  imageUrl: text("image_url"),
  versionsJson: text("versions_json", { mode: "json" }).notNull().default("[]"),
  qualityStatus: text("quality_status").notNull().default("unchecked"),
  qualityNotes: text("quality_notes", { mode: "json" }).notNull().default("[]"),
  status: text("status").notNull().default("planned"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

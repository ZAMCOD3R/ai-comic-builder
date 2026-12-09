ALTER TABLE projects ADD COLUMN creation_mode TEXT NOT NULL DEFAULT 'storyboard';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN theory_workflow_stage TEXT NOT NULL DEFAULT 'theory';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN approved_story_version_id TEXT;
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN role TEXT DEFAULT 'supporting_hero';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN universe_name TEXT DEFAULT '';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN faction TEXT DEFAULT '';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN aliases TEXT DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN bible_json TEXT DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN bible_version INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN visual_profile_json TEXT DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'not_started';
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN approved_asset_id TEXT;
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN source_story_version_id TEXT;
--> statement-breakpoint
ALTER TABLE characters ADD COLUMN approved_at INTEGER;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS theory_inputs (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  raw_theory TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT 'superhero',
  tone TEXT NOT NULL DEFAULT 'cinematic',
  visual_style TEXT NOT NULL DEFAULT 'american_comic',
  story_length TEXT NOT NULL DEFAULT 'medium_issue',
  universe_notes TEXT DEFAULT '',
  character_notes TEXT DEFAULT '',
  additional_instructions TEXT DEFAULT '',
  raw_theory_hash TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(project_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS theory_analyses (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  theory_id TEXT NOT NULL REFERENCES theory_inputs(id) ON DELETE CASCADE,
  raw_theory_hash TEXT NOT NULL DEFAULT '',
  premise TEXT NOT NULL DEFAULT '',
  main_conflict TEXT NOT NULL DEFAULT '',
  genre_tags TEXT NOT NULL DEFAULT '[]',
  tone_tags TEXT NOT NULL DEFAULT '[]',
  universes TEXT NOT NULL DEFAULT '[]',
  entities TEXT NOT NULL DEFAULT '[]',
  factions TEXT NOT NULL DEFAULT '[]',
  locations TEXT NOT NULL DEFAULT '[]',
  relationships TEXT NOT NULL DEFAULT '[]',
  themes TEXT NOT NULL DEFAULT '[]',
  plot_beats TEXT NOT NULL DEFAULT '[]',
  visual_requirements TEXT NOT NULL DEFAULT '{}',
  ambiguities TEXT NOT NULL DEFAULT '[]',
  user_facts TEXT NOT NULL DEFAULT '[]',
  ai_suggestions TEXT NOT NULL DEFAULT '[]',
  model_provider TEXT DEFAULT '',
  model_id TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS story_foundations (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version_num INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL DEFAULT 'v1',
  status TEXT NOT NULL DEFAULT 'draft',
  source_analysis_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  logline TEXT NOT NULL DEFAULT '',
  premise TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  story_world TEXT NOT NULL DEFAULT '',
  central_conflict TEXT NOT NULL DEFAULT '',
  character_motivations TEXT NOT NULL DEFAULT '[]',
  story_structure TEXT NOT NULL DEFAULT '{}',
  plot_beats TEXT NOT NULL DEFAULT '[]',
  emotional_arc TEXT NOT NULL DEFAULT '[]',
  visual_direction TEXT NOT NULL DEFAULT '{}',
  issue_outline TEXT NOT NULL DEFAULT '[]',
  edited_after_approval INTEGER NOT NULL DEFAULT 0,
  approved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS character_assets (
  id TEXT PRIMARY KEY NOT NULL,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  view_type TEXT NOT NULL,
  costume_id TEXT,
  asset_version INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_master INTEGER NOT NULL DEFAULT 0,
  approval_status TEXT NOT NULL DEFAULT 'draft',
  status TEXT NOT NULL DEFAULT 'pending',
  prompt TEXT NOT NULL DEFAULT '',
  file_url TEXT,
  source_type TEXT NOT NULL DEFAULT 'generated',
  model_provider TEXT,
  model_id TEXT,
  meta TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

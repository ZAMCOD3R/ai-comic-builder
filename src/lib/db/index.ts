import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import fs from "node:fs";
import path from "node:path";

type DrizzleDB = ReturnType<typeof drizzle<typeof schema>>;
type SqliteConnection = import("better-sqlite3").Database;
type MigrationMeta = {
  folderMillis: number;
  hash: string;
};

const globalForDb = globalThis as unknown as {
  sqlite: SqliteConnection | undefined;
  drizzleDb: DrizzleDB | undefined;
};

function resolveDbPath() {
  // Dynamic require to avoid loading native binary at build time
  const dbPath = process.env.DATABASE_URL?.replace("file:", "") || "./data/aicomic.db";
  return path.resolve(dbPath);
}

const INDEX_STATEMENTS = [
  "CREATE INDEX IF NOT EXISTS idx_projects_user_created ON projects(user_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_episodes_project_seq ON episodes(project_id, sequence)",
  "CREATE INDEX IF NOT EXISTS idx_characters_project_ep ON characters(project_id, episode_id)",
  "CREATE INDEX IF NOT EXISTS idx_episode_characters_ep ON episode_characters(episode_id, character_id)",
  "CREATE INDEX IF NOT EXISTS idx_scenes_ep_seq ON scenes(episode_id, sequence)",
  "CREATE INDEX IF NOT EXISTS idx_storyboard_versions_scope ON storyboard_versions(project_id, episode_id, version_num DESC)",
  "CREATE INDEX IF NOT EXISTS idx_shots_scope_seq ON shots(project_id, episode_id, version_id, sequence)",
  "CREATE INDEX IF NOT EXISTS idx_shot_assets_lookup ON shot_assets(shot_id, type, is_active, sequence_in_type, asset_version DESC)",
  "CREATE INDEX IF NOT EXISTS idx_dialogues_shot_seq ON dialogues(shot_id, sequence)",
  "CREATE INDEX IF NOT EXISTS idx_tasks_status_sched ON tasks(status, scheduled_at, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_agents_user ON agents(user_id)",
  "CREATE INDEX IF NOT EXISTS idx_agent_bindings_proj ON agent_bindings(project_id, category)",
  "CREATE INDEX IF NOT EXISTS idx_prompt_templates_lookup ON prompt_templates(user_id, prompt_key, scope, project_id)",
  "CREATE INDEX IF NOT EXISTS idx_theory_analyses_proj ON theory_analyses(project_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_story_foundations_proj ON story_foundations(project_id, version_num DESC)",
  "CREATE INDEX IF NOT EXISTS idx_character_assets_lookup ON character_assets(character_id, view_type, is_active, asset_version DESC)",
  "CREATE INDEX IF NOT EXISTS idx_character_assets_proj ON character_assets(project_id, character_id)",
  "CREATE INDEX IF NOT EXISTS idx_comic_issues_proj ON comic_issues(project_id, issue_number, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_comic_pages_issue ON comic_pages(issue_id, page_number)",
  "CREATE INDEX IF NOT EXISTS idx_comic_panels_page ON comic_panels(page_id, panel_order)",
  "CREATE INDEX IF NOT EXISTS idx_comic_panel_assets_lookup ON comic_panel_assets(panel_id, is_active, asset_version DESC)",
  "CREATE INDEX IF NOT EXISTS idx_comic_text_objects_page ON comic_text_objects(page_id, reading_order, layer_order)",
  "CREATE INDEX IF NOT EXISTS idx_comic_covers_issue ON comic_covers(issue_id, is_active, version_num DESC)",
  "CREATE INDEX IF NOT EXISTS idx_comic_exports_issue ON comic_export_jobs(issue_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_world_bibles_proj ON world_bibles(project_id, universe_name)",
  "CREATE INDEX IF NOT EXISTS idx_storybooks_proj ON storybook_documents(project_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_sb_chapters_book ON storybook_chapters(book_id, chapter_order)",
  "CREATE INDEX IF NOT EXISTS idx_sb_blocks_chapter ON storybook_blocks(chapter_id, block_order)",
] as const;

function ensurePerformanceIndexes(sqlite: SqliteConnection) {
  for (const stmt of INDEX_STATEMENTS) {
    try {
      sqlite.prepare(stmt).run();
    } catch {
      // Table may not exist yet prior to initial migration; runMigrations() applies indexes afterward.
    }
  }
}

function getSqlite(): SqliteConnection {
  if (globalForDb.sqlite) return globalForDb.sqlite;

  // Dynamic require to avoid loading native binary at build time
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Database = require("better-sqlite3") as typeof import("better-sqlite3");
  const absolutePath = resolveDbPath();

  // Ensure the directory exists before opening the database
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });

  const sqlite = new Database(absolutePath);
  globalForDb.sqlite = sqlite;

  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  ensurePerformanceIndexes(sqlite);

  return sqlite;
}

function createDb(): DrizzleDB {
  if (globalForDb.drizzleDb) return globalForDb.drizzleDb;

  const sqlite = getSqlite();
  const instance = drizzle(sqlite, { schema });
  globalForDb.drizzleDb = instance;
  return instance;
}

function tableExists(sqlite: SqliteConnection, tableName: string) {
  const row = sqlite
    .prepare<[string], { name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1",
    )
    .get(tableName);

  return Boolean(row);
}

function columnExists(
  sqlite: SqliteConnection,
  tableName: string,
  columnName: string,
) {
  if (!tableExists(sqlite, tableName)) return false;

  const columns = sqlite
    .prepare<[], { name: string }>(`PRAGMA table_info("${tableName}")`)
    .all();

  return columns.some((column) => column.name === columnName);
}

function ensureMigrationsTable(sqlite: SqliteConnection) {
  sqlite.prepare(`
    CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at numeric
    )
  `).run();
}

function getRecordedMigrationCount(sqlite: SqliteConnection) {
  const row = sqlite
    .prepare<[], { count: number }>(
      'SELECT COUNT(*) AS count FROM "__drizzle_migrations"',
    )
    .get();

  return Number(row?.count ?? 0);
}

function getAppTableCount(sqlite: SqliteConnection) {
  const row = sqlite
    .prepare<[], { count: number }>(`
      SELECT COUNT(*) AS count
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
        AND name != '__drizzle_migrations'
    `)
    .get();

  return Number(row?.count ?? 0);
}

function isCurrentSchemaSnapshot(sqlite: SqliteConnection) {
  return (
    columnExists(sqlite, "projects", "user_id") &&
    columnExists(sqlite, "projects", "world_setting") &&
    tableExists(sqlite, "episodes") &&
    tableExists(sqlite, "shot_assets") &&
    tableExists(sqlite, "agents") &&
    columnExists(sqlite, "agents", "platform") &&
    tableExists(sqlite, "agent_bindings")
  );
}

function shouldBaselineExistingSchema(sqlite: SqliteConnection) {
  return (
    getRecordedMigrationCount(sqlite) === 0 &&
    getAppTableCount(sqlite) > 0 &&
    isCurrentSchemaSnapshot(sqlite)
  );
}

function baselineMigrations(
  sqlite: SqliteConnection,
  migrationsFolder: string,
) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readMigrationFiles } = require("drizzle-orm/migrator") as {
    readMigrationFiles: (config: { migrationsFolder: string }) => MigrationMeta[];
  };

  const migrations = readMigrationFiles({ migrationsFolder });
  const insert = sqlite.prepare<[string, number]>(
    'INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)',
  );

  sqlite.transaction(() => {
    for (const migration of migrations) {
      insert.run(migration.hash, migration.folderMillis);
    }
  })();
}

export function runMigrations() {
  const sqlite = getSqlite();
  const migrationsFolder = path.resolve("drizzle");
  ensureMigrationsTable(sqlite);

  if (shouldBaselineExistingSchema(sqlite)) {
    console.log(
      "[DB] Existing schema detected without migration history. Baselining migrations...",
    );
    baselineMigrations(sqlite, migrationsFolder);
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { migrate } = require("drizzle-orm/better-sqlite3/migrator");
  migrate(createDb(), { migrationsFolder });
  ensurePerformanceIndexes(sqlite);
}

// Proxy preserves the `db` export API — lazy-inits on first property access
export const db: DrizzleDB = new Proxy({} as DrizzleDB, {
  get(_, prop) {
    const instance = createDb();
    const value = (instance as never)[prop];
    if (typeof value === "function") {
      return (value as (...args: unknown[]) => unknown).bind(instance);
    }
    return value;
  },
});

export type DB = typeof db;

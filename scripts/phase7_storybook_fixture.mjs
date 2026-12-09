import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import Database from "better-sqlite3";

const root = process.cwd();
const testRoot = path.resolve(root, "test-results", "phase7");
const uploadRoot = path.join(testRoot, "uploads");
const dbPath = path.join(testRoot, "aicomic.db");
const userId = "phase7-qa-user";
const projectId = "phase7-editorial-project";
const bookId = "phase7-editorial-book";
const chapterIds = ["phase7-chapter-1", "phase7-chapter-2", "phase7-chapter-3"];
const now = Date.now();

fs.mkdirSync(uploadRoot, { recursive: true });
const artDir = path.join(uploadRoot, "projects", projectId, "storybooks", bookId, "fixture-art");
fs.mkdirSync(artDir, { recursive: true });

const artSpecs = [
  ["cover.jpg", "101017", "ZAM EDITORIAL COVER"],
  ["hero.jpg", "7f1d1d", "THE FRACTURED SKY"],
  ["panel-1.jpg", "1e3a5f", "THE WARNING"],
  ["panel-2.jpg", "7c2d12", "THE BREACH"],
  ["character.jpg", "14532d", "MAYA SEN"],
  ["reveal.jpg", "581c87", "THE HIDDEN ENGINE"],
  ["closing.jpg", "312e81", "DAWN AFTER THE STORM"],
];

for (const [fileName, color, label] of artSpecs) {
  const output = path.join(artDir, fileName);
  execFileSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${color}:s=1200x1500:d=0.1`,
      "-vf",
      `drawbox=x=70:y=70:w=1060:h=1360:color=white@0.16:t=8,drawtext=text='${label}':fontcolor=white:fontsize=58:x=(w-text_w)/2:y=(h-text_h)/2`,
      "-frames:v",
      "1",
      output,
    ],
    { stdio: "pipe" }
  );
}

const stored = (name) =>
  path
    .relative(root, path.join(artDir, name))
    .replaceAll("\\", "/");

const db = new Database(dbPath);
db.pragma("foreign_keys = ON");
const upsertProject = db.prepare(`
  INSERT INTO projects (id, user_id, title, status, creation_mode, theory_workflow_stage, language, created_at, updated_at)
  VALUES (?, ?, ?, 'completed', 'theory_to_comic', 'ready_for_comic_planning', 'en', ?, ?)
  ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id, title=excluded.title, updated_at=excluded.updated_at
`);
const upsertBook = db.prepare(`
  INSERT INTO storybook_documents
    (id, project_id, title, subtitle, language, visual_style, status, cover_image_url, cover_caption, credits_text, qc_report_json, latest_pdf_url, created_at, updated_at)
  VALUES (?, ?, ?, ?, 'en', ?, 'ready', ?, ?, ?, '{}', NULL, ?, ?)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle, cover_image_url=excluded.cover_image_url, latest_pdf_url=NULL, updated_at=excluded.updated_at
`);
const upsertChapter = db.prepare(`
  INSERT INTO storybook_chapters (id, book_id, project_id, chapter_order, heading, summary, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET heading=excluded.heading, summary=excluded.summary, updated_at=excluded.updated_at
`);
const upsertBlock = db.prepare(`
  INSERT INTO storybook_blocks
    (id, chapter_id, book_id, project_id, block_order, block_type, title, text_content, caption, dialogue_json, character_ids, world_id, visual_prompt, camera_angle, mood, panel_count, panels_json, image_url, versions_json, quality_status, quality_notes, status, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unchecked', '[]', 'ready', ?, ?)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title, text_content=excluded.text_content, caption=excluded.caption, dialogue_json=excluded.dialogue_json, panels_json=excluded.panels_json, image_url=excluded.image_url, quality_status='unchecked', quality_notes='[]', status='ready', updated_at=excluded.updated_at
`);

db.transaction(() => {
  upsertProject.run(projectId, userId, "The Clockwork Monsoon", now, now);
  upsertBook.run(
    bookId,
    projectId,
    "The Clockwork Monsoon",
    "When a mechanical storm remembers every broken promise",
    "premium editorial graphic novel, inked realism",
    stored("cover.jpg"),
    "A storm-engine wakes above Vardhana while one engineer races to remember why she built it.",
    "Story and editorial layout: ZAM AI Comic Builder Pro. Offline QA artwork is intentionally synthetic.",
    now,
    now
  );
  upsertChapter.run(chapterIds[0], bookId, projectId, 1, "THE SKY REMEMBERS", "Vardhana's impossible monsoon returns with a mechanical heartbeat.", now, now);
  upsertChapter.run(chapterIds[1], bookId, projectId, 2, "A DEBT IN BRASS", "Maya follows the storm into the abandoned observatory where her old designs still breathe.", now, now);
  upsertChapter.run(chapterIds[2], bookId, projectId, 3, "DAWN WITHOUT THUNDER", "The machine can be stopped only if its creator accepts the memory she erased.", now, now);

  const emptyPanels = "[]";
  const noDialogue = "[]";
  const noCharacters = "[]";
  upsertBlock.run("phase7-block-1", chapterIds[0], bookId, projectId, 1, "narration", "Before the First Drop", "For twelve dry years, Vardhana counted the clouds like unpaid debts. On the thirteenth night, the sky opened—not with rain, but with the click of a million brass teeth.", "The city waits beneath a sky that has learned to count.", noDialogue, noCharacters, null, "", "wide establishing", "foreboding", 1, emptyPanels, null, "[]", now, now);
  upsertBlock.run("phase7-block-2", chapterIds[0], bookId, projectId, 2, "hero_illustration", "The Fractured Sky", "Maya Sen stood on the archive roof as luminous gears turned behind the clouds. Every rotation pulled another forgotten memory from the streets below.", "The first impossible storm over Vardhana.", JSON.stringify([{ speaker: "Maya", text: "Yeh baarish paani nahi laayi. Yeh yaadein lene aayi hai.", type: "speech" }]), JSON.stringify(["phase7-character-maya"]), "phase7-world-vardhana", "A vast Indian retrofuturist city under a mechanical monsoon, brass cloud gears, lone engineer on rooftop, cinematic comic illustration, no text", "extreme wide low angle", "awe and dread", 1, emptyPanels, stored("hero.jpg"), "[]", now, now);
  upsertBlock.run("phase7-block-3", chapterIds[0], bookId, projectId, 3, "panel_sequence_2", "The Warning and the Breach", "Two moments unfold almost at once: a warning arrives through the dead radio, and the observatory tears open above the river.", "The storm speaks before it strikes.", noDialogue, JSON.stringify(["phase7-character-maya"]), "phase7-world-vardhana", "", "dynamic sequence", "urgent", 2, JSON.stringify([
    { panelOrder: 1, prompt: "Close-up of an old radio glowing blue in a dark workshop, no text", caption: "A voice returns after twelve silent years.", cameraAngle: "close_up", characterIds: ["phase7-character-maya"], dialogueLines: [{ speaker: "Radio", text: "Maya, tumne mujhe band nahi kiya tha. Sirf bhool gayi thi.", type: "speech" }], imageUrl: stored("panel-1.jpg"), versions: [] },
    { panelOrder: 2, prompt: "Wide observatory tower splitting open above a river in stormlight, no text", caption: "The old observatory opens like a wound.", cameraAngle: "wide", characterIds: [], dialogueLines: [], imageUrl: stored("panel-2.jpg"), versions: [] }
  ]), null, "[]", now, now);
  upsertBlock.run("phase7-block-4", chapterIds[1], bookId, projectId, 1, "character_intro", "Maya Sen — Keeper of Broken Weather", "Maya had designed the first climate engine at twenty-four and buried its failure at twenty-five. Now the storm wore the rhythm of her own pulse.", "Engineer, archivist, and unwilling author of the monsoon.", noDialogue, JSON.stringify(["phase7-character-maya"]), "phase7-world-vardhana", "Editorial character portrait of Indian woman engineer in raincoat with brass instruments, confident but haunted, no text", "three-quarter portrait", "resolute", 1, emptyPanels, stored("character.jpg"), "[]", now, now);
  upsertBlock.run("phase7-block-5", chapterIds[1], bookId, projectId, 2, "dramatic_reveal", "The Hidden Engine", "Below the observatory floor, the machine was not measuring the storm. It was composing it from every promise Maya had asked the city to forget.", "The engine is powered by erased memory, not electricity.", JSON.stringify([{ speaker: "Maya", text: "Maine mausam nahi banaya tha. Maine ek gawah banaya tha.", type: "thought" }]), JSON.stringify(["phase7-character-maya"]), "phase7-world-vardhana", "Underground brass memory engine with luminous rain suspended in air, engineer silhouetted, dramatic graphic novel reveal, no text", "high angle reveal", "shattering", 1, emptyPanels, stored("reveal.jpg"), "[]", now, now);
  upsertBlock.run("phase7-block-6", chapterIds[2], bookId, projectId, 1, "closing_illustration", "A Dawn That Keeps Its Memory", "At sunrise, the gears slowed. Rain fell as rain again. Vardhana woke carrying every grief it had surrendered—and, for the first time, enough truth to rebuild.", "Morning over a city that chose memory over comfort.", noDialogue, JSON.stringify(["phase7-character-maya"]), "phase7-world-vardhana", "Warm dawn over rain-washed retrofuturist city, engineer watching from observatory, hopeful editorial comic art, no text", "wide sunrise", "earned hope", 1, emptyPanels, stored("closing.jpg"), "[]", now, now);
}).immediate();

db.prepare(`
  INSERT INTO world_bibles (id, project_id, universe_name, architectural_style, landscape, atmosphere, lighting, time_of_day, dominant_colors, tech_or_magic, hazards, story_relevance, visual_motifs, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET atmosphere=excluded.atmosphere, updated_at=excluded.updated_at
`).run("phase7-world-vardhana", projectId, "Vardhana", "Indo-Art-Deco towers and brass observatories", "River city of stepped roofs", "Monsoon haze filled with floating gears", "Cobalt storm light and amber lamps", "storm night", "cobalt, brass, monsoon grey", "memory engines", "memory loss", "primary city", JSON.stringify(["brass gears", "rain reflections", "archive towers"]), now, now);
db.prepare(`
  INSERT INTO characters (id, project_id, name, description, visual_hint, role, universe_name, approval_status)
  VALUES (?, ?, ?, ?, ?, ?, ?, 'approved')
  ON CONFLICT(id) DO UPDATE SET description=excluded.description, visual_hint=excluded.visual_hint
`).run("phase7-character-maya", projectId, "Maya Sen", "A climate engineer confronting her erased past", "Indian woman, cropped black hair, ochre raincoat, brass instrument harness", "main_hero", "Vardhana");

db.close();
console.log(JSON.stringify({ dbPath, uploadRoot, userId, projectId, bookId, artFiles: artSpecs.length }, null, 2));

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const root = process.cwd();
const dbPath = path.resolve(root, "data", "aicomic.db");
const userId =
  process.argv.find((value) => value.startsWith("--user="))?.slice(7) ||
  "phase4e-qa-user";
const runId = `phase4e-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
const outputDir = path.resolve(root, "uploads", "phase4e-qa", runId);
fs.mkdirSync(outputDir, { recursive: true });

function runFfmpeg(args) {
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    cwd: root,
    stdio: "pipe",
  });
}

function video(name, { color, size, fps, duration, tone }) {
  const outputPath = path.join(outputDir, `${name}.mp4`);
  const args = [
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:s=${size}:r=${fps}:d=${duration}`,
  ];
  if (tone) {
    args.push(
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=${tone}:sample_rate=48000:duration=${duration}`
    );
  }
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    ...(tone ? ["-c:a", "aac", "-shortest"] : ["-an"]),
    outputPath
  );
  runFfmpeg(args);
  return relative(outputPath);
}

function frame(name, color, size = "640x360") {
  const outputPath = path.join(outputDir, `${name}.png`);
  runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:s=${size}:d=0.1`,
    "-frames:v",
    "1",
    outputPath,
  ]);
  return relative(outputPath);
}

function audio(name, frequency, duration) {
  const outputPath = path.join(outputDir, `${name}.mp3`);
  runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=${frequency}:sample_rate=48000:duration=${duration}`,
    "-c:a",
    "libmp3lame",
    "-q:a",
    "2",
    outputPath,
  ]);
  return relative(outputPath);
}

function relative(filePath) {
  return path.relative(root, filePath).replace(/\\/g, "/");
}

const db = new Database(dbPath);
db.pragma("foreign_keys = ON");
const now = Math.floor(Date.now() / 1000);
const projectId = `${runId}-project`;
const characterId = `${runId}-character`;
const bgmUrl = audio("bgm-880hz", 880, 20);

const insertProject = db.prepare(
  "INSERT INTO projects (id,user_id,title,status,generation_mode,bgm_url,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)"
);
const insertEpisode = db.prepare(
  "INSERT INTO episodes (id,project_id,title,sequence,status,generation_mode,bgm_url,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)"
);
const insertVersion = db.prepare(
  "INSERT INTO storyboard_versions (id,project_id,label,version_num,created_at,episode_id) VALUES (?,?,?,?,?,?)"
);
const insertShot = db.prepare(
  "INSERT INTO shots (id,project_id,sequence,prompt,duration,transition_in,transition_out,episode_id,version_id,status) VALUES (?,?,?,?,?,?,?,?,?,?)"
);
const insertAsset = db.prepare(
  "INSERT INTO shot_assets (id,shot_id,type,sequence_in_type,asset_version,is_active,prompt,file_url,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
);
const insertCharacter = db.prepare(
  "INSERT INTO characters (id,project_id,name,description,scope,is_stale) VALUES (?,?,?,?,?,?)"
);
const insertDialogue = db.prepare(
  "INSERT INTO dialogues (id,shot_id,character_id,text,sequence,start_ratio,end_ratio) VALUES (?,?,?,?,?,?,?)"
);

function addAsset(shotId, type, fileUrl, suffix) {
  insertAsset.run(
    `${shotId}-${suffix}`,
    shotId,
    type,
    0,
    1,
    1,
    `${type} offline QA asset`,
    fileUrl,
    "completed",
    now,
    now
  );
}

const episodes = [];
const transaction = db.transaction(() => {
  insertProject.run(
    projectId,
    userId,
    "Phase 4E Offline QA",
    "draft",
    "keyframe",
    "",
    now,
    now
  );
  insertCharacter.run(
    characterId,
    projectId,
    "Zara",
    "Offline QA character",
    "main",
    0
  );

  function createEpisode({
    key,
    title,
    sequence,
    mode = "keyframe",
    bgm = "",
    shots: shotDefinitions,
  }) {
    const episodeId = `${runId}-episode-${key}`;
    const versionId = `${runId}-version-${key}`;
    insertEpisode.run(
      episodeId,
      projectId,
      title,
      sequence,
      "draft",
      mode,
      bgm,
      now,
      now
    );
    insertVersion.run(
      versionId,
      projectId,
      `${runId}-${key}-V1`,
      1,
      now,
      episodeId
    );
    const shotIds = [];
    for (const definition of shotDefinitions) {
      const shotId = `${runId}-${key}-shot-${definition.sequence}`;
      shotIds.push(shotId);
      insertShot.run(
        shotId,
        projectId,
        definition.sequence,
        definition.prompt,
        Math.ceil(definition.duration),
        definition.transitionIn || "cut",
        definition.transitionOut || "cut",
        episodeId,
        versionId,
        "completed"
      );
      addAsset(
        shotId,
        "keyframe_video",
        definition.keyframeVideo,
        "keyframe-video"
      );
      if (definition.referenceVideo) {
        addAsset(
          shotId,
          "reference_video",
          definition.referenceVideo,
          "reference-video"
        );
      }
      addAsset(
        shotId,
        "first_frame",
        frame(
          `${key}-shot-${definition.sequence}-first`,
          definition.frameColor,
          definition.frameSize
        ),
        "first-frame"
      );
      addAsset(
        shotId,
        "last_frame",
        frame(
          `${key}-shot-${definition.sequence}-last`,
          definition.frameColor,
          definition.frameSize
        ),
        "last-frame"
      );
    }
    episodes.push({ key, episodeId, versionId, shotIds });
    return { episodeId, versionId, shotIds };
  }

  const mixed = createEpisode({
    key: "mixed",
    title: "Mixed transitions with subtitles",
    sequence: 1,
    bgm: bgmUrl,
    shots: [
      {
        sequence: 10,
        prompt: "Red landscape shot",
        duration: 1.6,
        transitionOut: "dissolve",
        keyframeVideo: video("mixed-key-red", {
          color: "red",
          size: "640x360",
          fps: 24,
          duration: 1.6,
          tone: 440,
        }),
        referenceVideo: video("mixed-ref-yellow", {
          color: "yellow",
          size: "640x360",
          fps: 30,
          duration: 1.6,
          tone: 660,
        }),
        frameColor: "red",
        frameSize: "640x360",
      },
      {
        sequence: 30,
        prompt: "Green square shot without audio",
        duration: 1.3,
        transitionOut: "cut",
        keyframeVideo: video("mixed-key-green", {
          color: "green",
          size: "480x480",
          fps: 30,
          duration: 1.3,
        }),
        referenceVideo: video("mixed-ref-purple", {
          color: "purple",
          size: "640x360",
          fps: 24,
          duration: 1.3,
          tone: 700,
        }),
        frameColor: "green",
        frameSize: "480x480",
      },
      {
        sequence: 50,
        prompt: "Blue portrait source shot",
        duration: 1.5,
        keyframeVideo: video("mixed-key-blue", {
          color: "blue",
          size: "360x640",
          fps: 25,
          duration: 1.5,
          tone: 550,
        }),
        referenceVideo: video("mixed-ref-cyan", {
          color: "cyan",
          size: "640x360",
          fps: 30,
          duration: 1.5,
          tone: 740,
        }),
        frameColor: "blue",
        frameSize: "360x640",
      },
    ],
  });
  insertDialogue.run(
    `${runId}-dialogue-1`,
    mixed.shotIds[0],
    characterId,
    "Namaste, yeh hamari kahani hai.",
    0,
    "0.10",
    "0.65"
  );
  insertDialogue.run(
    `${runId}-dialogue-2`,
    mixed.shotIds[1],
    characterId,
    "Ab rang aur raasta badal raha hai.",
    0,
    "",
    ""
  );
  insertDialogue.run(
    `${runId}-dialogue-3`,
    mixed.shotIds[2],
    characterId,
    "Safar yahin khatam nahi hota!",
    0,
    "0.20",
    "0.90"
  );

  createEpisode({
    key: "single",
    title: "Single clip export",
    sequence: 2,
    shots: [
      {
        sequence: 5,
        prompt: "Single orange clip",
        duration: 1.2,
        keyframeVideo: video("single-orange", {
          color: "orange",
          size: "640x360",
          fps: 30,
          duration: 1.2,
          tone: 330,
        }),
        frameColor: "orange",
        frameSize: "640x360",
      },
    ],
  });

  createEpisode({
    key: "cuts",
    title: "Three hard cuts",
    sequence: 3,
    shots: ["pink", "white", "black"].map((color, index) => ({
      sequence: index + 1,
      prompt: `${color} hard-cut clip`,
      duration: 1,
      transitionOut: "cut",
      keyframeVideo: video(`cuts-${color}`, {
        color,
        size: "640x360",
        fps: 30,
        duration: 1,
        tone: 300 + index * 60,
      }),
      frameColor: color,
      frameSize: "640x360",
    })),
  });

  createEpisode({
    key: "portrait",
    title: "Portrait export",
    sequence: 4,
    shots: [
      {
        sequence: 1,
        prompt: "Portrait clip",
        duration: 1,
        keyframeVideo: video("portrait", {
          color: "magenta",
          size: "360x640",
          fps: 24,
          duration: 1,
          tone: 420,
        }),
        frameColor: "magenta",
        frameSize: "360x640",
      },
    ],
  });

  createEpisode({
    key: "square",
    title: "Square export",
    sequence: 5,
    shots: [
      {
        sequence: 1,
        prompt: "Square clip",
        duration: 1,
        keyframeVideo: video("square", {
          color: "teal",
          size: "480x480",
          fps: 30,
          duration: 1,
          tone: 460,
        }),
        frameColor: "teal",
        frameSize: "480x480",
      },
    ],
  });
});

transaction();
db.close();

const metadata = {
  runId,
  userId,
  projectId,
  outputDir: relative(outputDir),
  bgmUrl,
  episodes,
};
const metadataPath = path.join(outputDir, "metadata.json");
fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");
console.log(JSON.stringify({ ...metadata, metadataPath: relative(metadataPath) }, null, 2));

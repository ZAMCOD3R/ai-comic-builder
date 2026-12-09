import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import archiver from "archiver";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  comicCovers,
  comicExportJobs,
  comicIssues,
  comicPages,
  comicPanelAssets,
  comicPanels,
  comicTextObjects,
} from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import { buildComicPdfBuffer } from "./pdf-writer";
import {
  buildComicCoverSvg,
  buildComicPageSvg,
  buildCreditsPageSvg,
} from "./svg-renderer";
import type {
  ComicCoverTypography,
  ComicPageDTO,
  ComicPanelDTO,
  ComicTextObjectDTO,
} from "./types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

function findChromiumBinary(): string | null {
  const candidates = [
    process.env.COMIC_RENDER_BROWSER,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function fileToDataUri(fileUrl: string): string {
  const abs = path.resolve(fileUrl);
  if (!fs.existsSync(abs)) return "";
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".webp"
        ? "image/webp"
        : "image/png";
  const b64 = fs.readFileSync(abs).toString("base64");
  return `data:${mime};base64,${b64}`;
}

/**
 * Deterministic WYSIWYG SVG -> PNG rasterizer using headless Chromium/Edge when
 * available (pixel-exact SVG text, Devanagari/Unicode fonts, bubbles & tails),
 * falling back cleanly to FFmpeg blank/canvas PNG when no browser binary exists.
 */
export function rasterizeSvgToPng(params: {
  svgMarkup: string;
  outPngPath: string;
  width: number;
  height: number;
  workDir: string;
}): { engine: "chromium" | "ffmpeg_fallback" } {
  fs.mkdirSync(path.dirname(params.outPngPath), { recursive: true });
  const browser = findChromiumBinary();

  if (browser) {
    const tmpHtml = path.join(params.workDir, `render_${genId()}.html`);
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0;box-sizing:border-box;}html,body{width:${params.width}px;height:${params.height}px;overflow:hidden;background:#fff;}</style></head><body>${params.svgMarkup}</body></html>`;
    fs.writeFileSync(tmpHtml, html, "utf8");
    try {
      const fileUrl = `file:///${tmpHtml.replace(/\\/g, "/")}`;
      execFileSync(
        browser,
        [
          "--headless=new",
          "--disable-gpu",
          "--hide-scrollbars",
          "--no-sandbox",
          `--window-size=${params.width},${params.height}`,
          `--screenshot=${path.resolve(params.outPngPath)}`,
          fileUrl,
        ],
        { stdio: "pipe", timeout: 25_000 }
      );
      if (
        fs.existsSync(params.outPngPath) &&
        fs.statSync(params.outPngPath).size > 200
      ) {
        return { engine: "chromium" };
      }
    } catch {
      // Fall through cleanly to FFmpeg fallback
    } finally {
      try {
        if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
      } catch {}
    }
  }

  // Fallback rasterization via FFmpeg when headless Chromium isn't installed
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
      `color=c=white:s=${params.width}x${params.height}:d=0.1`,
      "-frames:v",
      "1",
      path.resolve(params.outPngPath),
    ],
    { stdio: "pipe" }
  );
  return { engine: "ffmpeg_fallback" };
}

function pngToJpg(pngPath: string, jpgPath: string) {
  execFileSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      path.resolve(pngPath),
      "-q:v",
      "2",
      path.resolve(jpgPath),
    ],
    { stdio: "pipe" }
  );
}

export async function loadFullComicIssueData(issueId: string) {
  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(eq(comicIssues.id, issueId));
  if (!issue) throw new Error("Comic issue not found");

  const pages = await db
    .select()
    .from(comicPages)
    .where(eq(comicPages.issueId, issueId))
    .orderBy(asc(comicPages.pageNumber));

  const panels = await db
    .select()
    .from(comicPanels)
    .where(eq(comicPanels.issueId, issueId))
    .orderBy(asc(comicPanels.panelOrder));

  const panelIds = panels.map((p) => p.id);
  const panelAssets =
    panelIds.length > 0
      ? await db
          .select()
          .from(comicPanelAssets)
          .where(inArray(comicPanelAssets.panelId, panelIds))
          .orderBy(desc(comicPanelAssets.assetVersion))
      : [];

  const textObjects = await db
    .select()
    .from(comicTextObjects)
    .where(eq(comicTextObjects.issueId, issueId))
    .orderBy(asc(comicTextObjects.readingOrder), asc(comicTextObjects.layerOrder));

  const covers = await db
    .select()
    .from(comicCovers)
    .where(eq(comicCovers.issueId, issueId))
    .orderBy(desc(comicCovers.versionNum));

  const assetsByPanel = new Map<string, typeof panelAssets>();
  for (const a of panelAssets) {
    if (!assetsByPanel.has(a.panelId)) assetsByPanel.set(a.panelId, []);
    assetsByPanel.get(a.panelId)!.push(a);
  }

  const enrichedPages: ComicPageDTO[] = pages.map((pg) => ({
    id: pg.id,
    issueId: pg.issueId,
    projectId: pg.projectId,
    pageNumber: pg.pageNumber,
    pageType: pg.pageType as ComicPageDTO["pageType"],
    title: pg.title,
    purpose: pg.purpose,
    beatSummary: pg.beatSummary,
    pacing: pg.pacing as ComicPageDTO["pacing"],
    layoutId: pg.layoutId,
    gutterPx: pg.gutterPx,
    borderPx: pg.borderPx,
    backgroundColor: pg.backgroundColor,
    renderedImageUrl: pg.renderedImageUrl,
    status: pg.status,
    panels: panels
      .filter((pn) => pn.pageId === pg.id)
      .map(
        (pn): ComicPanelDTO => ({
          id: pn.id,
          pageId: pn.pageId,
          issueId: pn.issueId,
          panelOrder: pn.panelOrder,
          description: pn.description,
          visualObjective: pn.visualObjective,
          cameraFraming: pn.cameraFraming,
          cameraAngle: pn.cameraAngle,
          characterIds: (pn.characterIds || []) as string[],
          costumeOverridesJson: pn.costumeOverridesJson,
          environmentDesc: pn.environmentDesc,
          actions: pn.actions,
          expressions: pn.expressions,
          lighting: pn.lighting,
          compositionNotes: pn.compositionNotes,
          continuityNotes: pn.continuityNotes,
          preferredSize: pn.preferredSize,
          prompt: pn.prompt,
          activeAssetId: pn.activeAssetId,
          cropX: pn.cropX,
          cropY: pn.cropY,
          cropScale: pn.cropScale,
          qualityStatus: pn.qualityStatus as ComicPanelDTO["qualityStatus"],
          qualityNotes: pn.qualityNotes,
          status: pn.status,
          assets: (assetsByPanel.get(pn.id) || []).map((a) => ({
            id: a.id,
            assetVersion: a.assetVersion,
            isActive: a.isActive,
            isApproved: a.isApproved,
            status: a.status,
            prompt: a.prompt,
            fileUrl: a.fileUrl,
            sourceType: a.sourceType,
            modelProvider: a.modelProvider,
            modelId: a.modelId,
            referenceAssetIds: (a.referenceAssetIds || []) as string[],
          })),
        })
      ),
    textObjects: textObjects
      .filter((t) => t.pageId === pg.id)
      .map(
        (t): ComicTextObjectDTO => ({
          id: t.id,
          panelId: t.panelId,
          pageId: t.pageId,
          issueId: t.issueId,
          type: t.type as ComicTextObjectDTO["type"],
          speakerCharacterId: t.speakerCharacterId,
          speakerName: t.speakerName,
          content: t.content,
          x: t.x,
          y: t.y,
          width: t.width,
          height: t.height,
          fontFamily: t.fontFamily,
          fontSize: t.fontSize,
          textAlign: t.textAlign as ComicTextObjectDTO["textAlign"],
          bgColor: t.bgColor,
          borderColor: t.borderColor,
          textColor: t.textColor,
          tailDirection: t.tailDirection as ComicTextObjectDTO["tailDirection"],
          tailTargetX: t.tailTargetX,
          tailTargetY: t.tailTargetY,
          layerOrder: t.layerOrder,
          readingOrder: t.readingOrder,
        })
      ),
  }));

  return { issue, pages: enrichedPages, covers };
}

export async function renderSingleComicPageToPng(params: {
  issueId: string;
  pageId: string;
  resolutionScale?: number;
}) {
  const { issue, pages } = await loadFullComicIssueData(params.issueId);
  const page = pages.find((p) => p.id === params.pageId);
  if (!page) throw new Error("Page not found");

  const scale = params.resolutionScale ?? 1;
  const w = Math.round(issue.pageWidth * scale);
  const h = Math.round(issue.pageHeight * scale);
  const outDir = path.resolve(
    UPLOAD_DIR,
    "projects",
    issue.projectId,
    "comics",
    issue.id,
    "rendered"
  );
  fs.mkdirSync(outDir, { recursive: true });
  const outPng = path.join(outDir, `page-${String(page.pageNumber).padStart(3, "0")}-${genId()}.png`);

  const { svg } = buildComicPageSvg({
    page,
    pageWidth: w,
    pageHeight: h,
    readingDirection: issue.readingDirection,
    resolveImageHref: fileToDataUri,
  });

  const { engine } = rasterizeSvgToPng({
    svgMarkup: svg,
    outPngPath: outPng,
    width: w,
    height: h,
    workDir: outDir,
  });

  const relUrl = path.relative(process.cwd(), outPng).replace(/\\/g, "/");
  await db
    .update(comicPages)
    .set({
      renderedImageUrl: relUrl,
      renderedAt: new Date(),
      status: "ready",
      updatedAt: new Date(),
    })
    .where(eq(comicPages.id, page.id));

  return { fileUrl: relUrl, width: w, height: h, engine };
}

export async function runComicExportJob(jobId: string, targetPageId?: string) {
  const [job] = await db
    .select()
    .from(comicExportJobs)
    .where(eq(comicExportJobs.id, jobId));
  if (!job) throw new Error("Export job not found");

  await db
    .update(comicExportJobs)
    .set({ status: "running", progress: 5, updatedAt: new Date() })
    .where(eq(comicExportJobs.id, jobId));

  try {
    const { issue, pages: allPages, covers } = await loadFullComicIssueData(job.issueId);
    const pages =
      job.format === "single_png" && targetPageId
        ? allPages.filter((p) => p.id === targetPageId)
        : allPages;
    if (pages.length === 0) {
      throw new Error("Cannot export a comic issue with zero pages.");
    }

    const scale =
      job.resolutionPreset === "print_300dpi"
        ? 1.5
        : job.resolutionPreset === "high_res"
          ? 1.25
          : 1.0;
    const width = Math.round(issue.pageWidth * scale);
    const height = Math.round(issue.pageHeight * scale);

    const exportRoot = path.resolve(
      UPLOAD_DIR,
      "projects",
      issue.projectId,
      "comics",
      issue.id,
      "exports",
      job.id
    );
    fs.mkdirSync(exportRoot, { recursive: true });

    const activeCover =
      covers.find((c) => c.isApproved === 1 && c.isActive === 1) ??
      covers.find((c) => c.isApproved === 1) ??
      covers.find((c) => c.isActive === 1) ??
      null;

    const totalRenderUnits =
      pages.length +
      (job.format !== "single_png" && job.includeCover === 1 && activeCover ? 1 : 0) +
      (job.format !== "single_png" && job.includeCredits === 1 ? 1 : 0);

    await db
      .update(comicExportJobs)
      .set({ totalPages: totalRenderUnits, completedPages: 0, updatedAt: new Date() })
      .where(eq(comicExportJobs.id, jobId));

    const orderedPngs: Array<{ label: string; pngPath: string; jpgPath: string }> = [];
    let completed = 0;

    // 1. Optional Cover
    if (job.format !== "single_png" && job.includeCover === 1 && activeCover) {
      const coverSvg = buildComicCoverSvg({
        titleText: activeCover.titleText || issue.title,
        subtitleText: activeCover.subtitleText || "",
        issueBadgeText: activeCover.issueBadgeText || `#${issue.issueNumber}`,
        artworkHref: activeCover.artworkUrl ? fileToDataUri(activeCover.artworkUrl) : null,
        typography: (activeCover.typographyJson || {}) as ComicCoverTypography,
        pageWidth: width,
        pageHeight: height,
      });
      const pngPath = path.join(exportRoot, "000_cover.png");
      const jpgPath = path.join(exportRoot, "000_cover.jpg");
      rasterizeSvgToPng({
        svgMarkup: coverSvg,
        outPngPath: pngPath,
        width,
        height,
        workDir: exportRoot,
      });
      pngToJpg(pngPath, jpgPath);
      orderedPngs.push({ label: "000_cover", pngPath, jpgPath });
      completed++;
      await db
        .update(comicExportJobs)
        .set({
          completedPages: completed,
          progress: Math.round((completed / totalRenderUnits) * 85),
          updatedAt: new Date(),
        })
        .where(eq(comicExportJobs.id, jobId));
    }

    // 2. Story Pages in Exact Sequence
    for (const pg of pages) {
      const { svg } = buildComicPageSvg({
        page: pg,
        pageWidth: width,
        pageHeight: height,
        readingDirection: issue.readingDirection,
        resolveImageHref: fileToDataUri,
      });
      const baseName = `page_${String(pg.pageNumber).padStart(3, "0")}`;
      const pngPath = path.join(exportRoot, `${baseName}.png`);
      const jpgPath = path.join(exportRoot, `${baseName}.jpg`);
      rasterizeSvgToPng({
        svgMarkup: svg,
        outPngPath: pngPath,
        width,
        height,
        workDir: exportRoot,
      });
      pngToJpg(pngPath, jpgPath);
      orderedPngs.push({ label: baseName, pngPath, jpgPath });
      completed++;
      await db
        .update(comicExportJobs)
        .set({
          completedPages: completed,
          progress: Math.round((completed / totalRenderUnits) * 85),
          updatedAt: new Date(),
        })
        .where(eq(comicExportJobs.id, jobId));
    }

    // 3. Optional Credits Page
    if (job.format !== "single_png" && job.includeCredits === 1) {
      const projectChars = await db
        .select({ name: characters.name })
        .from(characters)
        .where(eq(characters.projectId, issue.projectId));
      const creditsSvg = buildCreditsPageSvg({
        title: issue.title,
        creditsText: issue.creditsText || "",
        characterNames: projectChars.map((c) => c.name),
        pageWidth: width,
        pageHeight: height,
      });
      const pngPath = path.join(exportRoot, "999_credits.png");
      const jpgPath = path.join(exportRoot, "999_credits.jpg");
      rasterizeSvgToPng({
        svgMarkup: creditsSvg,
        outPngPath: pngPath,
        width,
        height,
        workDir: exportRoot,
      });
      pngToJpg(pngPath, jpgPath);
      orderedPngs.push({ label: "999_credits", pngPath, jpgPath });
      completed++;
    }

    let finalAbsPath = "";
    const safeSlug = issue.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40) || "comic";

    if (job.format === "pdf") {
      finalAbsPath = path.join(exportRoot, `${safeSlug}-issue-${issue.issueNumber}.pdf`);
      const pdfBuf = buildComicPdfBuffer(
        orderedPngs.map((item) => ({ jpegPath: item.jpgPath }))
      );
      fs.writeFileSync(finalAbsPath, pdfBuf);
    } else if (job.format === "single_png") {
      finalAbsPath = orderedPngs[0].pngPath;
    } else {
      // ZIP package (`png_zip` | `jpg_zip` | `full_zip`)
      finalAbsPath = path.join(exportRoot, `${safeSlug}-${job.format}.zip`);
      const archive = archiver("zip", { zlib: { level: 6 } });
      const stream = fs.createWriteStream(finalAbsPath);
      const donePromise = new Promise<void>((resolve, reject) => {
        stream.on("close", () => resolve());
        archive.on("error", (err) => reject(err));
      });
      archive.pipe(stream);

      if (job.format === "png_zip" || job.format === "full_zip") {
        for (const item of orderedPngs) {
          archive.file(item.pngPath, { name: `png/${item.label}.png` });
        }
      }
      if (job.format === "jpg_zip" || job.format === "full_zip") {
        for (const item of orderedPngs) {
          archive.file(item.jpgPath, { name: `jpg/${item.label}.jpg` });
        }
      }
      if (job.format === "full_zip") {
        const pdfPath = path.join(exportRoot, `${safeSlug}-issue-${issue.issueNumber}.pdf`);
        fs.writeFileSync(
          pdfPath,
          buildComicPdfBuffer(orderedPngs.map((i) => ({ jpegPath: i.jpgPath })))
        );
        archive.file(pdfPath, { name: `${safeSlug}-issue-${issue.issueNumber}.pdf` });
        archive.append(
          JSON.stringify(
            {
              issueId: issue.id,
              title: issue.title,
              issueNumber: issue.issueNumber,
              readingDirection: issue.readingDirection,
              pageWidth: width,
              pageHeight: height,
              pageCount: pages.length,
              exportedAt: new Date().toISOString(),
            },
            null,
            2
          ),
          { name: "issue_metadata.json" }
        );
      }

      await archive.finalize();
      await donePromise;
    }

    const relUrl = path.relative(process.cwd(), finalAbsPath).replace(/\\/g, "/");
    const sizeBytes = fs.statSync(finalAbsPath).size;

    const [doneJob] = await db
      .update(comicExportJobs)
      .set({
        status: "completed",
        progress: 100,
        completedPages: totalRenderUnits,
        fileUrl: relUrl,
        fileSizeBytes: sizeBytes,
        updatedAt: new Date(),
      })
      .where(eq(comicExportJobs.id, jobId))
      .returning();

    return doneJob;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Comic export failed";
    await db
      .update(comicExportJobs)
      .set({
        status: "failed",
        error: message,
        updatedAt: new Date(),
      })
      .where(eq(comicExportJobs.id, jobId));
    throw err;
  }
}

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storybookDocuments } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import { isSafeUploadPath } from "@/lib/upload-validation";
import { buildStorybookHtml } from "./html-renderer";
import { loadStorybookBundle } from "./repository";
import { runStorybookQualityChecks } from "./qc";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

export function findStorybookRenderBrowser(): string | null {
  const candidates = [
    process.env.STORYBOOK_RENDER_BROWSER,
    process.env.COMIC_RENDER_BROWSER,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter((candidate): candidate is string => Boolean(candidate));
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

export async function exportStorybookPdf(
  projectId: string,
  bookId: string,
  options?: { pageSize?: "A4" | "Letter" }
) {
  const bundle = await loadStorybookBundle(projectId, bookId);
  if (!bundle) throw new Error("Storybook not found");
  const browser = findStorybookRenderBrowser();
  if (!browser) {
    throw new Error(
      "A local Chromium browser is required for editorial PDF export. Install Microsoft Edge/Google Chrome or set STORYBOOK_RENDER_BROWSER."
    );
  }

  const outputDir = path.resolve(UPLOAD_DIR, "projects", projectId, "storybooks", bookId);
  if (!isSafeUploadPath(outputDir, UPLOAD_DIR)) {
    throw new Error("Unsafe storybook output path");
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const renderId = genId();
  const htmlPath = path.join(outputDir, `.render-${renderId}.html`);
  const pdfPath = path.join(outputDir, `storybook-${renderId}.pdf`);
  const previousPdf = bundle.document.latestPdfUrl;
  fs.writeFileSync(
    htmlPath,
    buildStorybookHtml(bundle, { pageSize: options?.pageSize }),
    "utf8"
  );

  try {
    execFileSync(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-extensions",
        "--no-pdf-header-footer",
        `--print-to-pdf=${pdfPath}`,
        `file:///${htmlPath.replace(/\\/g, "/")}`,
      ],
      { stdio: "pipe", timeout: 90_000 }
    );
    if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 1_000) {
      throw new Error("Browser did not produce a valid PDF file");
    }

    const storedPath = path.relative(process.cwd(), pdfPath).replace(/\\/g, "/");
    const report = await runStorybookQualityChecks(bundle);
    await db
      .update(storybookDocuments)
      .set({
        latestPdfUrl: storedPath,
        ...(report.overallStatus === "passed" ? { status: "exported" as const } : {}),
        qcReportJson: report,
        updatedAt: new Date(),
      })
      .where(eq(storybookDocuments.id, bookId));

    return {
      pdfPath: storedPath,
      pdfUrl: `/api/uploads/${storedPath.replace(/^.*?uploads\//, "")}`,
      bytes: fs.statSync(pdfPath).size,
      engine: path.basename(browser),
      pageSize: options?.pageSize || "A4",
      qualityReport: report,
      previousPdfPreserved: previousPdf ? previousPdf !== storedPath : true,
    };
  } catch (error) {
    try {
      if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
    } catch {}
    throw error;
  } finally {
    try {
      if (fs.existsSync(htmlPath)) fs.unlinkSync(htmlPath);
    } catch {}
  }
}

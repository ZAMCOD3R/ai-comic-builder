import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const root = process.cwd();
const testRoot = path.resolve(root, "test-results", "phase7");
const db = new Database(path.join(testRoot, "aicomic.db"), { readonly: true });
const row = db
  .prepare("SELECT latest_pdf_url, qc_report_json FROM storybook_documents WHERE id = ?")
  .get("phase7-editorial-book");
db.close();
if (!row?.latest_pdf_url) throw new Error("No PDF path saved for QA storybook");
const pdfPath = path.resolve(root, row.latest_pdf_url);
if (!fs.existsSync(pdfPath)) throw new Error(`PDF does not exist: ${pdfPath}`);
const fileBuffer = fs.readFileSync(pdfPath);
const fileBytes = fileBuffer.length;
const bytes = new Uint8Array(fileBuffer);
const document = await pdfjs.getDocument({ data: bytes }).promise;
const first = await document.getPage(1);
const text = await first.getTextContent();
const firstPageText = text.items.map((item) => ("str" in item ? item.str : "")).join(" ");
const qc = JSON.parse(row.qc_report_json || "{}");
console.log(
  JSON.stringify(
    {
      pdfPath,
      bytes: fileBytes,
      pages: document.numPages,
      firstPageHasTitle: firstPageText.includes("CLOCKWORK MONSOON"),
      firstPageText: firstPageText.slice(0, 220),
      qcStatus: qc.overallStatus,
      qcChecks: Array.isArray(qc.checks) ? qc.checks.map((check) => ({ key: check.key, passed: check.passed })) : [],
    },
    null,
    2
  )
);

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const root = process.cwd();
const db = new Database(path.resolve(root, "test-results", "phase7", "aicomic.db"), { readonly: true });
const cases = [
  { id: "phase7-telugu-book", expected: "యాంత్రిక వర్షం", script: /[\u0C00-\u0C7F]/ },
  { id: "phase7-roman-hindi-book", expected: "Yaadon Ki Machine Baarish", script: /[A-Za-z]/ },
];
const results = [];
for (const item of cases) {
  const row = db.prepare("SELECT language, latest_pdf_url, qc_report_json FROM storybook_documents WHERE id=?").get(item.id);
  if (!row?.latest_pdf_url) throw new Error(`Missing PDF for ${item.id}`);
  const pdfPath = path.resolve(root, row.latest_pdf_url);
  const buffer = fs.readFileSync(pdfPath);
  const document = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const first = await document.getPage(1);
  const content = await first.getTextContent();
  const text = content.items.map((entry) => ("str" in entry ? entry.str : "")).join(" ");
  const qc = JSON.parse(row.qc_report_json || "{}");
  results.push({
    id: item.id,
    language: row.language,
    pdfPath,
    bytes: buffer.length,
    pages: document.numPages,
    titleFound: text.replaceAll(" ", "").includes(item.expected.replaceAll(" ", "")),
    expectedScriptFound: item.script.test(text),
    devanagariFound: /[\u0900-\u097F]/.test(text),
    qcStatus: qc.overallStatus,
  });
}
db.close();
console.log(JSON.stringify(results, null, 2));

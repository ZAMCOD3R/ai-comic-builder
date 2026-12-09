import fs from "node:fs";

function readJpegDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error("Invalid JPEG buffer for PDF embedding");
  }
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0 (0xC0), SOF1 (0xC1), SOF2 (0xC2)
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    offset += 2 + segLen;
  }
  throw new Error("Could not parse JPEG dimensions for PDF");
}

export interface PdfPageInput {
  jpegPath: string;
}

/**
 * Pure TypeScript PDF 1.4 multi-page generator embedding full-bleed JPEG XObjects.
 * Produces compact, spec-compliant PDF files with zero unexpected white margins
 * and exact page order/orientation readable by pdfjs-dist and standard viewers.
 */
export function buildComicPdfBuffer(pages: PdfPageInput[]): Buffer {
  if (pages.length === 0) {
    throw new Error("Cannot export a PDF with 0 pages");
  }

  const objects: Array<Buffer | string> = [];
  const addObject = (body: Buffer | string) => {
    objects.push(body);
    return objects.length; // 1-based PDF object ID
  };

  // Reserve obj 1 (Catalog) and obj 2 (Pages) cleanly after building page objects
  const catalogId = addObject("");
  const pagesId = addObject("");
  const pageIds: number[] = [];

  for (const p of pages) {
    const jpegBuf = fs.readFileSync(p.jpegPath);
    const { width, height } = readJpegDimensions(jpegBuf);
    // 150 DPI digital points mapping keeps page sizes Crisp and standard (~576x864 pt)
    const ptW = Number(((width * 72) / 150).toFixed(2));
    const ptH = Number(((height * 72) / 150).toFixed(2));

    const imgHeader = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n`,
      "ascii"
    );
    const imgFooter = Buffer.from("\nendstream", "ascii");
    const imgId = addObject(Buffer.concat([imgHeader, jpegBuf, imgFooter]));

    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentId = addObject(
      `<< /Length ${Buffer.byteLength(contentStream, "ascii")} >>\nstream\n${contentStream}endstream`
    );

    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n", "binary")];
  const offsets: number[] = [0];
  let bytePos = chunks[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(bytePos);
    const prefix = Buffer.from(`${i + 1} 0 obj\n`, "ascii");
    const body =
      typeof objects[i] === "string"
        ? Buffer.from(objects[i] as string, "ascii")
        : (objects[i] as Buffer);
    const suffix = Buffer.from("\nendobj\n", "ascii");
    chunks.push(prefix, body, suffix);
    bytePos += prefix.length + body.length + suffix.length;
  }

  const xrefStart = bytePos;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n `);
  }
  const trailer = `${xrefLines.join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(trailer, "ascii"));

  return Buffer.concat(chunks);
}

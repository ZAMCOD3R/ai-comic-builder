import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { isSafeUploadPath } from "@/lib/upload-validation";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

const MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".srt": "application/x-subrip; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
};

async function resolveUpload(
  params: Promise<{ path: string[] }>
): Promise<
  | { ok: true; filePath: string; size: number; contentType: string }
  | { ok: false; response: NextResponse }
> {
  const { path: segments } = await params;
  const filePath = path.resolve(uploadDir, ...segments);
  if (!isSafeUploadPath(filePath, uploadDir)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }
  if (!stat.isFile()) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }

  return {
    ok: true,
    filePath,
    size: stat.size,
    contentType:
      MIME_TYPES[path.extname(filePath).toLowerCase()] ||
      "application/octet-stream",
  };
}

function commonHeaders(size: number, contentType: string): HeadersInit {
  return {
    "Accept-Ranges": "bytes",
    "Content-Length": String(size),
    "Content-Type": contentType,
    "Cache-Control": "private, max-age=0, must-revalidate",
  };
}

export async function HEAD(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolved = await resolveUpload(params);
  if (!resolved.ok) return resolved.response;
  return new NextResponse(null, {
    status: 200,
    headers: commonHeaders(resolved.size, resolved.contentType),
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolved = await resolveUpload(params);
  if (!resolved.ok) return resolved.response;

  const range = request.headers.get("range");
  if (!range) {
    const stream = fs.createReadStream(resolved.filePath);
    return new NextResponse(
      Readable.toWeb(stream) as ReadableStream<Uint8Array>,
      {
        status: 200,
        headers: commonHeaders(resolved.size, resolved.contentType),
      }
    );
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${resolved.size}` },
    });
  }

  const requestedStart = match[1] ? Number(match[1]) : undefined;
  const requestedEnd = match[2] ? Number(match[2]) : undefined;
  let start: number;
  let end: number;
  if (requestedStart === undefined) {
    const suffixLength = requestedEnd ?? 0;
    if (suffixLength <= 0) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${resolved.size}` },
      });
    }
    start = Math.max(0, resolved.size - suffixLength);
    end = resolved.size - 1;
  } else {
    start = requestedStart;
    end = requestedEnd ?? resolved.size - 1;
  }

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    start >= resolved.size
  ) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${resolved.size}` },
    });
  }
  end = Math.min(end, resolved.size - 1);
  const contentLength = end - start + 1;
  const stream = fs.createReadStream(resolved.filePath, { start, end });
  return new NextResponse(
    Readable.toWeb(stream) as ReadableStream<Uint8Array>,
    {
      status: 206,
      headers: {
        ...commonHeaders(contentLength, resolved.contentType),
        "Content-Range": `bytes ${start}-${end}/${resolved.size}`,
      },
    }
  );
}

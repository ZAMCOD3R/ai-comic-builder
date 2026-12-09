import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { loadStorybookBundle } from "@/lib/storybook/repository";
import { buildStorybookHtml } from "@/lib/storybook/html-renderer";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const bookId = url.searchParams.get("bookId") || undefined;
  const pageSize = url.searchParams.get("pageSize") === "Letter" ? "Letter" : "A4";
  const bundle = await loadStorybookBundle(projectId, bookId);
  if (!bundle) {
    return NextResponse.json({ error: "Storybook not found" }, { status: 404 });
  }

  const html = buildStorybookHtml(bundle, { pageSize });
  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

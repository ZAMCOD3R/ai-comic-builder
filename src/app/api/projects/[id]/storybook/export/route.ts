import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { exportStorybookPdf } from "@/lib/storybook/pdf-exporter";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    bookId?: string;
    pageSize?: "A4" | "Letter";
  };
  if (!body.bookId) {
    return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await exportStorybookPdf(projectId, body.bookId, {
        pageSize: body.pageSize === "Letter" ? "Letter" : "A4",
      })
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "PDF export failed" },
      { status: 422 }
    );
  }
}

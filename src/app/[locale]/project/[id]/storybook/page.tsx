"use client";

import { use } from "react";
import { TheoryNav } from "@/components/theory/theory-nav";
import { StorybookStudio } from "@/components/storybook/storybook-studio";

export default function StorybookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="flex flex-1">
      <TheoryNav projectId={id} />
      <main className="min-w-0 flex-1 bg-[--background] p-4 pb-24 sm:p-6 lg:p-8 lg:pb-12">
        <StorybookStudio projectId={id} />
      </main>
    </div>
  );
}

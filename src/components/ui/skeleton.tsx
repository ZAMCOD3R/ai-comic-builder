import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-xl bg-[#EAECEF]",
        className
      )}
    />
  );
}

export function BentoCardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="bento-card p-5 space-y-3" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-xl" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-2.5 w-1/3" />
        </div>
      </div>
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton key={idx} className="h-3 w-full" />
      ))}
    </div>
  );
}

export function CharacterStudioSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading Character Studio">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-3.5 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-xl" />
          <Skeleton className="h-9 w-44 rounded-xl" />
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <div className="space-y-2.5">
          <Skeleton className="h-9 w-full rounded-xl" />
          <BentoCardSkeleton lines={1} />
          <BentoCardSkeleton lines={1} />
          <BentoCardSkeleton lines={1} />
        </div>
        <div className="space-y-4">
          <BentoCardSkeleton lines={5} />
          <BentoCardSkeleton lines={4} />
        </div>
      </div>
    </div>
  );
}

export function ComicStudioSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading Comic Studio">
      <BentoCardSkeleton lines={4} />
      <div className="grid gap-4 md:grid-cols-2">
        <BentoCardSkeleton lines={3} />
        <BentoCardSkeleton lines={3} />
      </div>
    </div>
  );
}

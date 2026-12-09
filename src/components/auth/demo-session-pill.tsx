"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { LogOut, User } from "lucide-react";

export function DemoSessionPill() {
  const router = useRouter();
  const locale = useLocale();
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/demo")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.session?.name) setName(data.session.name);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace(`/${locale}/login`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (!name) return null;

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-[#E8EAED] bg-[#F7F8FA] px-2.5 py-1 text-xs">
      <User className="h-3.5 w-3.5 text-[#667085]" />
      <span className="hidden max-w-[110px] truncate font-medium text-[#171717] sm:inline">
        {name}
      </span>
      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={busy}
        title="Log out"
        aria-label="Log out"
        className="ml-0.5 flex h-6 items-center gap-1 rounded-lg px-1.5 text-[11px] font-medium text-[#667085] transition-colors hover:bg-white hover:text-red-600"
      >
        <LogOut className="h-3 w-3" />
        <span className="hidden md:inline">Logout</span>
      </button>
    </div>
  );
}

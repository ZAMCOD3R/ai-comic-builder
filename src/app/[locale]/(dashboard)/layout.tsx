import { getTranslations, getLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LogoIcon } from "@/components/logo";
import { DemoSessionPill } from "@/components/auth/demo-session-pill";
import Link from "next/link";
import { Settings, Wand2 } from "lucide-react";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations("common");
  const locale = await getLocale();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex h-14 flex-shrink-0 items-center justify-between border-b border-[--border-subtle] bg-white/85 backdrop-blur-xl px-4 lg:px-6">
        <Link href={`/${locale}`} className="flex items-center gap-2.5 group">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LogoIcon size={15} />
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-[--text-primary]">
            {t("appName")}
          </span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href={`/${locale}/settings/prompts`}
            className="flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
            title={t("promptTemplates")}
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Prompts</span>
          </Link>
          <Link
            href={`/${locale}/settings`}
            className="flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[--text-secondary] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
            aria-label="Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Settings</span>
          </Link>
          <LanguageSwitcher />
          <DemoSessionPill />
        </div>
      </header>
      <main className="flex-1 bg-[--background] p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}

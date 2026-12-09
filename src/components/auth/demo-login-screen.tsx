"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoIcon } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

export function DemoLoginScreen({ demoEnabled }: { demoEnabled: boolean }) {
  const router = useRouter();
  const locale = useLocale();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [name, setName] = useState("Creator Studio");
  const [email, setEmail] = useState("creator@zamcomic.local");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!demoEnabled) {
      toast.error("Development demo authentication is disabled in production.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: tab,
          name: name.trim() || "Demo Creator",
          email: email.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed");
      toast.success(`Welcome, ${data.session?.name || "Creator"}!`);
      router.replace(`/${locale}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#171717] flex flex-col">
      <header className="flex h-14 items-center justify-between border-b border-[#E8EAED] bg-white/85 px-6 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LogoIcon size={16} />
          </div>
          <span className="font-display text-sm font-bold tracking-tight">
            ZAM AI Comic Builder Pro
          </span>
        </div>
        <LanguageSwitcher />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid w-full gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          {/* Left Showcase Panel */}
          <section className="space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E8EAED] bg-white px-3.5 py-1.5 text-xs font-medium text-[#667085] shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Editorial Comic & Visual Storybook Studio
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-4xl font-bold tracking-tight text-[#171717] sm:text-5xl leading-[1.1]">
                Turn a short idea into an illustrated comic & print PDF.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#667085]">
                Write three lines or a full crossover theory. Build consistent character bibles, sequential panels, and magazine-grade storybooks in English, Telugu, and Roman Hindi.
              </p>
            </div>

            {/* Bento Feature Preview */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="bento-card p-4 space-y-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="text-xs font-semibold text-[#171717]">Theory → Story</p>
                <p className="text-[11px] leading-relaxed text-[#667085]">
                  Creative twists, structured plot beats, and Gemini + Groq orchestration.
                </p>
              </div>
              <div className="bento-card p-4 space-y-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Users className="h-4 w-4" />
                </div>
                <p className="text-xs font-semibold text-[#171717]">Character Canon</p>
                <p className="text-[11px] leading-relaxed text-[#667085]">
                  Editable Character Bibles with locked Master Reference sheets.
                </p>
              </div>
              <div className="bento-card p-4 space-y-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
                  <BookOpen className="h-4 w-4" />
                </div>
                <p className="text-xs font-semibold text-[#171717]">Editorial PDF</p>
                <p className="text-[11px] leading-relaxed text-[#667085]">
                  White-paper layout preview, comic grids, and crisp A4/Letter PDF export.
                </p>
              </div>
            </div>
          </section>

          {/* Right Auth Card */}
          <section className="bento-card p-6 sm:p-8 shadow-[0_12px_36px_rgba(16,24,40,0.06)] animate-fade-up stagger-1">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#171717]">
                {tab === "login" ? "Welcome back" : "Create creator pass"}
              </h2>
              <p className="text-xs text-[#667085]">
                {demoEnabled
                  ? "Development Demo Mode active — instant local workspace access without a password."
                  : "Demo login is disabled for this production deployment."}
              </p>
            </div>

            {/* Tabs */}
            <div className="mt-5 grid grid-cols-2 rounded-xl bg-[#F2F4F7] p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab("login")}
                className={`rounded-lg py-2 transition-all ${
                  tab === "login"
                    ? "bg-white text-[#171717] shadow-xs font-semibold"
                    : "text-[#667085] hover:text-[#171717]"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => setTab("signup")}
                className={`rounded-lg py-2 transition-all ${
                  tab === "signup"
                    ? "bg-white text-[#171717] shadow-xs font-semibold"
                    : "text-[#667085] hover:text-[#171717]"
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="demo-name" className="text-xs font-medium text-[#344054]">
                  {tab === "login" ? "Creator Display Name" : "Choose Workspace Name"}
                </Label>
                <Input
                  id="demo-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Creator Studio"
                  className="h-10 rounded-xl border-[#E8EAED] bg-white"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="demo-email" className="text-xs font-medium text-[#344054]">
                  Email (optional in local demo)
                </Label>
                <Input
                  id="demo-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="creator@zamcomic.local"
                  className="h-10 rounded-xl border-[#E8EAED] bg-white"
                />
              </div>

              <Button
                type="submit"
                disabled={!demoEnabled || submitting}
                className="h-11 w-full rounded-xl text-sm font-semibold shadow-sm transition-transform active:scale-[0.99]"
              >
                {submitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="mr-2 h-4 w-4" />
                )}
                {tab === "login" ? "Enter Studio (Demo Login)" : "Start Demo Workspace"}
              </Button>
            </form>

            <div className="mt-5 rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3 text-[11px] text-[#667085] space-y-1">
              <p className="flex items-center gap-1.5 font-semibold text-[#171717]">
                {demoEnabled ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                )}
                {demoEnabled ? "Local Demo Auth Active (DEMO_AUTH_ENABLED=true)" : "Production Protection Active"}
              </p>
              <p className="leading-relaxed">
                Your existing local SQLite projects remain intact across login and logout. Never enable passwordless demo mode on a public multi-tenant server without auth & quotas.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

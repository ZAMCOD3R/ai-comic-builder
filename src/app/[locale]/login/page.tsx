import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { DEMO_SESSION_COOKIE, isDemoAuthEnabled, parseDemoSession } from "@/lib/demo-auth";
import { DemoLoginScreen } from "@/components/auth/demo-login-screen";

export default async function LoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const session = parseDemoSession(cookieStore.get(DEMO_SESSION_COOKIE)?.value);
  if (session) {
    redirect(`/${locale}`);
  }
  return <DemoLoginScreen demoEnabled={isDemoAuthEnabled()} />;
}

import { redirect } from "next/navigation";
import AuthCard from "@/components/admin/AuthCard";
import { adminCount, getCurrentAdmin } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if ((await adminCount()) === 0) redirect("/admin/setup");
  if (await getCurrentAdmin()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <AuthCard title="Admin sign in" subtitle="Manage templates, rules and site content.">
      <LoginForm next={next ?? ""} />
    </AuthCard>
  );
}

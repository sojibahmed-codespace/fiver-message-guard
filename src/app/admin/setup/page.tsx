import { redirect } from "next/navigation";
import AuthCard from "@/components/admin/AuthCard";
import { adminCount } from "@/lib/auth";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Create admin account", robots: { index: false } };

export default async function SetupPage() {
  if ((await adminCount()) > 0) redirect("/admin/login");
  return (
    <AuthCard title="Create the admin account" subtitle="This page is only available until the first admin is created.">
      <SetupForm />
    </AuthCard>
  );
}

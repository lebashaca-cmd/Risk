import type { Metadata } from "next";
import Dashboard from "@/components/dash/Dashboard";

export const metadata: Metadata = { title: "Server settings · Risk", robots: { index: false } };

export default async function ServerDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Dashboard guildId={id} />;
}

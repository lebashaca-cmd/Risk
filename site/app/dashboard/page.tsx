import type { Metadata } from "next";
import Dashboard from "@/components/dash/Dashboard";

export const metadata: Metadata = { title: "Dashboard · Risk", robots: { index: false } };

export default function DashboardPage() {
  return <Dashboard guildId={null} />;
}

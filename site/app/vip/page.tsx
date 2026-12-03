import type { Metadata } from "next";
import { PageShell } from "@/components/pages/PageShell";
import { VipPlans } from "@/components/pages/VipPlans";

export const metadata: Metadata = { title: "Risk VIP", description: "Extra tools for one server. Pay monthly, or once for good." };

export default function VipPage() {
  return (
    <PageShell wide title="Risk VIP" lede="Extra tools for one server. Pay monthly, or once for good.">
      <VipPlans />
    </PageShell>
  );
}

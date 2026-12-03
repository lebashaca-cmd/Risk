import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettings } from "@/components/pages/CookieSettings";
import { PageShell } from "@/components/pages/PageShell";

export const metadata: Metadata = { title: "Cookie settings · Risk" };

export default function CookiesPage() {
  return (
    <PageShell title="Cookie settings" lede="Risk keeps cookies to the minimum. Here is every one it can set.">
      <p className="text-sm text-white/45">For the full policy, read the <Link className="underline" href="/privacy">privacy policy</Link>.</p>
      <CookieSettings />
    </PageShell>
  );
}

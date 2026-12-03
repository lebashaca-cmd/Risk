import type { Metadata } from "next";
import { DocsSidebar } from "@/components/docs/DocsSidebar";

export const metadata: Metadata = { title: { default: "Docs · Risk", template: "%s · Risk docs" } };

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 pb-16 pt-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <DocsSidebar />
      {children}
    </div>
  );
}

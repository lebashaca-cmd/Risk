import { notFound } from "next/navigation";
import { DocPage } from "@/components/docs/DocPage";
import { getDoc } from "@/lib/docs";

export default function DocsIndex() {
  const doc = getDoc("");
  if (!doc) notFound();
  return <DocPage doc={doc} />;
}

import Link from "next/link";
import { DocBody } from "./DocBody";
import { docHref, neighbours, type DocPage as Doc } from "@/lib/docs";

export function DocPage({ doc }: { doc: Doc }) {
  const { prev, next } = neighbours(doc.slug);
  return (
    <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_13rem]">
      <main id="content" className="min-w-0">
        <article>
          <DocBody html={doc.html} />
        </article>
        <nav aria-label="Previous and next page" className="mt-12 flex justify-between gap-3">
          {prev ? <Link href={docHref(prev.slug)} className="rounded-xl border border-white/10 px-4 py-3 text-sm hover:bg-white/5"><span className="block text-xs text-white/40">Previous</span>{prev.title}</Link> : <span />}
          {next && <Link href={docHref(next.slug)} className="rounded-xl border border-white/10 px-4 py-3 text-right text-sm hover:bg-white/5"><span className="block text-xs text-white/40">Next</span>{next.title}</Link>}
        </nav>
        <p className="mt-8 text-xs text-white/35">Spotted something wrong or missing? Tell us in the <Link href="/support" className="underline">support server</Link>.</p>
      </main>
      {doc.toc.length > 1 && (
        <nav aria-label="On this page" className="hidden xl:sticky xl:top-4 xl:block xl:self-start">
          <p className="mb-2 text-xs font-medium text-white/40">On this page</p>
          <ul className="flex flex-col gap-1.5 border-l border-white/10 pl-3 text-sm">
            {doc.toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="text-white/50 hover:text-white">{t.title}</a></li>)}
          </ul>
        </nav>
      )}
    </div>
  );
}

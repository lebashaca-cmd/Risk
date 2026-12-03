import type { ReactNode } from "react";

export function PageShell({ title, lede, children, wide }: { title: string; lede?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main id="content" className={`mx-auto w-full px-4 pb-20 pt-10 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
      <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
      {lede && <p className="mt-3 text-lg text-white/60">{lede}</p>}
      <div className="mt-8">{children}</div>
    </main>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return <div className="docs-prose">{children}</div>;
}

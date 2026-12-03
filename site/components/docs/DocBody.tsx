"use client";

import { useEffect, useRef } from "react";

/** Renders a generated docs page. The HTML comes from our own docs build, not from users. */
export function DocBody({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const input = root.querySelector<HTMLInputElement>("[data-filter]");
    const list = root.querySelector<HTMLElement>("[data-filter-list]");
    if (!input || !list) return;
    const items = [...list.children] as HTMLElement[];
    const onInput = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      for (const el of items) {
        const hay = (el.dataset.search ?? el.textContent ?? "").toLowerCase();
        el.hidden = !words.every((w) => hay.includes(w));
      }
    };
    input.addEventListener("input", onInput);
    return () => input.removeEventListener("input", onInput);
  }, [html]);
  return <div ref={ref} className="docs-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

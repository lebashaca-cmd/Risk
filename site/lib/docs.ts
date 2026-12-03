import data from "@/data/docs.json";
import search from "@/data/docs-search.json";

export interface DocPage {
  slug: string;
  title: string;
  description: string;
  html: string;
  toc: { id: string; title: string }[];
}
export interface DocNavGroup {
  group: string;
  items: { slug: string; title: string }[];
}

export const docNav = data.nav as DocNavGroup[];
export const docPages = data.pages as DocPage[];
export const docSearch = search as { t: string; u: string; g: string; x: string }[];

export const getDoc = (slug: string) => docPages.find((p) => p.slug === slug);
export const docHref = (slug: string) => (slug ? `/docs/${slug}` : "/docs");

/** Previous and next page, following the sidebar order. */
export function neighbours(slug: string) {
  const flat = docNav.flatMap((g) => g.items);
  const i = flat.findIndex((p) => p.slug === slug);
  return { prev: i > 0 ? flat[i - 1] : null, next: i >= 0 && i < flat.length - 1 ? flat[i + 1] : null };
}

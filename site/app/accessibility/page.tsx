import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/pages/PageShell";

export const metadata: Metadata = { title: "Accessibility statement · Risk" };

export default function AccessibilityPage() {
  return (
    <PageShell title="Accessibility statement" lede="Risk's website should work for everyone, including people who use a keyboard, a screen reader, zoom or reduced motion.">
      <Prose>
        <p className="text-white/40">Last updated December 2026</p>
        <h2>Our aim</h2>
        <p>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 level AA on the public pages, the documentation and the dashboard.</p>
        <h2>What we&apos;ve built in</h2>
        <ul>
          <li>Every page has landmarks: a header, a main navigation, a main area, a footer and, in the documentation, a search region.</li>
          <li>Everything can be used with a keyboard, and the focused item has a visible outline.</li>
          <li>Text and controls keep a strong contrast against the dark background, and text can be zoomed to 200% without losing content.</li>
          <li>The dashboard&apos;s section tabs, switches, menus and variable suggestions work with the keyboard and are labelled for screen readers.</li>
          <li>Status messages, such as the toast that confirms a saved setting, are announced by screen readers.</li>
          <li>Pictures that carry meaning have text alternatives. Purely decorative pictures are hidden from screen readers.</li>
        </ul>
        <h2>Known gaps</h2>
        <p>We test with the keyboard, browser accessibility inspectors and automated checks, but we have not yet had an independent audit. Some dashboard screens with many settings are long and can be tiring to move through. Some decorative animations on the home page don&apos;t yet stop when your device asks for reduced motion. Content that comes from Discord, such as server names and icons, is shown as members wrote it, so it may lack text alternatives.</p>
        <h2>Tell us about a problem</h2>
        <p>If something on this site is hard to use, tell us in the <a href="/support">support server</a>. Say which page and what you were trying to do, and which device or assistive technology you use. We aim to reply within 7 days and to fix real barriers as soon as we can.</p>
      </Prose>
    </PageShell>
  );
}

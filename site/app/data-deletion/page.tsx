import type { Metadata } from "next";
import { DeletionForm } from "@/components/pages/DeletionForm";
import { PageShell, Prose } from "@/components/pages/PageShell";

export const metadata: Metadata = { title: "Delete my data · Risk" };

export default function DataDeletionPage() {
  return (
    <PageShell title="Delete my data" lede="Ask Risk to delete what it has saved about you, or to send you a copy.">
      <Prose>
        <p className="text-white/40">Last updated December 2026</p>
        <h2>What we delete</h2>
        <p>Everything Risk saved that is tied to your Discord user ID: coins, items, XP and levels, warnings, reminders, to-do lists, AFK notes, tickets you opened, reputation and similar saved data. The <a href="/privacy">privacy policy</a> lists all of it.</p>
        <h2>What we can&apos;t delete</h2>
        <p>Messages and transcripts that Risk posted in a Discord server (for example a ticket transcript in a staff channel) now live in that server and are controlled by its admins. Discord itself keeps its own data about you. Server-wide settings belong to the server owner, so a request about a whole server has to come from its owner.</p>
        <h2>How it works</h2>
        <ol>
          <li>Fill in the form below. You only need your Discord user ID. In Discord, turn on Developer Mode, then right-click your name and choose Copy User ID.</li>
          <li>Send the form. You get a reference number straight away. Keep it.</li>
          <li>Your request goes to the Risk owner in Discord. Anyone could type your ID into a form, so we may message you on Discord to check it&apos;s really you. We never ask for your password or token.</li>
          <li>For a copy, the bot sends it to your Discord DMs. For deletion, we delete everything Risk saved about you and tell you when it&apos;s done. Both happen within 30 days.</li>
        </ol>
        <p>Prefer to do it yourself? In any server with Risk, type <code>!mydata</code> to get a copy in a private message, or <code>!forgetme</code> to delete your data after confirming. No form needed.</p>
        <h2 id="request-form">Make a request</h2>
      </Prose>
      <DeletionForm />
    </PageShell>
  );
}

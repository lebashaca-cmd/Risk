"use client";

import { useEffect, useRef, ReactNode } from "react";
import Link from "next/link";
import { MdPrivacyTip } from "react-icons/md";
import { SUPPORT_URL } from "@/lib/links";

function FadeIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = "0";
    el.style.transform = "translateY(22px)";
    el.style.transition = `opacity 0.6s ease ${delay}ms, transform 0.6s ease ${delay}ms`;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.style.opacity = "1";
          el.style.transform = "translateY(0)";
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [delay]);

  return <div ref={ref}>{children}</div>;
}

function Section({ title, children, delay }: { title: string; children: ReactNode; delay?: number }) {
  return (
    <FadeIn delay={delay}>
      <div className="glass-panel p-7 space-y-3">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <div className="text-white/55 text-sm leading-relaxed space-y-3">{children}</div>
      </div>
    </FadeIn>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5 mt-1">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: "#b9a0ff" }} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <main className="relative pt-8 pb-24 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <FadeIn>
          <div className="mb-10">
            <h1 className="text-4xl font-medium text-gradient mb-2 flex items-center gap-3">
              <MdPrivacyTip />
              Privacy Policy
            </h1>
            <p className="text-white/50 text-sm">Last updated: 2026</p>
          </div>
        </FadeIn>

        <Section title="Overview" delay={50}>
          <p>
            Your privacy matters to us. This Privacy Policy explains what data Risk collects, how it is used, and how it is protected. By using Risk, you agree to the collection and use of information in accordance with this policy.
          </p>
        </Section>

        <Section title="Data We Collect" delay={100}>
          <p>Risk collects and stores only the minimal data required to operate its features. This includes:</p>
          <List items={[
            "Discord user IDs, server IDs, and channel IDs",
            "XP, level, and leaderboard data per server",
            "Moderation logs, warn records, and ticket transcripts",
            "Custom prefixes, bot settings, and server configuration",
            "Invite tracking data and voice channel statistics",
            "Giveaway entries and social command interactions",
          ]} />
          <p>We do not collect message content, passwords, email addresses, or any personally identifiable information beyond what Discord provides through its API.</p>
        </Section>

        <Section title="How We Use Your Data" delay={150}>
          <p>All data collected is used solely to provide and improve Risk's features. Specifically:</p>
          <List items={[
            "Server IDs and channel IDs are used to store per-server configuration",
            "User IDs are used for moderation records, XP tracking, and giveaway entries",
            "Ticket transcripts are stored to allow server admins to review support history",
            "Invite and voice data is used to power tracking and statistics commands",
          ]} />
          <p>We do not use your data for advertising, profiling, or any purpose outside of operating the bot.</p>
        </Section>

        <Section title="Data Sharing" delay={200}>
          <p>
            We do not sell, rent, trade, or share your data with any third parties. Your data is never distributed outside of the infrastructure required to run Risk.
          </p>
          <p>
            We may disclose data if required by law or to protect the rights and safety of users, but only to the extent necessary.
          </p>
        </Section>

        <Section title="Data Retention" delay={250}>
          <p>
            Data is retained for as long as Risk is active in your server. If you remove Risk from your server, your data may remain stored for a short period before being automatically purged.
          </p>
          <p>
            You may request immediate deletion of all data associated with your server by contacting us through our Discord support server.
          </p>
        </Section>

        <Section title="Data Security" delay={300}>
          <p>
            We take reasonable technical and organizational measures to protect your data against unauthorized access, loss, or misuse. However, no method of transmission or storage is 100% secure, and we cannot guarantee absolute security.
          </p>
          <p>
            If you discover a security vulnerability, please report it responsibly through our Discord server rather than exploiting it.
          </p>
        </Section>

        <Section title="Your Rights" delay={350}>
          <p>You have the right to:</p>
          <List items={[
            "Request a copy of the data Risk holds about your server",
            "Request deletion of all data associated with your server or user ID",
            "Opt out of non-essential data collection where applicable",
            "Contact us with any questions or concerns about your data",
          ]} />
          <p>To exercise any of these rights, please reach out to us in our Discord support server.</p>
        </Section>

        <Section title="Third Party Services" delay={400}>
          <p>
            Risk operates on Discord's platform and is subject to Discord's own Privacy Policy and Terms of Service. We are not responsible for Discord's data practices.
          </p>
          <p>
            Our infrastructure may use third party hosting providers. These providers are bound by their own privacy policies and are not permitted to use your data for any purpose other than providing hosting services.
          </p>
        </Section>

        <Section title="Children's Privacy" delay={450}>
          <p>
            Risk is not directed at children under the age of 13. We do not knowingly collect data from children under 13. If you believe a child has provided us with personal data, please contact us and we will take steps to remove it.
          </p>
        </Section>

        <Section title="Changes to This Policy" delay={500}>
          <p>
            We may update this Privacy Policy at any time. Changes take effect immediately upon being posted to this page. Continued use of Risk after changes are made constitutes your acceptance of the updated policy.
          </p>
          <p>
            We recommend checking this page periodically. Major changes may be announced in our Discord server.
          </p>
        </Section>

        <FadeIn delay={550}>
          <div className="glass-panel p-7 text-sm text-white/55 leading-relaxed">
            If you have any questions about this Privacy Policy, please reach out to us at{" "}
            <Link
              href={SUPPORT_URL}
              target="_blank"
              rel="noreferrer"
              className="text-[#b9a0ff] hover:text-white transition-colors"
            >
              discord.gg/sW77NswAkc
            </Link>
            .
          </div>
        </FadeIn>
      </div>
    </main>
  );
}

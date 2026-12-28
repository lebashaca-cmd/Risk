"use client";

import { useEffect, useRef, ReactNode } from "react";
import Link from "next/link";
import { IoDocumentText } from "react-icons/io5";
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

export default function TermsPage() {
  return (
    <main className="relative pt-8 pb-24 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <FadeIn>
          <div className="mb-10">
            <h1 className="text-4xl font-medium text-gradient mb-2 flex items-center gap-3">
              <IoDocumentText />
              Terms of Service
            </h1>
            <p className="text-white/50 text-sm">Last updated: 2026</p>
          </div>
        </FadeIn>

        <Section title="Acceptance of Terms" delay={50}>
          <p>
            By inviting, using, or interacting with Risk in any Discord server, you confirm that you have read, understood, and agree to be bound by these Terms of Service. If you do not agree to any part of these terms, you must immediately stop using the bot and remove it from your server.
          </p>
          <p>
            These terms apply to all users including server owners, administrators, moderators, and regular members who interact with Risk in any capacity.
          </p>
        </Section>

        <Section title="Usage Rights" delay={100}>
          <p>
            Risk is provided as is for use in Discord servers. You are granted a limited, non exclusive, non-transferable license to use the bot for its intended purposes. You may use the bot to:
          </p>
          <List items={[
            "Moderate your Discord server with commands like ban, kick, warn, jail, and purge",
            "Manage leveling and XP systems for community engagement",
            "Create and manage support tickets with transcripts",
            "Run giveaways and social interaction commands",
            "Implement anti-spam, anti-link, and anti-nuke protection",
            "Set up voice master channels and logging systems",
            "Use music playback and social commands for community fun",
          ]} />
        </Section>

        <Section title="Restrictions" delay={150}>
          <p>You agree not to misuse Risk in any way. The following actions are strictly prohibited:</p>
          <List items={[
            "Using Risk for illegal activities or to violate Discord's Terms of Service",
            "Attempting to reverse engineer, decompile, or create derivative works from the bot",
            "Using the bot to spam, harass, threaten, or abuse other users",
            "Exploiting bugs, vulnerabilities, or security flaws   report them instead",
            "Using the bot in violation of any applicable local, national, or international laws",
            "Attempting to gain unauthorized access to the bot's backend or database",
            "Reselling, sublicensing, or redistributing access to the bot",
            "Using automated scripts or bots to interact with Risk in unintended ways",
          ]} />
        </Section>

        <Section title="Limitation of Liability" delay={200}>
          <p>
            Risk is provided without any warranty, express or implied. To the fullest extent permitted by law, the Risk team shall not be liable for any damages arising from your use of the bot.
          </p>
          <p>This includes but is not limited to:</p>
          <List items={[
            "Data loss or corruption caused by bot errors or outages",
            "Service interruptions, downtime, or unexpected behavior",
            "Indirect, incidental, or consequential damages of any kind",
            "Actions taken by server administrators or users of the bot",
            "Loss of server data, members, or reputation resulting from bot usage",
          ]} />
          <p>You use Risk entirely at your own risk.</p>
        </Section>

        <Section title="Termination" delay={250}>
          <p>We reserve the right to terminate or suspend access to Risk at any time, with or without notice, for any of the following reasons:</p>
          <List items={[
            "Violation of these Terms of Service",
            "Violation of Discord's Terms of Service or Community Guidelines",
            "Abusive behavior toward the Risk team or other users",
            "Any activity deemed harmful to the bot, its users, or its reputation",
          ]} />
          <p>Upon termination, all data associated with your server may be permanently deleted. We are not obligated to provide a reason for termination.</p>
        </Section>

        <Section title="Changes to Terms" delay={300}>
          <p>
            We may update these Terms of Service at any time without prior notice. Changes take effect immediately upon being posted to this page. Continued use of Risk after changes are made constitutes your acceptance of the updated terms.
          </p>
          <p>
            We recommend checking this page periodically to stay informed of any updates. Major changes may be announced in our Discord server.
          </p>
        </Section>

        <Section title="Privacy and Data" delay={350}>
          <p>Risk collects and stores minimal data necessary to provide its features. This may include:</p>
          <List items={[
            "Discord user IDs, server IDs, and channel IDs",
            "XP, level, and leaderboard data per server",
            "Moderation logs, warn records, and ticket transcripts",
            "Custom prefixes, bot settings, and configuration per server",
            "Invite tracking data and voice statistics",
          ]} />
          <p>
            We do not sell, share, or distribute your data to third parties. Data is stored securely and used solely to operate the bot's features. You may request deletion of your server's data by contacting us in our Discord server.
          </p>
        </Section>

        <Section title="User Conduct" delay={400}>
          <p>All users interacting with Risk are expected to behave respectfully and responsibly. When using Risk you agree to:</p>
          <List items={[
            "Not use the bot to target, harass, or discriminate against individuals or groups",
            "Not attempt to manipulate or abuse bot systems such as leveling or giveaways",
            "Not use the bot to distribute harmful, illegal, or explicit content",
            "Respect the decisions of server administrators who configure the bot",
            "Report any bugs or exploits responsibly through our Discord support server",
          ]} />
          <p>Violations of these conduct standards may result in permanent blacklisting from Risk across all servers.</p>
        </Section>

        <Section title="Intellectual Property" delay={450}>
          <p>
            All code, branding, design, and content associated with Risk including but not limited to the bot's name, logo, website, and command structure are the intellectual property of the Risk development team.
          </p>
          <p>
            You may not copy, reproduce, modify, or distribute any part of Risk's codebase or branding without explicit written permission. Unauthorized use of Risk's intellectual property may result in legal action.
          </p>
        </Section>

        <Section title="Disclaimer" delay={500}>
          <p>
            Risk is an independent project and is not affiliated with, endorsed by, or sponsored by Discord Inc. All Discord-related trademarks and branding belong to their respective owners.
          </p>
          <p>
            We make no guarantees regarding the availability, accuracy, or reliability of Risk. The bot may go offline for maintenance, updates, or unforeseen issues at any time. We will make reasonable efforts to maintain uptime but cannot guarantee 100% availability.
          </p>
        </Section>

        <FadeIn delay={550}>
          <div className="glass-panel p-7 text-sm text-white/55 leading-relaxed">
            If you have any questions about these terms, please reach out to us at{" "}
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

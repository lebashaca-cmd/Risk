"use client";

import Link from "next/link";
import { SiDiscord } from "react-icons/si";
import { IoTerminal, IoRadioOutline } from "react-icons/io5";
import {
  FooterBackgroundGradient,
  TextHoverEffect,
} from "@/components/ui/hover-footer";

const footerLinks = [
  {
    title: "Bot",
    links: [
      { label: "Commands", href: "/commands", pulse: false },
      { label: "Docs", href: "/docs", pulse: false },
      { label: "Dashboard", href: "/dashboard", pulse: false },
      { label: "VIP", href: "/vip", pulse: false },
      { label: "Status", href: "/status", pulse: false },
      { label: "Invite Risk", href: "/invite", pulse: false },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Support Server", href: "/support", pulse: true },
      { label: "Terms of Service", href: "/terms", pulse: false },
      { label: "Privacy Policy", href: "/privacy", pulse: false },
      { label: "Accessibility", href: "/accessibility", pulse: false },
      { label: "Delete my data", href: "/data-deletion", pulse: false },
      { label: "Cookie settings", href: "/cookies", pulse: false },
    ],
  },
];

const socialLinks = [
  { icon: <SiDiscord size={19} />, label: "Support server", href: "/support" },
  { icon: <IoTerminal size={19} />, label: "Commands", href: "/commands" },
  { icon: <IoRadioOutline size={19} />, label: "Status", href: "/status" },
];

export default function Footer() {
  return (
    <footer className="relative m-4 h-fit overflow-hidden rounded-3xl border border-white/[0.06] bg-[#0F0F11]/10 sm:m-8">
      <div className="relative z-40 mx-auto max-w-7xl p-8 sm:p-14">
        <div className="grid grid-cols-1 gap-12 pb-12 md:grid-cols-2 md:gap-8 lg:grid-cols-4 lg:gap-16">
          <div className="flex flex-col space-y-4 md:col-span-2 lg:col-span-2">
            <div className="flex items-center space-x-2">
              <span className="text-3xl font-extrabold text-[#c7a9c7]">&hearts;</span>
              <span className="text-3xl font-bold text-white">Risk</span>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-white/40">
              Music, moderation, tickets, levels and welcome messages in one Discord bot.
            </p>
          </div>

          {footerLinks.map((section) => (
            <div key={section.title}>
              <h4 className="mb-6 text-lg font-semibold text-white">{section.title}</h4>
              <ul className="space-y-3">
                {section.links.map((link) => (
                  <li key={link.label} className="relative">
                    <Link
                      href={link.href}
                      className="text-white/40 transition-colors hover:text-[#c7a9c7]"
                    >
                      {link.label}
                    </Link>
                    {link.pulse && (
                      <span className="absolute right-[-10px] top-0 h-2 w-2 rounded-full bg-[#c7a9c7] animate-pulse" />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <hr className="my-8 border-t border-white/10" />

        <div className="flex flex-col items-center justify-between space-y-4 text-sm md:flex-row md:space-y-0">
          <div className="flex space-x-6 text-white/40">
            {socialLinks.map(({ icon, label, href }) => (
              <Link
                key={label}
                href={href}
                aria-label={label}
                className="transition-colors hover:text-[#c7a9c7]"
              >
                {icon}
              </Link>
            ))}
          </div>

          <p className="text-center text-white/40 md:text-left">
            &copy; {new Date().getFullYear()} Risk. All rights reserved.
          </p>
        </div>

        <p className="mt-6 text-xs text-white/25">
          Platform commands are powered by the{" "}
          <a
            href="https://api.nerve.wtf/docs#description/introduction"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#c7a9c7] hover:underline"
          >
            Nerve API
          </a>
          .
        </p>
      </div>

      <div className="-mb-36 -mt-52 hidden h-[30rem] lg:flex">
        <TextHoverEffect text="Risk" className="z-50" />
      </div>

      <FooterBackgroundGradient />
    </footer>
  );
}

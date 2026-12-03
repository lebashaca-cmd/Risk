"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MdShield, MdGavel } from "react-icons/md";
import { IoPeople, IoMusicalNotes, IoColorPalette, IoImage, IoTerminal } from "react-icons/io5";
import { HiWrenchScrewdriver } from "react-icons/hi2";
import { PiMaskHappyFill } from "react-icons/pi";
import { HiOutlineBan } from "react-icons/hi";
import { RiShieldFlashFill } from "react-icons/ri";
import { IconType } from "react-icons";

const orbit: { id: string; label: string; Icon: IconType }[] = [
  { id: "welcome", label: "Welcome", Icon: IoPeople },
  { id: "antiraid", label: "Antiraid", Icon: MdShield },
  { id: "music", label: "Music", Icon: IoMusicalNotes },
  { id: "social", label: "Social", Icon: PiMaskHappyFill },
  { id: "customize", label: "Customize", Icon: HiWrenchScrewdriver },
  { id: "moderation", label: "Moderation", Icon: MdGavel },
];

const SLOT = 108;
const LOOP = orbit.length * SLOT;
const MOVE_MS = 700;
const HOLD_MS = 1500;

const cards: { title: string; desc: string; Icon: IconType }[] = [
  {
    title: "Antiraid",
    desc: "Stop raids before they even start spam links and more get stopped in seconds blocked not cleaned up",
    Icon: MdShield,
  },
  {
    title: "Music Player",
    desc: "Play any song you would like to with our custom bass and music player",
    Icon: IoMusicalNotes,
  },
  {
    title: "Welcome",
    desc: "Invite members when they join the server welcome every member incoming to your discord server",
    Icon: IoPeople,
  },
  {
    title: "Customize",
    desc: "Customizes the bot to your personal likings pfp bio embed colors and more are all changeable to your liking",
    Icon: HiWrenchScrewdriver,
  },
  {
    title: "Anti Nuke",
    desc: "Keeps your server safe from mass bans and the destructive stuff people try in real time",
    Icon: RiShieldFlashFill,
  },
  {
    title: "Moderation",
    desc: "Warn mute kick ban and more whenever you need it",
    Icon: MdGavel,
  },
  {
    title: "Anti Invite",
    desc: "Stops invite links from getting dropped in chat before they spread",
    Icon: HiOutlineBan,
  },
  {
    title: "Community",
    desc: "Leveling and the usual community stuff to keep people around",
    Icon: IoPeople,
  },
  {
    title: "Social",
    desc: "Fun commands and profile stuff for when chat needs it",
    Icon: PiMaskHappyFill,
  },
  {
    title: "Avatar & Banner",
    desc: "Update the bot avatar and banner whenever you want a new look",
    Icon: IoImage,
  },
  {
    title: "Embed Colors",
    desc: "Change embed colors to whatever you want and reset it if you dont like it",
    Icon: IoColorPalette,
  },
];

const strip = [...orbit, ...orbit, ...orbit];

export function MoreFeatures() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef(-SLOT / 2);
  const [shift, setShift] = useState(-SLOT / 2);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    let timeout = 0;
    let cancelled = false;
    let nextStep = 0;

    const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

    const play = () => {
      if (cancelled) return;
      const from = shiftRef.current;
      const to = nextStep * SLOT;
      const start = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const p = Math.min((now - start) / MOVE_MS, 1);
        const next = from + (to - from) * ease(p);
        shiftRef.current = next;
        setShift(next);
        if (p < 1) {
          raf = requestAnimationFrame(tick);
          return;
        }
        const landed = nextStep % orbit.length;
        shiftRef.current = landed * SLOT;
        setShift(landed * SLOT);
        nextStep = landed;
        timeout = window.setTimeout(() => {
          nextStep += 1;
          play();
        }, HOLD_MS);
      };
      raf = requestAnimationFrame(tick);
    };

    play();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
    };
  }, []);

  const cx = width / 2;

  return (
    <section className="relative px-4 pb-28 overflow-hidden">
      <div className="relative max-w-5xl mx-auto">
        <div
          ref={wrapRef}
          className="relative mx-auto mb-12 h-[150px] max-w-xl overflow-hidden"
          style={{
            maskImage: "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
            WebkitMaskImage: "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
          }}
        >
          {strip.map((item, i) => {
            const x = i * SLOT - shift - LOOP + cx - SLOT / 2;
            const itemCenter = x + SLOT / 2;
            const dx = (itemCenter - cx) / 150;
            const y = dx * dx * 36;
            const dist = Math.abs(dx);
            const near = dist < 0.32;
            const blur = near ? 0 : Math.min(dist * 8, 6);
            return (
              <div
                key={`${item.id}-${i}`}
                className="absolute top-2 flex flex-col items-center gap-2"
                style={{
                  width: SLOT,
                  transform: `translate(${x}px, ${y}px)`,
                  willChange: "transform",
                }}
              >
                <span
                  className="grid place-items-center rounded-2xl border"
                  style={{
                    width: near ? 56 : 46,
                    height: near ? 56 : 46,
                    background: "rgba(255,255,255,0.03)",
                    borderColor: near ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.14)",
                    boxShadow: near ? "0 0 22px rgba(255,255,255,0.12)" : "none",
                    filter: `blur(${blur * 0.35}px)`,
                  }}
                >
                  <item.Icon size={near ? 22 : 17} color="#fff" />
                </span>
                <span
                  className="text-[11px] whitespace-nowrap"
                  style={{
                    fontFamily: "'Designer', sans-serif",
                    color: "rgba(255,255,255,0.75)",
                    opacity: near ? 1 : 0.45,
                    filter: `blur(${blur}px)`,
                  }}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="text-center mb-12">
          <h2
            className="relative inline-block text-[2rem] sm:text-[2.4rem] font-semibold mb-3"
            style={{
              fontFamily: "'Designer', sans-serif",
              background: "linear-gradient(90deg, #f9a8d4 0%, #ffffff 48%, #f472b6 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Countless more features
            <svg
              className="absolute left-0 -bottom-1 w-full h-[8px] pointer-events-none overflow-visible"
              viewBox="0 0 120 11"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="featuresSquiggle" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f472b6" />
                  <stop offset="100%" stopColor="#ffffff" />
                </linearGradient>
              </defs>
              <path
                d="M 0,5.5 Q 10,1.5 20,5.5 T 40,5.5 T 60,5.5 T 80,5.5 T 100,5.5 T 120,5.5"
                stroke="url(#featuresSquiggle)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </h2>
          <p
            className="text-white/50 max-w-md mx-auto text-sm sm:text-[15px] leading-relaxed"
            style={{ fontFamily: "'Tactic Round', 'Plus Jakarta Sans', sans-serif" }}
          >
            Never worry about needing another bot Risk covers the tools your server actually uses in one place
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card) => (
            <article
              key={card.title}
              className="rounded-[1.35rem] p-5 flex flex-col gap-3 border transition-colors duration-200 hover:border-white/20"
              style={{
                background: "rgba(255,255,255,0.03)",
                borderColor: "rgba(255,255,255,0.08)",
              }}
            >
              <div
                className="grid place-items-center w-10 h-10 rounded-xl border"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  borderColor: "rgba(255,255,255,0.14)",
                }}
              >
                <card.Icon size={18} color="#fff" />
              </div>
              <h3 className="text-white text-[15px]" style={{ fontFamily: "'Designer', sans-serif" }}>
                {card.title}
              </h3>
              <p
                className="text-white/50 text-sm leading-relaxed"
                style={{ fontFamily: "'Tactic Round', 'Plus Jakarta Sans', sans-serif" }}
              >
                {card.desc}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center gap-5">
          <p
            className="text-sm"
            style={{
              fontFamily: "'Tactic Round', 'Plus Jakarta Sans', sans-serif",
              background: "linear-gradient(90deg, #f9a8d4, #ffffff)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            and more
          </p>
          <Link
            href="/commands"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm text-white/90 border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] transition-all duration-200"
            style={{ fontFamily: "'Designer', sans-serif" }}
          >
            <IoTerminal size={14} />
            All Commands
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

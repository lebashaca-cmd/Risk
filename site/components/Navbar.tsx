"use client";

import { useBotProfile } from "@/lib/use-bot-profile";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { Activity, BookOpen, Crown, LayoutDashboard, Terminal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { IoClose, IoDocumentText, IoGrid, IoMenu, IoStar, IoTerminal } from "react-icons/io5";
import { SiInstatus, SiDiscord } from "react-icons/si";
import { motion, AnimatePresence } from "framer-motion";

import { ExpandableTabs } from "@/components/ui/expandable-tabs";

const navLinks: { title: string; icon: LucideIcon; href: string }[] = [
  { title: "Commands", icon: Terminal, href: "/commands" },
  { title: "Docs", icon: BookOpen, href: "/docs" },
  { title: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { title: "VIP", icon: Crown, href: "/vip" },
  { title: "Status", icon: Activity, href: "/status" },
];

export default function Navbar() {
  const profile = useBotProfile();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNavigate = (to: string) => {
    router.push(to);
    setMenuOpen(false);
  };

  return (
    <div className="relative z-50 flex justify-center">

      <nav className="hidden md:flex mx-auto mt-4 w-fit max-w-[calc(100%-2rem)] h-12 rounded-2xl bg-white/5 backdrop-blur-xl shadow-lg shadow-black/30 items-center px-3">
        <button onClick={() => handleNavigate("/")} className="cursor-pointer">
          <img src={profile.avatar} alt={profile.name} width={32} height={32} className="h-8 w-8 rounded-md object-cover transition-transform duration-300 ease-in-out hover:scale-110" />
        </button>
        <div className="mx-3 h-6 w-px bg-white/20" />
        <ExpandableTabs
          tabs={navLinks}
          activeColor="text-white"
          className="rounded-none border-0 bg-transparent p-0 shadow-none"
          onChange={(index) => {
            if (index !== null) handleNavigate(navLinks[index].href);
          }}
        />
        <div className="mx-3 h-6 w-px bg-white/20" />
        <a
          href="/support"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 text-sm text-white/70 hover:text-white bg-zinc-600/50 hover:bg-zinc-600/70 transition-all duration-300 ease-in-out rounded-lg px-3 py-1.5"
        >
          <SiDiscord /> Support Server
        </a>
      </nav>

     
      <div className="md:hidden relative w-full px-4 mt-4">
        <div className="flex items-center justify-between h-12 rounded-2xl bg-white/5 backdrop-blur-xl shadow-lg shadow-black/30 px-3">
          <button onClick={() => handleNavigate("/")} className="cursor-pointer">
            <img src={profile.avatar} alt={profile.name} width={32} height={32} className="h-8 w-8 rounded-md object-cover transition-transform duration-300 ease-in-out hover:scale-110" />
          </button>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="text-white/70 hover:text-white transition-colors duration-200 p-1"
          >
            {menuOpen ? <IoClose size={22} /> : <IoMenu size={22} />}
          </button>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className="absolute left-4 right-4 top-full mt-2 z-50 rounded-2xl bg-zinc-900/90 backdrop-blur-xl border border-white/10 shadow-xl shadow-black/40 overflow-hidden"
            >
              <div className="flex flex-col p-2 gap-1">
                <button
                  onClick={() => handleNavigate("/commands")}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/5 transition-all duration-200 text-left"
                >
                  <IoTerminal size={16} /> Commands
                </button>
                <button
                  onClick={() => handleNavigate("/docs")}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/5 transition-all duration-200 text-left"
                >
                  <IoDocumentText size={16} /> Docs
                </button>
                <button
                  onClick={() => handleNavigate("/dashboard")}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/5 transition-all duration-200 text-left"
                >
                  <IoGrid size={16} /> Dashboard
                </button>
                <button
                  onClick={() => handleNavigate("/vip")}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/5 transition-all duration-200 text-left"
                >
                  <IoStar size={16} /> VIP
                </button>
                <button
                  onClick={() => handleNavigate("/status")}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/5 transition-all duration-200 text-left"
                >
                  <SiInstatus size={16} /> Status
                </button>
                <div className="h-px bg-white/10 mx-2 my-1" />
                <a
                  href="/support"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/70 hover:text-white hover:bg-zinc-600/40 transition-all duration-200"
                >
                  <SiDiscord size={16} /> Support Server
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { dashApi } from "@/lib/dash-api";
import { btnCls, Notice } from "@/components/dash/ui";

export function CookieSettings() {
  const [note, setNote] = useState("");
  return (
    <div className="mt-8 flex flex-col gap-4">
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
        <h2 className="text-lg font-semibold">Essential cookies</h2>
        <p className="mt-1 text-sm text-white/55">Always on. They keep the site safe and let you sign in. There is nothing to switch off, because Risk sets no other cookies.</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-mono text-[#d6c9ff]">risk_session</dt>
          <dd className="text-white/65">Set only if you sign in to the dashboard. It keeps you signed in and expires on its own.</dd>
          <dt className="font-mono text-[#d6c9ff]">risk_oauth</dt>
          <dd className="text-white/65">A short-lived cookie used during sign-in with Discord, to check the sign-in came from you.</dd>
          <dt className="font-mono text-[#d6c9ff]">Security check</dt>
          <dd className="text-white/65">If the site asks you to pass a Cloudflare check, Cloudflare stores a cookie to remember that you passed.</dd>
        </dl>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
        <h2 className="text-lg font-semibold">Analytics, advertising and tracking</h2>
        <p className="mt-1 text-sm text-white/55">None. Risk runs no analytics, no ads and no marketing scripts, so there is nothing to opt out of.</p>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
        <h2 className="text-lg font-semibold">Clear what this site stored</h2>
        <p className="mt-1 text-sm text-white/55">Sign out to remove the dashboard cookie from this browser.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={btnCls}
            onClick={async () => {
              try { await dashApi.logout(); setNote("Signed out. The dashboard cookie is gone."); } catch { setNote("You weren't signed in, or the site couldn't be reached. The cookie expires on its own."); }
            }}
          >
            Sign out and remove the cookie
          </button>
        </div>
        {note && <div className="mt-3"><Notice>{note}</Notice></div>}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { btnPrimary, inputCls, Notice } from "@/components/dash/ui";

export function DeletionForm() {
  const [error, setError] = useState("");
  const [ref, setRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (ref) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <h3 className="text-xl font-semibold">Request received</h3>
        <p>Your reference number is <strong className="font-mono text-[#d6c9ff]">{ref}</strong>.</p>
        <p className="text-sm text-white/60">We&apos;ve logged your request and will act on it within 30 days. We may message you on Discord to confirm it&apos;s really you before anything is deleted or sent. Keep this reference number.</p>
      </div>
    );
  }

  const label = "text-sm font-medium text-white/85";
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        const body = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
        try {
          const res = await fetch("/api/data-deletion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          const data = (await res.json()) as { reference?: string; error?: string };
          if (res.ok && data.reference) setRef(data.reference);
          else setError(data.error ?? "That didn't go through. Try again later.");
        } catch {
          setError("We couldn't send that. Check your connection and try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex flex-col gap-1.5">
        <label className={label} htmlFor="kind">What do you need?</label>
        <select id="kind" name="kind" defaultValue="delete" className={inputCls}>
          <option value="delete" className="bg-zinc-900">Delete my data</option>
          <option value="export" className="bg-zinc-900">Send me a copy of my data</option>
          <option value="both" className="bg-zinc-900">Send me a copy, then delete it</option>
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={label} htmlFor="user_id">Your Discord user ID</label>
        <input id="user_id" name="user_id" inputMode="numeric" pattern="[0-9]{15,21}" minLength={15} maxLength={21} required autoComplete="off" aria-describedby="uid-help" className={inputCls} />
        <p id="uid-help" className="text-xs text-white/40">Numbers only, 17 to 19 digits long.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={label} htmlFor="server_id">Server ID (optional)</label>
        <input id="server_id" name="server_id" inputMode="numeric" pattern="[0-9]{15,21}" maxLength={21} autoComplete="off" aria-describedby="sid-help" className={inputCls} />
        <p id="sid-help" className="text-xs text-white/40">Only if your request is about one server.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={label} htmlFor="reach">How can we reach you? (optional)</label>
        <input id="reach" name="reach" maxLength={120} autoComplete="off" aria-describedby="reach-help" className={inputCls} />
        <p id="reach-help" className="text-xs text-white/40">A Discord username or an email address. If you leave this blank we&apos;ll try to message you on Discord.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={label} htmlFor="details">Anything else? (optional)</label>
        <textarea id="details" name="details" rows={4} maxLength={500} className={inputCls} />
      </div>
      <div aria-hidden className="absolute -left-[9999px]">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Sending…" : "Send request"}</button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HandCoins, Loader2 } from "lucide-react";
import { saveAmazonSettingsAction } from "@/lib/actions";
import { DEFAULT_DISCLOSURE, MARKETPLACES } from "@/lib/amazon";
import type { AmazonSettings } from "@/lib/types";

export function AmazonSettingsPanel({ initial }: { initial: AmazonSettings }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [trackingId, setTrackingId] = useState(initial.trackingId);
  const [marketplace, setMarketplace] = useState(initial.marketplace || "www.amazon.in");
  const [disclosureEnabled, setDisclosureEnabled] = useState(initial.disclosureEnabled);
  const [disclosureText, setDisclosureText] = useState(initial.disclosureText || DEFAULT_DISCLOSURE);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result = await saveAmazonSettingsAction({
      enabled, trackingId, marketplace, disclosureEnabled, disclosureText,
    });
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    if (result.ok) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-extrabold"><HandCoins size={18} className="text-amber-600" /> Amazon Associates (affiliate)</h2>
      <p className="mt-1 text-sm text-stone-500">
        Your <b>tracking ID</b> (tag) is added to every Amazon link PinPilot creates, so Amazon attributes qualifying purchases to you.
        It’s public inside links — safe to store here. Get it from Associates Central → <i>Account Settings → Manage Tracking IDs</i>{" "}
        (on amazon.in it typically looks like <span className="font-mono">yourname-21</span>).
      </p>

      <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#ede4d8] p-3.5">
        <input type="checkbox" className="mt-0.5" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>
          <b className="text-sm">Enable affiliate tagging</b>
          <span className="hint block">When on, generated Amazon links carry <span className="font-mono">tag=&lt;your ID&gt;</span> plus an <span className="font-mono">ascsubid</span> per product/pin so you can see what earned.</span>
        </span>
      </label>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="am-tag">Tracking ID</label>
          <input id="am-tag" className="input font-mono" placeholder="yourname-21" value={trackingId} onChange={(e) => { setTrackingId(e.target.value); if (e.target.value.trim()) setEnabled(true); }} />
          <p className="hint">From Associates Central. Saving an ID connects it <b>everywhere automatically</b> (products, pins, agent) — or simply paste any of your tagged Amazon links in Research / on a pin and PinPilot remembers that tag for you. One main tag is enough; campaigns are separated with ascsubid.</p>
        </div>
        <div>
          <label className="label" htmlFor="am-mkt">Amazon marketplace</label>
          <select id="am-mkt" className="select" value={marketplace} onChange={(e) => setMarketplace(e.target.value)}>
            {MARKETPLACES.map((m) => <option key={m.domain} value={m.domain}>{m.label}</option>)}
          </select>
          <p className="hint">Your links point at this store. Products pasted from another marketplace keep their own domain.</p>
        </div>
      </div>

      <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#ede4d8] p-3.5">
        <input type="checkbox" className="mt-0.5" checked={disclosureEnabled} onChange={(e) => setDisclosureEnabled(e.target.checked)} />
        <span>
          <b className="text-sm">Auto-add the required disclosure to affiliate pin descriptions</b>
          <span className="hint block">Amazon requires “As an Amazon Associate I earn from qualifying purchases.” plus a clear paid-link label — PinPilot prepends it at the start of the description (on generation, edit, and approval).</span>
        </span>
      </label>
      <div className="mt-3">
        <label className="label" htmlFor="am-disc">Disclosure text</label>
        <input id="am-disc" className="input" value={disclosureText} onChange={(e) => setDisclosureText(e.target.value)} disabled={!disclosureEnabled} />
      </div>

      {msg && <p className={`flash mt-4 ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}
      <button type="submit" disabled={busy} className="btn btn-primary btn-sm mt-4">
        {busy ? <Loader2 size={14} className="animate-spin" /> : null} Save Amazon settings
      </button>
    </form>
  );
}

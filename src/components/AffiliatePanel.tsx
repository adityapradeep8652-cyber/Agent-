"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, HandCoins, Loader2, MousePointerClick, Plus, Rocket, Trash2 } from "lucide-react";
import { addAffiliateProductAction, createPinFromProductAction, deleteAffiliateProductAction } from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { CATEGORIES, DEPARTMENTS, getCategory } from "@/lib/categories";
import type { AffiliateProduct } from "@/lib/types";

export function AffiliatePanel({
  products,
  configured,
  trackingId,
  pinCounts = {},
}: {
  products: AffiliateProduct[];
  configured: boolean;
  trackingId: string;
  pinCounts?: Record<string, number>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [asinOrUrl, setAsinOrUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [blurb, setBlurb] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result = await addAffiliateProductAction({ name, asinOrUrl, imageUrl, blurb, categoryId: categoryId || null });
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    if (result.ok) { setName(""); setAsinOrUrl(""); setImageUrl(""); setBlurb(""); setCategoryId(""); router.refresh(); }
  }

  async function createPin(productId: string, destination: "amazon_landing" | "amazon_direct") {
    setCreating(`${productId}:${destination}`);
    setMsg(null);
    const result = await createPinFromProductAction(productId, destination);
    setCreating(null);
    if (result.ok && result.id) {
      router.push(`/pins/${result.id}`);
      router.refresh();
    } else {
      setMsg({ ok: false, text: result.message });
    }
  }

  function copyText(text: string, label: string) {
    const done = () => setMsg({ ok: true, text: `${label} copied.` });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(() => setMsg({ ok: false, text: text }));
    else setMsg({ ok: false, text });
  }

  return (
    <div className="space-y-6">
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}

      {!configured && (
        <p className="flash flash-warn" role="status">
          No tracking ID yet — products work, but Amazon won’t attribute sales.{" "}
          <a className="font-bold underline" href="/settings">Add your Amazon Associates tracking ID in Settings</a>.
        </p>
      )}

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-extrabold"><Plus size={18} className="text-rose-600" /> Add an Amazon product</h2>
        <p className="mt-1 text-sm text-stone-500">
          Paste the product URL from Amazon (the address bar on the product page) — PinPilot extracts the ASIN and builds your tagged link.
          Tip: create your link with Amazon’s SiteStripe in Associates Central if you prefer Amazon-generated links, then use the Direct option.
        </p>
        <form onSubmit={addProduct} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="ap-name">Product name (shown on landing page)</label><input id="ap-name" className="input" placeholder="e.g. Adjustable laptop stand" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="ap-url">Amazon product URL or ASIN *</label><input id="ap-url" className="input" required placeholder="https://www.amazon.in/dp/B0XXXXXXXX" value={asinOrUrl} onChange={(e) => setAsinOrUrl(e.target.value)} /></div>
          <div><label className="label" htmlFor="ap-img">Product image URL (optional)</label><input id="ap-img" className="input" placeholder="https://… (from Amazon product page or your CDN)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} /></div>
          <div><label className="label" htmlFor="ap-blurb">Short pitch for the landing page (optional)</label><input id="ap-blurb" className="input" placeholder="Why you picked it…" value={blurb} onChange={(e) => setBlurb(e.target.value)} /></div>
          <div><label className="label" htmlFor="ap-cat">Category</label>
            <select id="ap-cat" className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Uncategorized</option>
              {DEPARTMENTS.map((d) => (
                <optgroup key={d.id} label={d.label}>
                  {CATEGORIES.filter((c) => c.departmentId === d.id).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </optgroup>
              ))}
            </select>
            <p className="hint">Pins from this product inherit the category + suggested board.</p>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy || !asinOrUrl.trim()} className="btn btn-primary btn-sm">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add product
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="mb-3 font-extrabold">{products.length} product(s){configured && <span className="ml-2 chip" style={{ fontSize: ".7rem" }}>tag: <span className="font-mono">{trackingId}</span></span>}</h2>
        {products.length === 0 ? (
          <div className="card p-10 text-center text-sm text-stone-500">No products yet — add your first Amazon product above.</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {products.map((p) => (
              <article key={p.id} className="card p-5">
                <div className="flex items-start gap-3">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><HandCoins size={26} /></span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold leading-tight">{p.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-stone-400">{p.asin} · {p.marketplace}{p.categoryId && getCategory(p.categoryId) ? ` · ${getCategory(p.categoryId)!.label}` : ""} · {pinCounts[p.id] || 0} pin(s)</p>
                    {p.blurb && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{p.blurb}</p>}
                  </div>
                  <span className="chip shrink-0" title="Outbound clicks through the landing page">
                    <MousePointerClick size={13} /> {p.clicks}
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-mono" title={`/p/${p.slug}`}>Landing: /p/{p.slug}</span>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText(`/p/${p.slug}`, "Landing path")}><Copy size={12} /> Copy</button>
                    <a className="btn btn-ghost btn-xs" href={`/p/${p.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Open</a>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-mono" title={p.affiliateUrl}>{p.affiliateUrl}</span>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText(p.affiliateUrl, "Amazon affiliate link")}><Copy size={12} /> Copy</button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary btn-sm" disabled={!!creating}
                    onClick={() => createPin(p.id, "amazon_landing")}>
                    {creating === `${p.id}:amazon_landing` ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Create pin → landing page
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!!creating}
                    onClick={() => createPin(p.id, "amazon_direct")}>
                    {creating === `${p.id}:amazon_direct` ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Create pin → direct Amazon
                  </button>
                  <ActionButton className="btn btn-danger btn-sm ml-auto" confirmText="Remove this product?" run={() => deleteAffiliateProductAction(p.id)}>
                    <Trash2 size={14} />
                  </ActionButton>
                </div>
                <p className="hint mt-2">Recommended: landing page (disclosure + tracked click, compliant on your own site). Direct: use only if your Associates account covers this use — or tag the product natively in Pinterest via Storefront.</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

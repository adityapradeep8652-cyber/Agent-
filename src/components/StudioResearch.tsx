"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCopy, Loader2, Package, Plus, Search, Sparkles, TriangleAlert } from "lucide-react";
import { addAffiliateProductAction, generateStudioPinAction } from "@/lib/actions";
import { extractAsin } from "@/lib/amazon";
import {
  PRODUCT_LINK_LABELS,
  searchProducts,
  type ProductLinkStatus,
} from "@/lib/studio";

export interface ResearchProductView {
  id: string;
  name: string;
  asin: string;
  marketplace: string;
  productUrl: string;
  affiliateUrl: string;
  imageUrl: string | null;
  blurb: string | null;
  categoryId: string | null;
  categoryLabel: string;
  linkStatus: ProductLinkStatus;
  clicks: number;
}

const LINK_TONE: Record<ProductLinkStatus, string> = {
  verified: "st-published",
  untagged: "st-pending_review",
  missing: "st-rejected",
  demo: "st-draft",
};

export function StudioResearch({
  products,
  categories,
  trackingConfigured,
  trackingId,
}: {
  products: ResearchProductView[];
  categories: Array<{ id: string; label: string; departmentLabel: string }>;
  trackingConfigured: boolean;
  trackingId: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [findInput, setFindInput] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [asinOrUrl, setAsinOrUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [blurb, setBlurb] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const visible = useMemo(
    () => searchProducts(products, query, categoryId),
    [products, query, categoryId],
  );

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ ok: true, text: "Affiliate link copied ✓" });
    } catch {
      setMsg({ ok: false, text: "Copy failed — long-press the link to copy it manually." });
    }
  }

  function quickFind(e: React.FormEvent) {
    e.preventDefault();
    const asin = extractAsin(findInput);
    if (!asin) {
      setMsg({ ok: false, text: "Paste a full Amazon product URL (…/dp/XXXXXXXXXX) or the 10-character ASIN, then tap Find." });
      return;
    }
    const found = products.find((p) => p.asin.toLowerCase() === asin.toLowerCase());
    if (found) {
      setQuery(asin);
      setCategoryId("all");
      setMsg({ ok: true, text: `Found in your saved products ✓ ${found.name}` });
    } else {
      setAsinOrUrl(findInput.trim());
      setShowAdd(true);
      setMsg({ ok: false, text: `ASIN ${asin} is not saved yet — complete the Add product form below (name + category). No product details are fetched automatically; add only information you verified on Amazon.` });
    }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    setMsg(null);
    const result = await addAffiliateProductAction({
      name,
      asinOrUrl,
      imageUrl: imageUrl || undefined,
      blurb: blurb || undefined,
      categoryId: formCategory || null,
    });
    setBusy(null);
    setMsg({ ok: result.ok, text: result.message });
    if (result.ok) {
      setName(""); setAsinOrUrl(""); setImageUrl(""); setBlurb(""); setFormCategory("");
      setShowAdd(false);
      router.refresh();
    }
  }

  async function makePackage(productId: string) {
    setBusy(productId);
    setMsg(null);
    const result = await generateStudioPinAction(productId);
    setBusy(null);
    if (result.ok && result.id) {
      router.push(`/studio/${result.id}`);
      router.refresh();
    } else {
      setMsg({ ok: false, text: result.message });
    }
  }

  return (
    <div className="space-y-5">
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}

      {/* Tracking ID manager status */}
      <section className={`card p-4 ${trackingConfigured ? "" : "border-amber-200 bg-amber-50/60"}`}>
        {trackingConfigured ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <CheckCircle2 size={17} className="text-emerald-600" />
            <span><b>Tracking ID saved ✓</b> <span className="font-mono font-bold">{trackingId}</span> — entered once in Settings, applied automatically to every product link below. You never re-type it.</span>
            <a href="/settings" className="btn btn-ghost btn-sm ml-auto">Change in Settings</a>
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <TriangleAlert size={17} className="text-amber-600" />
            <span><b>No Tracking ID saved yet — this is the missing requirement.</b> Links below are untagged (no commission) until you add yours once in Settings → Amazon Associates. Joining Amazon Associates is free; your ID looks like <span className="font-mono">yourname-21</span>.</span>
            <a href="/settings" className="btn btn-primary btn-sm ml-auto">Add my Tracking ID</a>
          </p>
        )}
      </section>

      {/* Research tools */}
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-extrabold"><Search size={18} className="text-rose-600" /> 1 · Find a product</h2>
        <p className="mt-1 text-sm text-stone-500">
          Search your saved products by keyword or ASIN, or paste an ASIN / Amazon URL to find it.
          Live Amazon product-data API (Creators API) needs final Associates acceptance + 10 qualifying sales in 30 days —
          until you're eligible, use manual import: paste only details you verified yourself on Amazon. <b>Nothing is scraped, nothing is invented.</b>
        </p>
        <form onSubmit={quickFind} className="mt-4 flex flex-wrap gap-2">
          <input
            className="input min-w-[240px] flex-1 font-mono text-sm"
            placeholder="Paste ASIN (e.g. B0CXXXXXXX) or Amazon product URL…"
            value={findInput}
            onChange={(e) => setFindInput(e.target.value)}
            aria-label="ASIN or Amazon product URL"
          />
          <button type="submit" className="btn btn-dark"><Search size={16} /> Find</button>
        </form>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_240px]">
          <input
            className="input"
            placeholder="Search saved products by name or ASIN…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search saved products"
          />
          <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.departmentLabel ? `${c.departmentLabel.split(" ")[0]} · ` : ""}{c.label}</option>
            ))}
          </select>
        </div>
      </section>

      {/* Product results */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 font-extrabold"><Package size={18} className="text-rose-600" /> 2 · Pick a product → make its pin package</h2>
        {visible.length === 0 ? (
          <div className="card p-8 text-center text-sm text-stone-500">
            No saved products match. Use <b>Find</b> above or add one manually below — it takes 30 seconds.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => (
              <article key={p.id} className="card overflow-hidden">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt={p.name} className="h-44 w-full object-cover bg-stone-100" loading="lazy" />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-[#fff7ed] text-4xl font-extrabold text-rose-200">{p.name.slice(0, 1)}</div>
                )}
                <div className="p-4">
                  <p className="font-bold leading-tight">{p.name}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="chip font-mono" style={{ fontSize: ".7rem" }}>{p.asin}</span>
                    <span className="chip" style={{ fontSize: ".7rem" }}>{p.marketplace}</span>
                    <span className="chip" style={{ fontSize: ".7rem" }}>{p.categoryLabel}</span>
                    <span className={`st ${LINK_TONE[p.linkStatus]}`} style={{ fontSize: ".68rem" }}>{PRODUCT_LINK_LABELS[p.linkStatus]}</span>
                  </div>
                  {p.blurb && <p className="mt-2 text-sm text-stone-500">{p.blurb}</p>}
                  <p className="hint mt-2 break-all font-mono">{p.affiliateUrl || p.productUrl}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy === p.id} onClick={() => makePackage(p.id)}>
                      {busy === p.id ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Make Pin Package
                    </button>
                    {(p.affiliateUrl || p.productUrl) && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText(p.affiliateUrl || p.productUrl)}>
                        <ClipboardCopy size={14} /> Copy link
                      </button>
                    )}
                  </div>
                  <p className="hint mt-2">{p.clicks} click(s) tracked</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Manual import */}
      <section className="card p-5">
        <button
          type="button"
          className="flex items-center gap-2 font-extrabold"
          onClick={() => setShowAdd((v) => !v)}
          aria-expanded={showAdd}
        >
          <Plus size={18} className="text-rose-600" /> 3 · Add a product manually (free, no API needed)
        </button>
        {showAdd && (
          <form onSubmit={addProduct} className="mt-4 space-y-4">
            <p className="hint" style={{ marginTop: 0 }}>
              Paste the Amazon URL/ASIN and the name exactly as you verified it on Amazon. Your saved Tracking ID is attached automatically.
              Sample/demo records below are marked “Demo record” — replace them with your real picks.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="sp-name">Product name (as on Amazon)</label>
                <input id="sp-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Women’s Cotton Kurti Set" />
              </div>
              <div>
                <label className="label" htmlFor="sp-asin">Amazon URL or ASIN</label>
                <input id="sp-asin" className="input font-mono text-sm" required value={asinOrUrl} onChange={(e) => setAsinOrUrl(e.target.value)} placeholder="https://www.amazon.in/dp/XXXXXXXXXX" />
              </div>
              <div>
                <label className="label" htmlFor="sp-cat">Category</label>
                <select id="sp-cat" className="select" value={formCategory} onChange={(e) => setFormCategory(e.target.value)}>
                  <option value="">Select category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}{c.departmentLabel ? ` (${c.departmentLabel})` : ""}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="sp-img">Product image URL (optional)</label>
                <input id="sp-img" className="input font-mono text-xs" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://m.media-amazon.com/…" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="sp-blurb">Short verified note (optional — no price/rating unless you saw it)</label>
                <input id="sp-blurb" className="input" value={blurb} onChange={(e) => setBlurb(e.target.value)} placeholder="e.g. Cotton, festive prints, sizes S–XXL (from the product page)" />
              </div>
            </div>
            <button type="submit" className="btn btn-dark" disabled={busy === "add"}>
              {busy === "add" ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Save product + attach my link
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

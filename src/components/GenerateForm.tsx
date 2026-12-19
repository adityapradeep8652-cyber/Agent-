"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { generatePinsAction } from "@/lib/actions";
import { CATEGORIES, DEPARTMENTS, PIN_FORMATS, getCategory } from "@/lib/categories";
import type { AffiliateProduct, Board, PinDestination } from "@/lib/types";

const NICHES = [
  { value: "home", label: "Home & living" },
  { value: "food", label: "Food & recipes" },
  { value: "travel", label: "Travel" },
  { value: "fashion", label: "Fashion & style" },
  { value: "fitness", label: "Fitness & wellness" },
  { value: "business", label: "Business & creators" },
  { value: "diy", label: "DIY & crafts" },
  { value: "generic", label: "General" },
];

const EXAMPLES = [
  { topic: "cozy fall decor for small apartments", niche: "home" },
  { topic: "15 minute one pan dinners for busy weeknights", niche: "food" },
  { topic: "carry on only packing essentials for Europe", niche: "travel" },
  { topic: "beginner houseplants that survive low light", niche: "home" },
];

export function GenerateForm({
  boards, aiProvider, products = [], amazonConfigured = false,
}: {
  boards: Board[];
  aiProvider: string;
  products?: AffiliateProduct[];
  amazonConfigured?: boolean;
}) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [niche, setNiche] = useState("home");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState("friendly and practical");
  const [linkUrl, setLinkUrl] = useState("");
  const [keywords, setKeywords] = useState("");
  const [boardId, setBoardId] = useState(boards[0]?.id || "");
  const [destination, setDestination] = useState<PinDestination>("website");
  const [landingProductId, setLandingProductId] = useState(products[0]?.id || "");
  const [directProductId, setDirectProductId] = useState("");
  const [amazonUrl, setAmazonUrl] = useState("");
  const [departmentId, setDepartmentId] = useState("fashion");
  const [categoryId, setCategoryId] = useState("fashion-daily-wear");
  const [pinFormat, setPinFormat] = useState<string>("outfit_inspiration");
  const [count, setCount] = useState(3);
  const [imageStyle, setImageStyle] = useState("Bright, clean, highly saveable photo style with soft natural light.");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (destination === "amazon_landing" && !landingProductId) {
      setMsg({ ok: false, text: "Pick a saved Amazon product first (Affiliate page → Add product)." });
      return;
    }
    if (destination === "amazon_direct" && !directProductId && !amazonUrl.trim()) {
      setMsg({ ok: false, text: "Pick a saved product or paste an Amazon product URL for the direct link." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await generatePinsAction({
        topic, niche, audience, tone,
        linkUrl:
          destination === "website"
            ? linkUrl.trim() || null
            : destination === "amazon_direct" && !directProductId
              ? amazonUrl.trim() || null
              : null,
        keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean),
        boardId: boardId || null,
        count, imageStyle,
        destinationType: destination,
        categoryId,
        format: pinFormat as never,
        affiliateProductId:
          destination === "amazon_landing" ? landingProductId || null
          : destination === "amazon_direct" && directProductId ? directProductId
          : null,
        applyAmazonTag: destination === "amazon_direct" && !directProductId,
      });
      if (result.ok) {
        setMsg({ ok: true, text: result.message });
        router.push(result.id ? `/pins/${result.id}` : "/pins");
        router.refresh();
      } else {
        setMsg({ ok: false, text: result.message });
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Generation failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card p-5 sm:p-6">
      <div>
        <label className="label" htmlFor="topic">What should these pins be about?</label>
        <textarea
          id="topic" className="textarea" required rows={3}
          placeholder="e.g. cozy fall decor ideas for small apartments on a budget"
          value={topic} onChange={(e) => setTopic(e.target.value)}
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.topic} type="button" className="chip hover:border-rose-300"
              onClick={() => { setTopic(ex.topic); setNiche(ex.niche); }}
            >
              <Sparkles size={12} /> {ex.topic}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <span className="label">Pin destination — where clicks go</span>
        <div className="flex flex-wrap gap-1.5">
          {([
            { value: "website", label: "My website / blog" },
            { value: "amazon_landing", label: "Amazon landing page ★ recommended" },
            { value: "amazon_direct", label: "Direct Amazon link" },
          ] as Array<{ value: PinDestination; label: string }>).map((opt) => (
            <button
              key={opt.value} type="button" onClick={() => setDestination(opt.value)}
              className={`btn btn-xs ${destination === opt.value ? "btn-primary" : "btn-ghost"}`}
            >{opt.label}</button>
          ))}
        </div>

        {destination === "amazon_landing" && (
          <div className="mt-3 rounded-xl border border-[#ede4d8] bg-[#fffdf9] p-4">
            <label className="label" htmlFor="landing-product">Amazon product (landing page on your domain)</label>
            {products.length === 0 ? (
              <p className="text-sm text-stone-600">No products yet — <a className="font-bold text-rose-600 hover:underline" href="/affiliate">add one on the Affiliate page</a>, then come back.</p>
            ) : (
              <>
                <select id="landing-product" className="select" value={landingProductId} onChange={(e) => setLandingProductId(e.target.value)}>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.asin}</option>)}
                </select>
                <p className="hint">
                  Pin → <span className="font-mono">/p/{products.find((p) => p.id === landingProductId)?.slug || "…"}</span> (your page with the required disclosure) → tracked Amazon button.
                  {amazonConfigured ? " Your tag is applied automatically." : " Add your tracking ID in Settings to earn commission."}
                </p>
              </>
            )}
          </div>
        )}

        {destination === "amazon_direct" && (
          <div className="mt-3 rounded-xl border border-[#ede4d8] bg-[#fffdf9] p-4">
            <label className="label" htmlFor="direct-product">Saved product (optional)</label>
            <select id="direct-product" className="select" value={directProductId} onChange={(e) => setDirectProductId(e.target.value)}>
              <option value="">— or paste any Amazon URL below —</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.asin}</option>)}
            </select>
            {!directProductId && (
              <div className="mt-3">
                <label className="label" htmlFor="direct-url">Amazon product URL or ASIN</label>
                <input id="direct-url" className="input" placeholder="https://www.amazon.in/dp/B0XXXXXXXX" value={amazonUrl} onChange={(e) => setAmazonUrl(e.target.value)} />
              </div>
            )}
            <p className="hint">
              {amazonConfigured
                ? "Your tracking tag + a per-pin ascsubid are added automatically, and the required disclosure is prepended to the description."
                : <>⚠ No tracking ID configured — links won’t earn until you <a className="font-bold text-rose-600 hover:underline" href="/settings">add it in Settings</a>. Also confirm your Associates account covers direct links from Pins; Amazon’s compliant routes are your own site’s landing page or Pinterest Storefront tagging.</>}
            </p>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="dept">Department</label>
          <select id="dept" className="select" value={departmentId} onChange={(e) => {
            const dept = e.target.value;
            setDepartmentId(dept);
            const first = CATEGORIES.find((c) => c.departmentId === dept);
            if (first) { setCategoryId(first.id); setPinFormat(first.formats[0]); setNiche(DEPARTMENTS.find((d) => d.id === dept)?.niche || "generic"); }
          }}>
            {DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="cat">Category</label>
          <select id="cat" className="select" value={categoryId} onChange={(e) => {
            const cat = getCategory(e.target.value);
            setCategoryId(e.target.value);
            if (cat) setPinFormat(cat.formats[0]);
          }}>
            {DEPARTMENTS.map((d) => (
              <optgroup key={d.id} label={d.label}>
                {CATEGORIES.filter((c) => c.departmentId === d.id).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </optgroup>
            ))}
          </select>
          <p className="hint">
            {getCategory(categoryId)?.note ? <>{getCategory(categoryId)!.note} </> : null}
            <button type="button" className="font-bold text-rose-600 hover:underline" onClick={() => setTopic(getCategory(categoryId)?.examples[0] || topic)}>Use a category idea</button>
          </p>
        </div>
        <div>
          <label className="label" htmlFor="fmt">Pin format</label>
          <select id="fmt" className="select" value={pinFormat} onChange={(e) => setPinFormat(e.target.value)}>
            {PIN_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <p className="hint">Board suggestion: <b>{getCategory(categoryId)?.suggestedBoard}</b> (auto-selected if that board exists).</p>
        </div>
        <div>
          <label className="label" htmlFor="niche">Niche</label>
          <select id="niche" className="select" value={niche} onChange={(e) => setNiche(e.target.value)}>
            {NICHES.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="board">Target board</label>
          <select id="board" className="select" value={boardId} onChange={(e) => setBoardId(e.target.value)}>
            {boards.length === 0 && <option value="">No boards — sync boards in Settings</option>}
            {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="audience">Audience (optional)</label>
          <input id="audience" className="input" placeholder="e.g. renters in their 20s" value={audience} onChange={(e) => setAudience(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="tone">Tone</label>
          <select id="tone" className="select" value={tone} onChange={(e) => setTone(e.target.value)}>
            <option>friendly and practical</option>
            <option>expert and authoritative</option>
            <option>playful and energetic</option>
            <option>calm and minimal</option>
            <option>bold and direct</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="link">Destination link (optional)</label>
          <input id="link" className="input" placeholder="https://yourblog.example/post" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="keywords">Seed keywords (comma separated)</label>
          <input id="keywords" className="input" placeholder="cozy, autumn, small space" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
        </div>
      </div>

      <div className="mt-5">
        <label className="label" htmlFor="imagedesc">Image direction</label>
        <input id="imagedesc" className="input" value={imageStyle} onChange={(e) => setImageStyle(e.target.value)} />
        <p className="hint">
          {aiProvider === "mock"
            ? "Mock AI renders a real 1000×1500 pin visual locally and writes copy from templates. Set AI_PROVIDER=openai with an API key for model-generated images and copy."
            : "OpenAI provider: copy + images are generated via the API (with mock fallback on errors)."}
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className="label" style={{ marginBottom: 0 }}>Pins</span>
          {[1, 3, 5, 10].map((n) => (
            <button
              key={n} type="button" onClick={() => setCount(n)}
              className={`btn btn-xs ${count === n ? "btn-primary" : "btn-ghost"}`}
            >{n}</button>
          ))}
        </div>
        <button type="submit" disabled={busy || !topic.trim()} className="btn btn-primary ml-auto">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
          {busy ? "Generating…" : `Generate ${count} pin${count > 1 ? "s" : ""}`}
        </button>
      </div>

      {msg && (
        <p className={`flash mt-4 ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>
      )}
      <p className="hint mt-3">
        Generated pins land in the <b>review queue</b>. Nothing is published until you approve it — by design.
      </p>
    </form>
  );
}

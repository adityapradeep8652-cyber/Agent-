"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bot, Loader2, SearchCheck, Sparkles, Link2, ImagePlus, ClipboardList, ArrowRight } from "lucide-react";
import { generateStudioPinAction, runStudioAgentAction } from "@/lib/actions";

export interface AgentSuggestion {
  productId: string;
  name: string;
  asin: string;
  categoryLabel: string;
  boardName: string;
  reasons: string[];
  demo: boolean;
  pinId: string | null;
}

export function AgentPanel({
  categories,
  suggestions,
}: {
  categories: Array<{ id: string; label: string; departmentLabel: string }>;
  suggestions: AgentSuggestion[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [count, setCount] = useState("15");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy("run");
    setMsg(null);
    try {
      const result = await runStudioAgentAction({
        query,
        categoryId,
        count: Number(count) || 1,
      });
      setMsg({ ok: result.ok, text: result.message });
      if (result.ok) router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Agent run failed." });
    } finally {
      setBusy(null);
    }
  }

  async function createOne(s: AgentSuggestion) {
    setBusy(s.productId);
    setMsg(null);
    const result = await generateStudioPinAction(s.productId);
    setBusy(null);
    if (result.ok && result.id) {
      router.push(`/studio/${result.id}`);
      router.refresh();
    } else {
      setMsg({ ok: false, text: result.message });
    }
  }

  return (
    <section className="card border-rose-200 bg-gradient-to-br from-[#fff5f6] to-white p-5">
      <h2 className="flex items-center gap-2 font-extrabold"><Bot size={20} className="text-rose-600" /> Agent — find products, attach MY affiliate link, build posts</h2>
      <p className="mt-1 text-sm text-stone-500">
        The agent researches <b>your saved product catalogue</b> (free, no Amazon browsing/scraping), picks the best matches,
        attaches <b>your</b> Tracking ID link automatically, and creates finished image + copy packages.
        You copy &amp; post manually — the agent never publishes by itself.
      </p>
      <ol className="mt-3 grid gap-2 text-sm text-stone-600 sm:grid-cols-4">
        <li className="flex items-start gap-1.5"><SearchCheck size={16} className="mt-0.5 shrink-0 text-rose-600" /> Researches your saved products</li>
        <li className="flex items-start gap-1.5"><Sparkles size={16} className="mt-0.5 shrink-0 text-rose-600" /> Suggests the best picks with reasons</li>
        <li className="flex items-start gap-1.5"><Link2 size={16} className="mt-0.5 shrink-0 text-rose-600" /> Attaches YOUR affiliate link (tag from Settings)</li>
        <li className="flex items-start gap-1.5"><ImagePlus size={16} className="mt-0.5 shrink-0 text-rose-600" /> Builds clear PNG image + post package</li>
      </ol>
      <form onSubmit={run} className="mt-4 flex flex-wrap gap-2">
        <input
          className="input min-w-[200px] flex-1"
          placeholder="Topic or keyword — e.g. jewellery, kurti, desk lamp… (blank = best overall picks)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Agent research topic"
        />
        <select className="select sm:w-56" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Agent category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.label}{c.departmentLabel ? ` (${c.departmentLabel})` : ""}</option>
          ))}
        </select>
        <select className="select sm:w-44" value={count} onChange={(e) => setCount(e.target.value)} aria-label="How many posts to build">
          <option value="5">Build 5 products</option>
          <option value="10">Build 10 products</option>
          <option value="15">Build 15 products</option>
        </select>
        <button type="submit" className="btn btn-primary" disabled={busy === "run"}>
          {busy === "run" ? <Loader2 size={16} className="animate-spin" /> : <Bot size={16} />} Run Agent — Find &amp; Build
        </button>
      </form>
      {msg && <p className={`flash mt-3 ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}
      <p className="hint mt-2">New packages appear in <b>Pin Library</b> below (status: Content ready). Products that already have a post are skipped automatically.</p>

      {suggestions.length > 0 && (
        <div className="mt-5">
          <h3 className="flex items-center gap-2 font-extrabold"><ClipboardList size={17} className="text-rose-600" /> Agent suggestions — top {suggestions.length} picks right now</h3>
          <p className="hint" style={{ marginTop: 2 }}>Ranked by match, verified link, photo &amp; clicks. Demo records are marked DEMO — replace them with real products in Research and the agent will rank those first.</p>
          <ol className="mt-3 space-y-2">
            {suggestions.map((s, i) => (
              <li key={s.productId} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-[#f3e3e3]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-sm font-extrabold text-white">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-tight">
                    {s.name}
                    {s.demo && <span className="st st-draft ml-2" style={{ fontSize: ".65rem" }}>DEMO</span>}
                  </p>
                  <p className="text-xs text-stone-500">
                    <span className="font-mono">{s.asin}</span> · {s.categoryLabel} → board: <b>{s.boardName}</b>
                  </p>
                  {s.reasons.length > 0 && <p className="text-xs text-stone-500">Why: {s.reasons.join(" · ")}</p>}
                </div>
                {s.pinId ? (
                  <Link href={`/studio/${s.pinId}`} className="btn btn-dark btn-sm shrink-0">Open post <ArrowRight size={13} /></Link>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm shrink-0" disabled={busy === s.productId} onClick={() => createOne(s)}>
                    {busy === s.productId ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Create post
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

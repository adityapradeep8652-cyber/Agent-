"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ClipboardCopy,
  Download,
  ImagePlus,
  Loader2,
  Pencil,
  Rocket,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  approvePinAction,
  deletePinAction,
  markPinPublishedManuallyAction,
  regenerateImageAction,
  setPinImagePromptAction,
  updatePinAction,
  type ActionResult,
} from "@/lib/actions";
import {
  PRODUCT_LINK_LABELS,
  STUDIO_STATUS_LABELS,
  STUDIO_STATUSES,
  buildPinPackage,
  hashtagsFromKeywords,
  type ProductLinkStatus,
  type StudioStatus,
} from "@/lib/studio";

export interface ReadyToPostPin {
  id: string;
  title: string;
  description: string;
  altText: string;
  keywords: string[];
  linkUrl: string | null;
  boardId: string | null;
  imageUrl: string | null;
  imagePrompt: string;
  status: string;
  studioStatus: StudioStatus;
  manualPinUrl: string | null;
}

export interface ReadyToPostProduct {
  id: string;
  name: string;
  asin: string;
  marketplace: string;
  affiliateUrl: string;
  productUrl: string;
  linkStatus: ProductLinkStatus;
}

type EditSection = "title" | "description" | "keywords" | "prompt" | null;

const LINK_TONE: Record<ProductLinkStatus, string> = {
  verified: "st-published",
  untagged: "st-pending_review",
  missing: "st-rejected",
  demo: "st-draft",
};

export function ReadyToPost({
  pin,
  product,
  boardName,
  trackingId,
  disclosureText,
  providerLabel,
}: {
  pin: ReadyToPostPin;
  product: ReadyToPostProduct | null;
  boardName: string | null;
  trackingId: string | null;
  disclosureText: string;
  providerLabel: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(pin.title);
  const [description, setDescription] = useState(pin.description);
  const [keywordsStr, setKeywordsStr] = useState(pin.keywords.join(", "));
  const [linkUrl, setLinkUrl] = useState(pin.linkUrl || "");
  const [prompt, setPrompt] = useState(pin.imagePrompt);
  const [manualUrl, setManualUrl] = useState(pin.manualPinUrl || "");
  const [editing, setEditing] = useState<EditSection>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apiPublished = pin.status === "published" || pin.status === "publishing";
  const keywords = keywordsStr.split(",").map((k) => k.trim()).filter(Boolean);
  const hashtags = hashtagsFromKeywords(keywords);
  const destination = linkUrl.trim() || product?.affiliateUrl || "";

  async function run(label: string, fn: () => Promise<ActionResult>, after?: () => void) {
    setBusy(label);
    setMsg(null);
    try {
      const result = await fn();
      setMsg({ ok: result.ok, text: result.message });
      if (result.ok) {
        router.refresh();
        after?.();
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  const saveFields = (label: string) =>
    run(label, () =>
      updatePinAction(pin.id, {
        title,
        description,
        altText: pin.altText,
        linkUrl,
        boardId: pin.boardId || "",
        keywords: keywordsStr,
      }),
    );

  async function copyText(label: string, text: string) {
    if (!text.trim()) {
      setMsg({ ok: false, text: `Nothing to copy for ${label} yet.` });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setMsg({ ok: true, text: `${label} copied ✓ — now paste it in Pinterest.` });
  }

  const packageText = () =>
    buildPinPackage({
      title,
      description,
      keywords,
      productName: product?.name,
      asin: product?.asin,
      destinationUrl: destination || null,
      boardName,
      disclosure: disclosureText,
    });

  const statusIndex = STUDIO_STATUSES.indexOf(pin.studioStatus);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}
      {apiPublished && (
        <p className="flash flash-ok">This pin was already published through the Pinterest API{pin.manualPinUrl ? "" : ""}. You can still copy its package below.</p>
      )}
      {pin.studioStatus === "published_manually" && (
        <p className="flash flash-ok">
          Marked as published manually ✓
          {pin.manualPinUrl ? <> — <a className="underline" href={pin.manualPinUrl} target="_blank" rel="noreferrer">view your Pinterest pin</a></> : ""}
        </p>
      )}

      {/* Status stepper */}
      <section className="card p-4">
        <div className="flex flex-wrap gap-1.5" aria-label="Post status">
          {STUDIO_STATUSES.map((s, i) => (
            <span
              key={s}
              className={`st ${i < statusIndex ? "st-published" : i === statusIndex ? "st-approved" : "st-draft"}`}
              style={{ fontSize: ".72rem" }}
            >
              {i < statusIndex ? "✓ " : ""}{STUDIO_STATUS_LABELS[s]}
            </span>
          ))}
        </div>
        <p className="hint mt-2">Manual publishing only in this studio — nothing posts to Pinterest until YOU upload it. Scheduling/API publishing lives on the full pin page.</p>
      </section>

      {/* Image */}
      <section className="card overflow-hidden">
        <div className="bg-stone-100">
          {pin.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pin.imageUrl} alt={title} className="mx-auto max-h-[560px] w-full object-contain" />
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-stone-400">No image yet — tap Regenerate image</div>
          )}
        </div>
        <div className="p-4">
          <p className="hint" style={{ marginTop: 0 }}>Image by {providerLabel} — free local rendering in demo mode; a real AI provider uses the prompt below when one is enabled.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {pin.imageUrl ? (
              <a className="btn btn-dark" href={pin.imageUrl} download={pin.imageUrl.split("/").pop() || "pin-image"}>
                <Download size={16} /> Download image
              </a>
            ) : (
              <span className="btn btn-ghost" aria-disabled="true">No image to download yet</span>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy || apiPublished}
              onClick={() => run("image", () => regenerateImageAction(pin.id))}
            >
              {busy === "image" ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} Regenerate image
            </button>
            <button type="button" className="btn btn-ghost" disabled={apiPublished} onClick={() => setEditing(editing === "prompt" ? null : "prompt")}>
              <Pencil size={16} /> Edit image prompt
            </button>
          </div>
          {editing === "prompt" ? (
            <div className="mt-3 space-y-2">
              <textarea className="textarea" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label="Image prompt" />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  disabled={!!busy}
                  onClick={() => run("prompt", () => setPinImagePromptAction(pin.id, prompt), () => setEditing(null))}
                >
                  {busy === "prompt" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save prompt
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPrompt(pin.imagePrompt); setEditing(null); }}>
                  <X size={14} /> Cancel
                </button>
              </div>
              <p className="hint">Then tap <b>Regenerate image</b> to apply it.</p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-stone-400"><span className="font-bold">Prompt:</span> <span className="font-mono">{pin.imagePrompt}</span></p>
          )}
        </div>
      </section>

      {/* BIG copy complete package */}
      <button
        type="button"
        className="btn btn-primary w-full py-4 text-base"
        onClick={() => copyText("Complete pin package", packageText())}
      >
        <ClipboardCopy size={20} /> COPY COMPLETE PIN PACKAGE
      </button>
      <p className="hint -mt-2 text-center">One tap copies TITLE + DESCRIPTION + KEYWORDS + HASHTAGS + PRODUCT + ASIN + DISCLOSURE + LINK + BOARD — ready to paste into Pinterest.</p>

      {/* Title */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-400">Title</h3>
          <div className="flex gap-1.5">
            {!apiPublished && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditing(editing === "title" ? null : "title")}><Pencil size={12} /> Edit</button>
            )}
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("Title", title)}><ClipboardCopy size={12} /> Copy</button>
          </div>
        </div>
        {editing === "title" ? (
          <div className="mt-2 space-y-2">
            <input className="input text-lg font-bold" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Edit title" />
            <div className="flex gap-2">
              <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={() => saveFields("save-title").then(() => setEditing(null))}>
                {busy === "save-title" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save title
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTitle(pin.title); setEditing(null); }}><X size={14} /> Cancel</button>
            </div>
          </div>
        ) : (
          <p className="mt-1 text-xl font-extrabold leading-snug">{title}</p>
        )}
      </section>

      {/* Description */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-400">Description</h3>
          <div className="flex gap-1.5">
            {!apiPublished && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditing(editing === "description" ? null : "description")}><Pencil size={12} /> Edit</button>
            )}
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("Description", description)}><ClipboardCopy size={12} /> Copy</button>
          </div>
        </div>
        {editing === "description" ? (
          <div className="mt-2 space-y-2">
            <textarea className="textarea" rows={6} maxLength={900} value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Edit description" />
            <div className="flex gap-2">
              <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={() => saveFields("save-desc").then(() => setEditing(null))}>
                {busy === "save-desc" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save description
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDescription(pin.description); setEditing(null); }}><X size={14} /> Cancel</button>
            </div>
          </div>
        ) : (
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-700">{description}</p>
        )}
      </section>

      {/* Keywords + hashtags */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-400">Keywords &amp; hashtags</h3>
          <div className="flex gap-1.5">
            {!apiPublished && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditing(editing === "keywords" ? null : "keywords")}><Pencil size={12} /> Edit</button>
            )}
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("Keywords", keywords.join(", "))}><ClipboardCopy size={12} /> Copy keywords</button>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("Hashtags", hashtags)}><ClipboardCopy size={12} /> Copy hashtags</button>
          </div>
        </div>
        {editing === "keywords" ? (
          <div className="mt-2 space-y-2">
            <input className="input" value={keywordsStr} onChange={(e) => setKeywordsStr(e.target.value)} aria-label="Edit keywords" placeholder="comma, separated, keywords" />
            <div className="flex gap-2">
              <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={() => saveFields("save-kw").then(() => setEditing(null))}>
                {busy === "save-kw" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save keywords
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setKeywordsStr(pin.keywords.join(", ")); setEditing(null); }}><X size={14} /> Cancel</button>
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {keywords.map((k) => <span key={k} className="chip" style={{ fontSize: ".75rem" }}>{k}</span>)}
              {keywords.length === 0 && <span className="text-sm text-stone-400">No keywords yet</span>}
            </div>
            <p className="text-sm font-semibold text-rose-600">{hashtags || "—"}</p>
          </div>
        )}
      </section>

      {/* Product */}
      <section className="card p-4 sm:p-5">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-400">Product &amp; affiliate link</h3>
        {product ? (
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><dt className="text-[11px] font-bold uppercase text-stone-400">Product</dt><dd className="font-bold">{product.name}</dd></div>
              <span className={`st ${LINK_TONE[product.linkStatus]}`} style={{ fontSize: ".68rem" }}>{PRODUCT_LINK_LABELS[product.linkStatus]}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div><dt className="text-[11px] font-bold uppercase text-stone-400">ASIN</dt><dd className="font-mono font-bold">{product.asin}</dd></div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("ASIN", product.asin)}><ClipboardCopy size={12} /> Copy</button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div><dt className="text-[11px] font-bold uppercase text-stone-400">Marketplace</dt><dd>{product.marketplace}</dd></div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><dt className="text-[11px] font-bold uppercase text-stone-400">Your Tracking ID</dt><dd className="font-mono font-bold">{trackingId || "Not saved yet"}</dd></div>
              {!trackingId && <a href="/settings" className="btn btn-primary btn-xs">Add in Settings</a>}
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1"><dt className="text-[11px] font-bold uppercase text-stone-400">Affiliate link (from product)</dt><dd className="break-all font-mono text-xs">{product.affiliateUrl || product.productUrl}</dd></div>
              <button type="button" className="btn btn-ghost btn-xs shrink-0" onClick={() => copyText("Affiliate link", product.affiliateUrl || product.productUrl)}><ClipboardCopy size={12} /> Copy</button>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-stone-500">No saved product attached to this pin. Paste your authorized affiliate link below — or pick a product in <a className="font-bold text-rose-600 hover:underline" href="/studio">Research</a> and tap <b>Make Pin Package</b>.</p>
        )}

        <div className="mt-4">
          <label className="label" htmlFor="dest-link">Destination link on this pin</label>
          <div className="flex flex-wrap gap-2">
            <input
              id="dest-link"
              className="input min-w-[220px] flex-1 font-mono text-sm"
              placeholder="https://www.amazon.in/dp/…?tag=yourname-21"
              value={linkUrl}
              disabled={apiPublished}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
            <button type="button" className="btn btn-dark btn-sm" disabled={!!busy || apiPublished} onClick={() => saveFields("save-link")}>
              {busy === "save-link" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save link
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText("Destination link", destination)}><ClipboardCopy size={14} /> Copy</button>
          </div>
          <p className="hint">
            {product && !trackingId
              ? "Missing requirement: add your Tracking ID once in Settings → Amazon Associates and this product's link becomes a tagged affiliate link automatically."
              : "Your saved Tracking ID is applied automatically — you never type it per product. Untagged Amazon links earn ₹0 commission."}
          </p>
        </div>
      </section>

      {/* Board */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-400">Suggested Pinterest board</h3>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => copyText("Board name", boardName || "")}><ClipboardCopy size={12} /> Copy board name</button>
        </div>
        <p className="mt-1 text-lg font-bold">{boardName || "No board selected yet"}</p>
        <p className="hint">Use this exact board name in Pinterest when you upload. Change it on the <a className="font-bold text-rose-600 hover:underline" href={`/pins/${pin.id}`}>full pin page</a>.</p>
      </section>

      {/* Finish actions */}
      <section className="card p-4 sm:p-5">
        <h3 className="font-extrabold">Finish</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>Tap <b>COPY COMPLETE PIN PACKAGE</b> above and <b>Download image</b>.</li>
          <li>Open Pinterest → <b>Create Pin</b> → upload image → paste the package fields → pick the board.</li>
          <li>Come back here and mark it published (below). Optional: paste your pin URL for the record.</li>
        </ol>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          {pin.studioStatus !== "approved" && pin.studioStatus !== "published_manually" && pin.status !== "approved" && pin.status !== "scheduled" && (
            <button type="button" className="btn btn-dark" disabled={!!busy || apiPublished} onClick={() => run("approve", () => approvePinAction(pin.id, null))}>
              {busy === "approve" ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Approve post
            </button>
          )}
          <div className="min-w-[240px] flex-1">
            <label className="label" htmlFor="manual-url">Your Pinterest pin URL (optional)</label>
            <input id="manual-url" className="input font-mono text-sm" placeholder="https://www.pinterest.com/pin/…" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!busy || pin.studioStatus === "published_manually"}
            onClick={() => run("manual", () => markPinPublishedManuallyAction(pin.id, manualUrl))}
          >
            {busy === "manual" ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />}
            {pin.studioStatus === "published_manually" ? "Published manually ✓" : "Mark published manually"}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`/pins/${pin.id}`} className="btn btn-ghost btn-sm"><SlidersHorizontal size={14} /> Full editor (boards, schedule, API publish)</a>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={!!busy}
            onClick={() => {
              if (window.confirm("Delete this saved post? This can't be undone.")) {
                run("delete", () => deletePinAction(pin.id), () => router.push("/studio"));
              }
            }}
          >
            <Trash2 size={14} /> Delete post
          </button>
        </div>
        <p className="hint mt-3">Saved automatically in your Pin Library — drafts survive refreshes and restarts. This studio never posts by itself.</p>
      </section>
    </div>
  );
}

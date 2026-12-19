"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Download,
  Copy,
  ImagePlus,
  Loader2,
  RefreshCw,
  Rocket,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { hasTag, isAmazonUrl, withDisclosure } from "@/lib/amazon";
import { formatLabel } from "@/lib/categories";
import {
  approvePinAction,
  cancelScheduleAction,
  convertPinLinkAction,
  deletePinAction,
  duplicatePinAction,
  publishNowAction,
  regenerateCopyAction,
  regenerateImageAction,
  rejectPinAction,
  schedulePinAction,
  submitPinAction,
  updatePinAction,
  uploadPinImageAction,
} from "@/lib/actions";
import { fmtDateFull, toLocalInputValue } from "@/lib/format";
import type { Board, Pin } from "@/lib/types";

export function PinEditor({ pin, boards, amazonConfigured = false, affiliateProducts = [] }: { pin: Pin; boards: Board[]; amazonConfigured?: boolean; affiliateProducts?: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [title, setTitle] = useState(pin.title);
  const [description, setDescription] = useState(pin.description);
  const [altText, setAltText] = useState(pin.altText);
  const [linkUrl, setLinkUrl] = useState(pin.linkUrl || "");
  const [boardId, setBoardId] = useState(pin.boardId || "");
  const [keywords, setKeywords] = useState(pin.keywords.join(", "));
  const [scheduleAt, setScheduleAt] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const published = pin.status === "published" || pin.status === "publishing";

  async function run(label: string, fn: () => Promise<{ ok: boolean; message: string; id?: string }>, after?: (id?: string) => void) {
    setBusy(label);
    setMsg(null);
    try {
      const result = await fn();
      setMsg({ ok: result.ok, text: result.message });
      router.refresh();
      if (result.ok && after) after(result.id);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  const save = () =>
    run("save", () =>
      updatePinAction(pin.id, { title, description, altText, linkUrl, boardId, keywords })
    );
  const approve = (when?: string | null) =>
    run("approve", () => approvePinAction(pin.id, when || null));
  const schedule = () => {
    if (!scheduleAt) { setMsg({ ok: false, text: "Pick a date and time first." }); return; }
    const iso = new Date(scheduleAt).toISOString();
    if (pin.status === "approved") run("schedule", () => schedulePinAction(pin.id, iso));
    else approve(iso);
  };

  // ── Easy-mode helpers: schedule tomorrow + copy-&-paste post pack ──────────
  const hashtags = keywords
    .split(",")
    .map((k) => "#" + k.trim().replace(/[^a-zA-Z0-9]+/g, ""))
    .filter((h) => h.length > 1)
    .join(" ");

  function tomorrowAt9amInputValue(): string {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  const scheduleTomorrow = () => {
    const v = tomorrowAt9amInputValue();
    setScheduleAt(v);
    const iso = new Date(v).toISOString();
    if (pin.status === "approved" || pin.status === "scheduled") {
      run("schedule", () => schedulePinAction(pin.id, iso));
    } else {
      run("approve", () => approvePinAction(pin.id, iso));
    }
  };

  async function copyText(label: string, text: string) {
    if (!text.trim()) {
      setMsg({ ok: false, text: "Nothing to copy there yet — type it above first." });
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
    setMsg({ ok: true, text: `${label} copied ✓ — go to Pinterest → Create Pin → paste.` });
  }

  const packDescription = () => withDisclosure(description, { enabled: isAmazonUrl(linkUrl) });
  const packEverything = () =>
    [title.trim(), packDescription(), hashtags, linkUrl.trim()].filter(Boolean).join("\n\n");

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      {/* Image side */}
      <div>
        <div className="card overflow-hidden">
          <div className="aspect-[2/3] bg-stone-100">
            {pin.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pin.imageUrl} alt={pin.altText || pin.title} className="pin-img" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-stone-400">No image yet</div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 p-3">
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || published}
              onClick={() => run("image", () => regenerateImageAction(pin.id))}>
              {busy === "image" ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Regenerate image
            </button>
            <label className={`btn btn-ghost btn-sm ${published ? "opacity-50" : ""}`}>
              <Upload size={14} /> Upload
              <input
                type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={published}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const fd = new FormData();
                  fd.set("image", f);
                  await run("upload", () => uploadPinImageAction(pin.id, fd));
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>

        <div className="card mt-4 p-4 text-sm">
          <h3 className="font-bold">AI provenance</h3>
          <dl className="mt-2 space-y-1.5 text-stone-600">
            <div className="flex justify-between gap-3"><dt className="text-stone-400">Provider</dt><dd className="font-semibold">{pin.ai.provider}{pin.ai.model ? ` · ${pin.ai.model}` : ""}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-400">Topic</dt><dd className="font-semibold text-right">{pin.ai.topic}</dd></div>
            {pin.taxonomy && <div className="flex justify-between gap-3"><dt className="text-stone-400">Category</dt><dd className="font-semibold text-right">{pin.taxonomy.label}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-stone-400">Format</dt><dd className="font-semibold text-right">{formatLabel(pin.format)}</dd></div>
            {pin.affiliateProductId && <div className="flex justify-between gap-3"><dt className="text-stone-400">Affiliate product</dt><dd className="font-semibold text-right">{affiliateProducts.find((p) => p.id === pin.affiliateProductId)?.name || pin.affiliateProductId}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-stone-400">Generated</dt><dd className="font-semibold">{fmtDateFull(pin.ai.generatedAt)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-400">Approved</dt><dd className="font-semibold">{pin.reviewedAt ? `${pin.reviewedBy} · ${fmtDateFull(pin.reviewedAt)}` : "—"}</dd></div>
          </dl>
          {pin.ai.warnings?.map((w) => (
            <p key={w} className="flash flash-warn mt-3" style={{ fontSize: ".78rem", padding: ".5rem .7rem" }}>{w}</p>
          ))}
          {pin.approvedSnapshotHash && (
            <p className="hint mt-2">Approval is bound to this exact pin content. Editing copy, board or image sends it back to review.</p>
          )}
        </div>
      </div>

      {/* Form side */}
      <div className="card p-5 sm:p-6">
        {msg && <p className={`flash mb-4 ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}
        {published && (
          <p className="flash flash-ok mb-4">
            This pin is live{pin.pinterestPinUrl ? <> — <a className="underline" href={pin.pinterestPinUrl} target="_blank" rel="noreferrer">view on Pinterest</a></> : ""}. Editing a live pin isn't supported by the API for most apps, so fields below are read-only.
          </p>
        )}
        {pin.status === "failed" && pin.lastError && (
          <p className="flash flash-err mb-4">Last publish error: {pin.lastError} Fix the cause (usually the board), then Save and resubmit for review.</p>
        )}
        {pin.status === "rejected" && (
          <p className="flash flash-warn mb-4">Rejected: {pin.rejectionReason || "No reason given."} Edit and resubmit when ready.</p>
        )}

        <fieldset disabled={published} className="space-y-4">
          <div>
            <label className="label" htmlFor="t">Title <span className="kbd-note">({title.length}/100)</span></label>
            <input id="t" className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="d">Description <span className="kbd-note">({description.length}/800)</span></label>
            <textarea id="d" className="textarea" rows={4} value={description} maxLength={900} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="b">Board</label>
              <select id="b" className="select" value={boardId} onChange={(e) => setBoardId(e.target.value)}>
                <option value="">Select a board…</option>
                {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <p className="hint">Boards come from the connected Pinterest account (sync in Boards).</p>
            </div>
            <div>
              <label className="label" htmlFor="l">Destination link</label>
              <input id="l" className="input" placeholder="https://… or /p/<product> for an Amazon landing page" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
              {pin.linkUrl?.startsWith("/p/") && (
                <p className="hint" style={{ marginTop: ".45rem" }}>
                  <span className="st st-approved">Amazon landing page</span>{" "}
                  <span>Hosted on your domain with the required disclosure + tracked Amazon button. The absolute URL is formed at publish time from APP_BASE_URL.</span>
                </p>
              )}
              {isAmazonUrl(pin.linkUrl) && (
                <p className="hint" style={{ marginTop: ".45rem" }}>
                  {hasTag(pin.linkUrl) ? (
                    <span className="st st-approved">Amazon affiliate link — tagged ✓ (you earn on qualifying purchases)</span>
                  ) : (
                    <span className="st st-pending_review">Amazon link WITHOUT your tag — no commission</span>
                  )}
                  {!hasTag(pin.linkUrl) && !published && (
                    <span className="mt-1.5 block">
                      {amazonConfigured ? (
                        <button
                          type="button" className="btn btn-primary btn-xs" disabled={!!busy || linkUrl !== (pin.linkUrl || "")}
                          onClick={() => run("convert", () => convertPinLinkAction(pin.id))}
                        >
                          {busy === "convert" ? <Loader2 size={12} className="animate-spin" /> : null} Convert to my tagged affiliate link
                        </button>
                      ) : (
                        <span>Add your tracking ID in <a className="font-bold text-rose-600 hover:underline" href="/settings">Settings → Amazon Associates</a>, then convert.</span>
                      )}
                      {linkUrl !== (pin.linkUrl || "") && <span className="ml-2">Save changes first.</span>}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="k">Keywords (comma separated)</label>
            <input id="k" className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
            <p className="hint">Planning/search data inside PinPilot — Pinterest's Create Pin API has no keywords field, so these also shape the alt text and description.</p>
          </div>
          <div>
            <label className="label" htmlFor="a">Alt text <span className="kbd-note">({altText.length}/500)</span></label>
            <textarea id="a" className="textarea" rows={2} value={altText} maxLength={550} onChange={(e) => setAltText(e.target.value)} />
          </div>
        </fieldset>

        {!published && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={save}>
              {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save changes
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy}
              onClick={() => run("copy", () => regenerateCopyAction(pin.id))}>
              {busy === "copy" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Regenerate copy
            </button>
          </div>
        )}

        <hr className="divider my-6" />

        {/* Approval zone */}
        <h3 className="font-extrabold">Review &amp; publish</h3>
        <p className="text-sm text-stone-500">Approval is the gate: the publishing worker refuses anything unapproved or edited after approval.</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {["draft", "rejected", "failed"].includes(pin.status) && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("submit", () => submitPinAction(pin.id))}>
              <Send size={14} /> Submit for review
            </button>
          )}
          {["pending_review", "draft", "rejected", "failed"].includes(pin.status) && (
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => approve()}>
              {busy === "approve" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Approve pin
            </button>
          )}
          {pin.status === "scheduled" && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("cancel", () => cancelScheduleAction(pin.id))}>
              <X size={14} /> Cancel schedule
            </button>
          )}
          {(pin.status === "approved" || pin.status === "scheduled") && (
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run("publish", () => publishNowAction(pin.id))}>
              {busy === "publish" ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Publish now
            </button>
          )}
        </div>

        {!published && (
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <div>
              <label className="label" htmlFor="sched">Schedule for</label>
              <input id="sched" type="datetime-local" className="input" style={{ width: 230 }} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
            </div>
            <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={schedule}>
              <CalendarClock size={14} /> {pin.status === "approved" ? "Schedule pin" : "Approve & schedule"}
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={scheduleTomorrow}>
              <CalendarClock size={14} /> Tomorrow 9:00 AM
            </button>
            <span className="hint" style={{ marginTop: 0 }}>
              {pin.scheduledAt && pin.status === "scheduled" ? `Currently scheduled: ${fmtDateFull(pin.scheduledAt)}` : "Leave empty and use Publish now when ready."}
            </span>
          </div>
        )}

        {!published && pin.status !== "approved" && pin.status !== "scheduled" && (
          <div className="mt-5 flex flex-wrap items-end gap-2">
            <div className="min-w-[240px] flex-1">
              <label className="label" htmlFor="rej">Reject reason (optional)</label>
              <input id="rej" className="input" placeholder="e.g. title too clickbaity" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            </div>
            <button type="button" className="btn btn-danger btn-sm" disabled={!!busy}
              onClick={() => run("reject", () => rejectPinAction(pin.id, rejectReason))}>
              <X size={14} /> Reject
            </button>
          </div>
        )}

        <hr className="divider my-6" />

        {/* Easy manual posting pack — the free way while the API app is in review */}
        <h3 className="font-extrabold">Easy post on Pinterest — copy &amp; paste (free manual way)</h3>
        <p className="mt-1 text-sm text-stone-500">
          No API needed: download the image, open Pinterest → <b>Create Pin</b>, upload the image, then paste title, description and link.
          The Amazon disclosure is added automatically when your link is an Amazon link.
        </p>
        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm text-stone-600">
          <li>Download the pin image below (phone: long-press the image → Save).</li>
          <li>In Pinterest, tap <b>Create</b> → <b>Pin</b> → upload the image.</li>
          <li>Paste title, description and your Amazon link → choose the board → Publish.</li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          {pin.imageUrl ? (
            <a className="btn btn-dark btn-sm" href={pin.imageUrl} download={pin.imageUrl.split("/").pop() || "pin-image"}>
              <Download size={14} /> Download image
            </a>
          ) : (
            <span className="btn btn-ghost btn-sm" aria-disabled="true">No image to download yet</span>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText("Title", title)}><Copy size={14} /> Copy title</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText("Description", packDescription())}><Copy size={14} /> Copy description</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText("Hashtags", hashtags)}><Copy size={14} /> Copy hashtags</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText("Link", linkUrl)}><Copy size={14} /> Copy link</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => copyText("Everything", packEverything())}><Copy size={14} /> Copy everything</button>
        </div>
        <p className="hint mt-2">Copy buttons use the text exactly as shown above — click <b>Save changes</b> first if you edited anything. Paste your Amazon affiliate link (with your `tag-21` ID) in the Destination link box above; use <b>Convert to my tagged affiliate link</b> if it has no tag yet.</p>

        <hr className="divider my-6" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy}
            onClick={() => run("dup", () => duplicatePinAction(pin.id), (id) => { if (id) router.push(`/pins/${id}`); })}>
            <Copy size={14} /> Duplicate
          </button>
          {!published && (
            <button type="button" className="btn btn-danger btn-sm" disabled={!!busy}
              onClick={() => { if (window.confirm("Delete this pin? This can't be undone.")) run("del", () => deletePinAction(pin.id), () => router.push("/pins")); }}>
              <Trash2 size={14} /> Delete pin
            </button>
          )}
        </div>
        <p className="hint mt-4">Current schedule value: {toLocalInputValue(pin.scheduledAt) || "—"}</p>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Pause, Play, Plus, Rocket, Trash2, Zap } from "lucide-react";
import {
  createRuleAction,
  deleteRuleAction,
  runRuleNowAction,
  runTickNowAction,
  toggleRuleAction,
  updateSettingsAction,
} from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { CATEGORIES, DEPARTMENTS, PIN_FORMATS, getCategory } from "@/lib/categories";
import { fmtDateFull, timeAgo } from "@/lib/format";
import type { AutomationRule, AutomationSettings, Board, RuleFrequency } from "@/lib/types";

const FREQ_LABELS: Record<RuleFrequency, string> = {
  daily: "Daily",
  every_3_days: "Every 3 days",
  weekly: "Weekly",
};

export function AutomationPanel({
  rules, boards, settings, pinterestMode,
}: {
  rules: AutomationRule[];
  boards: Board[];
  settings: AutomationSettings;
  pinterestMode: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [niche, setNiche] = useState("home");
  const [boardId, setBoardId] = useState(boards[0]?.id || "");
  const [keywords, setKeywords] = useState("");
  const [count, setCount] = useState(3);
  const [frequency, setFrequency] = useState<RuleFrequency>("daily");
  const [runAtTime, setRunAtTime] = useState("09:00");
  const [ruleCategoryId, setRuleCategoryId] = useState("");
  const [ruleFormat, setRuleFormat] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Settings state
  const [workerEnabled, setWorkerEnabled] = useState(settings.workerEnabled);
  const [maxAttempts, setMaxAttempts] = useState(settings.maxPublishAttempts);
  const [backoff, setBackoff] = useState(settings.backoffBaseSeconds);
  const [simulate, setSimulate] = useState(settings.simulateFailureOnce);
  const [timezone, setTimezone] = useState(settings.timezone || "Asia/Kolkata");

  async function createRule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result = await createRuleAction({
      name, topic, niche,
      boardId: boardId || null,
      linkUrl: null,
      keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean),
      countPerRun: count, frequency, runAtTime, enabled: true,
      categoryId: ruleCategoryId || null, format: (ruleFormat || undefined) as never,
    });
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    if (result.ok) { setName(""); setTopic(""); setKeywords(""); router.refresh(); }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result = await updateSettingsAction({
      workerEnabled, maxPublishAttempts: maxAttempts, backoffBaseSeconds: backoff, simulateFailureOnce: simulate, timezone,
    });
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}

      <section className="card grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 font-extrabold"><Zap size={18} className="text-rose-600" /> Worker status</h2>
          <p className="mt-1 text-sm text-stone-500">
            Last tick {timeAgo(settings.lastTickAt)}
            {settings.lastTickSummary ? <> — <span className="font-semibold text-stone-700">{settings.lastTickSummary}</span></> : ""}
          </p>
          <p className="hint">The worker ticks every 10 seconds in this deployment (or via cron on /api/worker/tick): it runs due rules, publishes due approved pins with retries, refreshes tokens and syncs analytics.</p>
        </div>
        <ActionButton className="btn btn-primary" run={() => runTickNowAction()}>
          <Rocket size={16} /> Run worker tick now
        </ActionButton>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-extrabold">Generation rules</h2>
        <p className="mt-1 text-sm text-stone-500">
          Rules auto-generate pins into the review queue on a schedule. They <b>never publish</b> — approval stays manual, always.
        </p>
        <div className="mt-4 space-y-3">
          {rules.length === 0 && <p className="text-sm text-stone-500">No rules yet. Create one below.</p>}
          {rules.map((rule) => (
            <div key={rule.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ede4d8] bg-[#fffdf9] px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600"><Bot size={17} /></span>
              <div className="min-w-[200px] flex-1">
                <p className="font-bold leading-tight">{rule.name} {!rule.enabled && <span className="kbd-note">(paused)</span>}</p>
                <p className="text-xs text-stone-500">
                  “{rule.topic}”{rule.categoryId && getCategory(rule.categoryId) ? ` · ${getCategory(rule.categoryId)!.label}` : ""} · {rule.countPerRun} pin(s) · {FREQ_LABELS[rule.frequency]} at {rule.runAtTime} ({settings.timezone || "Asia/Kolkata"})
                  {rule.enabled && rule.nextRunAt ? ` · next ${fmtDateFull(rule.nextRunAt)}` : ""}
                  {rule.lastRunAt ? ` · last run ${timeAgo(rule.lastRunAt)}` : ""}
                </p>
              </div>
              <ActionButton className="btn btn-ghost btn-sm" run={() => runRuleNowAction(rule.id)}>
                <Zap size={14} /> Run now
              </ActionButton>
              <ActionButton
                className="btn btn-ghost btn-sm"
                run={() => toggleRuleAction(rule.id, !rule.enabled)}
              >
                {rule.enabled ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Enable</>}
              </ActionButton>
              <ActionButton className="btn btn-danger btn-sm" confirmText="Delete this rule?" run={() => deleteRuleAction(rule.id)}>
                <Trash2 size={14} />
              </ActionButton>
            </div>
          ))}
        </div>

        <form onSubmit={createRule} className="mt-6 border-t border-[#ede4d8] pt-5">
          <h3 className="font-bold">New rule</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="rname">Rule name</label><input id="rname" className="input" placeholder="Daily home inspiration" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label className="label" htmlFor="rniche">Niche</label>
              <select id="rniche" className="select" value={niche} onChange={(e) => setNiche(e.target.value)}>
                <option value="home">Home & living</option><option value="food">Food & recipes</option>
                <option value="travel">Travel</option><option value="fashion">Fashion</option>
                <option value="fitness">Fitness</option><option value="business">Business</option>
                <option value="diy">DIY & crafts</option><option value="generic">General</option>
              </select>
            </div>
            <div><label className="label" htmlFor="rcat">Category (optional)</label>
              <select id="rcat" className="select" value={ruleCategoryId} onChange={(e) => setRuleCategoryId(e.target.value)}>
                <option value="">No category</option>
                {DEPARTMENTS.map((d) => (
                  <optgroup key={d.id} label={d.label}>
                    {CATEGORIES.filter((c) => c.departmentId === d.id).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div><label className="label" htmlFor="rfmt">Pin format (optional)</label>
              <select id="rfmt" className="select" value={ruleFormat} onChange={(e) => setRuleFormat(e.target.value)}>
                <option value="">Auto from category</option>
                {PIN_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2"><label className="label" htmlFor="rtopic">Topic prompt</label><input id="rtopic" className="input" required placeholder="cozy home decor ideas for small spaces" value={topic} onChange={(e) => setTopic(e.target.value)} /></div>
            <div><label className="label" htmlFor="rboard">Board (optional)</label>
              <select id="rboard" className="select" value={boardId} onChange={(e) => setBoardId(e.target.value)}>
                <option value="">Default board</option>
                {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div><label className="label" htmlFor="rkw">Seed keywords</label><input id="rkw" className="input" placeholder="cozy home, small spaces" value={keywords} onChange={(e) => setKeywords(e.target.value)} /></div>
            <div><label className="label" htmlFor="rfreq">Frequency</label>
              <select id="rfreq" className="select" value={frequency} onChange={(e) => setFrequency(e.target.value as RuleFrequency)}>
                <option value="daily">Daily</option><option value="every_3_days">Every 3 days</option><option value="weekly">Weekly</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="rtime">Run at</label><input id="rtime" type="time" className="input" value={runAtTime} onChange={(e) => setRunAtTime(e.target.value)} /></div>
              <div><label className="label" htmlFor="rcount">Pins per run</label><input id="rcount" type="number" min={1} max={10} className="input" value={count} onChange={(e) => setCount(Number(e.target.value))} /></div>
            </div>
          </div>
          <button type="submit" disabled={busy || !topic.trim()} className="btn btn-primary btn-sm mt-4">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create rule
          </button>
        </form>
      </section>

      <form onSubmit={saveSettings} className="card p-5 sm:p-6">
        <h2 className="font-extrabold">Publishing &amp; retry settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="flex items-start gap-2.5 rounded-xl border border-[#ede4d8] p-3.5">
            <input type="checkbox" className="mt-0.5" checked={workerEnabled} onChange={(e) => setWorkerEnabled(e.target.checked)} />
            <span><b className="text-sm">Worker enabled</b><span className="hint block">Scheduler publishes due approved pins and runs rules.</span></span>
          </label>
          <div><label className="label" htmlFor="smax">Max publish attempts</label><input id="smax" type="number" min={1} max={6} className="input" value={maxAttempts} onChange={(e) => setMaxAttempts(Number(e.target.value))} /><p className="hint">Retryable errors only (network, 429, 5xx).</p></div>
          <div><label className="label" htmlFor="sback">Backoff base (seconds)</label><input id="sback" type="number" min={5} max={3600} className="input" value={backoff} onChange={(e) => setBackoff(Number(e.target.value))} /><p className="hint">Doubles each attempt: base, 2×, 4×…</p></div>
        </div>
        <div className="mt-4 max-w-sm">
          <label className="label" htmlFor="stz">Scheduling timezone</label>
          <input id="stz" className="input" list="tzlist" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" />
          <datalist id="tzlist">
            <option value="Asia/Kolkata" /><option value="UTC" /><option value="Asia/Dubai" /><option value="Europe/London" /><option value="America/New_York" /><option value="Australia/Sydney" />
          </datalist>
          <p className="hint">Rule run-times and “schedule for” times are interpreted in this zone. Instants are stored in UTC.</p>
        </div>
        <label className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 ${pinterestMode === "mock" ? "border-[#ede4d8]" : "opacity-50"}`}>
          <input type="checkbox" className="mt-0.5" checked={simulate} disabled={pinterestMode !== "mock"} onChange={(e) => setSimulate(e.target.checked)} />
          <span>
            <b className="text-sm">Demo: simulate one Pinterest outage</b>
            <span className="hint block">Mock mode only — the next publish attempt fails with a retryable 503, then the worker retries automatically and succeeds. Great for seeing the retry pipeline.</span>
          </span>
        </label>
        <button type="submit" disabled={busy} className="btn btn-dark btn-sm mt-4">
          {busy ? <Loader2 size={14} className="animate-spin" /> : null} Save settings
        </button>
      </form>
    </div>
  );
}

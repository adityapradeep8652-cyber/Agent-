import { CheckCircle2, Inbox, Rocket, Sparkles } from "lucide-react";
import { GenerateForm } from "@/components/GenerateForm";
import { aiProviderName } from "@/lib/ai";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: Sparkles, title: "1 · AI generates", body: "Image, title, description, alt text and keywords from your brief." },
  { icon: Inbox, title: "2 · You review", body: "Every pin waits in the queue. Edit anything, regenerate, then approve." },
  { icon: Rocket, title: "3 · Worker publishes", body: "Approved pins go out on schedule via the official Pinterest API — with retries." },
];

export default function GeneratePage() {
  const db = getDb();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Sparkles className="text-rose-600" /> Generate pins</h1>
        <p className="mt-1 text-sm text-stone-500">
          Describe the topic; PinPilot AI drafts the complete pin. Provider: <b>{aiProviderName()}</b> · {db.pins.filter((p) => p.status === "pending_review").length} pin(s) currently waiting for review.
        </p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.title} className="card flex gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600"><s.icon size={17} /></span>
            <span>
              <b className="block text-sm">{s.title}</b>
              <span className="text-xs leading-relaxed text-stone-500">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <GenerateForm
        boards={db.boards}
        aiProvider={aiProviderName()}
        products={db.affiliateProducts}
        amazonConfigured={Boolean(db.amazon.enabled && db.amazon.trackingId)}
      />

      <p className="flex items-center gap-2 text-sm text-stone-500">
        <CheckCircle2 size={15} className="text-emerald-600" />
        Approval is bound to the exact content you approve — if anyone edits the pin afterwards, it returns to the queue automatically.
      </p>
    </div>
  );
}

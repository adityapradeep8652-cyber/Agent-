import { Workflow } from "lucide-react";
import { AutomationPanel } from "@/components/AutomationPanel";
import { pinterestMode } from "@/lib/pinterest";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function AutomationPage() {
  const db = getDb();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Workflow className="text-rose-600" /> Automation</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          The worker runs on a 10-second tick in this deployment: <b>generation rules → review queue</b> (never straight to Pinterest),
          <b> approved + due pins → Pinterest</b> with exponential-backoff retries, token refresh, and hourly analytics sync.
        </p>
      </div>
      <AutomationPanel rules={db.automationRules} boards={db.boards} settings={db.settings} pinterestMode={pinterestMode()} />
    </div>
  );
}

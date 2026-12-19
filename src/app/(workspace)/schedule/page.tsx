import { CalendarClock } from "lucide-react";
import { ScheduleList } from "@/components/ScheduleList";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function SchedulePage() {
  const db = getDb();
  const scheduled = db.pins
    .filter((p) => p.status === "scheduled")
    .sort((a, b) => new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime());
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><CalendarClock className="text-rose-600" /> Schedule</h1>
        <p className="mt-1 text-sm text-stone-500">
          Approved pins waiting for their moment. Pinterest's API has no native scheduling, so PinPilot's worker publishes each pin when its time comes — with automatic retries on transient failures.
        </p>
      </div>
      <ScheduleList pins={scheduled} boards={db.boards} />
    </div>
  );
}

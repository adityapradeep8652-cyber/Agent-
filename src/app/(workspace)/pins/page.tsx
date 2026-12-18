import Link from "next/link";
import { Inbox, Sparkles } from "lucide-react";
import { ReviewQueue } from "@/components/ReviewQueue";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function PinsPage() {
  const db = getDb();
  const pins = [...db.pins].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const pending = pins.filter((p) => p.status === "pending_review").length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Inbox className="text-rose-600" /> Review queue</h1>
          <p className="mt-1 text-sm text-stone-500">
            {pending} pin(s) waiting for your decision. Nothing here can publish itself — <b>manual approval is mandatory</b> and enforced by the worker.
          </p>
        </div>
        <Link href="/generate" className="btn btn-primary ml-auto"><Sparkles size={16} /> Generate more pins</Link>
      </div>
      <ReviewQueue pins={pins} boards={db.boards} />
    </div>
  );
}

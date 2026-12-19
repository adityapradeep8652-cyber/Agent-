"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { cancelScheduleAction, publishNowAction, runTickNowAction } from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { boardName } from "@/components/ui";
import { fmtDateFull } from "@/lib/format";
import type { Board, Pin } from "@/lib/types";

export function ScheduleList({ pins, boards }: { pins: Pin[]; boards: Board[] }) {
  const now = Date.now();
  const due = pins.filter((p) => p.scheduledAt && new Date(p.scheduledAt).getTime() <= now);
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <p className="text-sm font-semibold">
          {pins.length} scheduled pin(s) · <span className="text-rose-700 font-bold">{due.length} due now</span>
        </p>
        <span className="ml-auto">
          <ActionButton className="btn btn-primary btn-sm" run={() => runTickNowAction()}>
            <CalendarClock size={14} /> Publish due pins now
          </ActionButton>
        </span>
      </div>

      {pins.length === 0 ? (
        <div className="card p-10 text-center text-sm text-stone-500">
          Nothing scheduled. Approve a pin and schedule it from the <Link className="font-bold text-rose-600 hover:underline" href="/pins">review queue</Link>.
        </div>
      ) : (
        <div className="space-y-3">
          {pins.map((pin) => {
            const isDue = pin.scheduledAt ? new Date(pin.scheduledAt).getTime() <= now : false;
            return (
              <div key={pin.id} className="card flex flex-wrap items-center gap-3 p-3">
                <Link href={`/pins/${pin.id}`} className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                  {pin.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pin.imageUrl} alt="" className="pin-img" loading="lazy" />
                  )}
                </Link>
                <div className="min-w-[200px] flex-1">
                  <Link href={`/pins/${pin.id}`} className="font-bold leading-tight hover:text-rose-700">{pin.title}</Link>
                  <p className="text-xs text-stone-500">
                    {boardName(boards, pin.boardId)} · {fmtDateFull(pin.scheduledAt)}
                    {isDue ? <span className="ml-2 font-bold text-rose-700">due — waiting for worker tick</span> : ""}
                    {pin.nextRetryAt && pin.status === "scheduled" ? ` · retry ${fmtDateFull(pin.nextRetryAt)}` : ""}
                  </p>
                  {pin.lastError && <p className="text-xs font-semibold text-red-600">{pin.lastError}</p>}
                </div>
                <ActionButton className="btn btn-primary btn-sm" run={() => publishNowAction(pin.id)}>Publish now</ActionButton>
                <ActionButton className="btn btn-ghost btn-sm" run={() => cancelScheduleAction(pin.id)}>Cancel schedule</ActionButton>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

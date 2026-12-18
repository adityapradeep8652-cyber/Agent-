"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/actions";

/** Button that runs a server action, shows its message, and refreshes the page. */
export function ActionButton({
  children,
  run,
  className = "btn btn-ghost btn-sm",
  confirmText,
  redirectTo,
}: {
  children: ReactNode;
  run: () => Promise<ActionResult>;
  className?: string;
  confirmText?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onClick() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setMsg(null);
    try {
      const result = await run();
      setMsg({ ok: result.ok, text: result.message });
      router.refresh();
      if (result.ok && redirectTo) router.push(redirectTo);
      else if (result.ok && result.id && redirectTo === undefined) {
        // Intentionally no implicit navigation; pages opt in via redirectTo.
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={className} disabled={busy} onClick={onClick}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : null}
        {children}
      </button>
      {msg && (
        <span className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} style={{ padding: ".4rem .7rem", fontSize: ".78rem" }} role="status">
          {msg.text}
        </span>
      )}
    </span>
  );
}

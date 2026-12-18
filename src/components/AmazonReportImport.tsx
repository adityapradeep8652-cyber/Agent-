"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { importAmazonReportAction } from "@/lib/actions";

/**
 * Manual Amazon Associates report import. Amazon has no public commission
 * API for most accounts (Creators API needs 10 qualifying sales/30 days),
 * so the compliant route is exporting your permitted report and importing it.
 * Figures are always labelled "report import", never a live sync.
 */
export function AmazonReportImport() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const text = await file.text();
      const result = await importAmazonReportAction(file.name, text);
      setMsg({ ok: result.ok, text: result.message });
      if (result.ok) router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Import failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <label className="btn btn-ghost btn-sm" style={{ cursor: busy ? "wait" : "pointer" }}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
        Import Amazon earnings CSV
        <input type="file" accept=".csv,text/csv" className="hidden" disabled={busy} onChange={onFile} />
      </label>
      <span className="hint ml-2">Associates Central → Reports → export Earnings CSV, then import it here.</span>
      {msg && (
        <p className={`flash mt-3 ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>
      )}
    </div>
  );
}

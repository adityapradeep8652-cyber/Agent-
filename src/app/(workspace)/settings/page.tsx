import { Settings } from "lucide-react";
import { AmazonSettingsPanel } from "@/components/AmazonSettingsPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { getAiStatus } from "@/lib/ai";
import { hasStrongEncryptionKey } from "@/lib/crypto";
import { getPinterestStatus } from "@/lib/pinterest";
import { isAuthEnabled } from "@/lib/session";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const db = getDb();
  const params = await searchParams;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Settings className="text-rose-600" /> Settings &amp; connections</h1>
        <p className="mt-1 text-sm text-stone-500">Pinterest OAuth connections, provider credentials, and security posture.</p>
      </div>
      <SettingsPanel
        connections={db.connections}
        pinterest={getPinterestStatus()}
        ai={getAiStatus()}
        strongEncryption={hasStrongEncryptionKey()}
        authEnabled={isAuthEnabled()}
        settings={db.settings}
        flash={params.error || null}
      />
      <AmazonSettingsPanel initial={db.amazon} />
    </div>
  );
}

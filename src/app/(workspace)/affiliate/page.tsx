import {
  BadgeCheck,
  DollarSign,
  ExternalLink,
  KeyRound,
  Link2,
  MousePointerClick,
  PiggyBank,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { AffiliatePanel } from "@/components/AffiliatePanel";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    icon: BadgeCheck,
    title: "1 · Join Amazon Associates (free)",
    body: (
      <>
        Apply at{" "}
        <a className="font-bold text-rose-600 hover:underline" href="https://affiliate-program.amazon.in/" target="_blank" rel="noreferrer">
          affiliate-program.amazon.in <ExternalLink size={12} className="inline" />
        </a>{" "}
        with the website/domain where your landing pages will live (this PinPilot domain) and your Pinterest profile. Complete your
        profile, payment (NEFT for India) and tax details. Amazon reviews the application — a real site with original content helps.
        Check your dashboard for current expectations (Amazon currently expects qualifying sales soon after approval; your own orders don’t count).
      </>
    ),
  },
  {
    icon: KeyRound,
    title: "2 · Get your tracking ID (tag)",
    body: (
      <>
        In Associates Central open <b>Account Settings → Manage Tracking IDs</b>. Your default tag looks like{" "}
        <span className="font-mono font-bold">yourname-21</span> on amazon.in. Paste it in{" "}
        <a className="font-bold text-rose-600 hover:underline" href="/settings">Settings → Amazon Associates</a> and turn tagging on.
        That tag is what tells Amazon “this sale came from you.”
      </>
    ),
  },
  {
    icon: Link2,
    title: "3 · Add products here",
    body: <>Paste any Amazon product URL below. PinPilot extracts the ASIN and builds your tagged <i>Special Link</i> (`tag=yourname-21`) plus a per-product `ascsubid` so each product’s earnings are separable in your reports.</>,
  },
  {
    icon: Rocket,
    title: "4 · Create the pin (landing page = recommended)",
    body: (
      <>
        Click <b>“Create pin → landing page”</b>: the pin’s destination becomes <span className="font-mono">/p/&lt;product&gt;</span> on your own domain.
        That page shows Amazon’s required disclosure — <i>“As an Amazon Associate I earn from qualifying purchases.”</i> — then sends the shopper
        through a tracked button to Amazon. Approve/schedule as usual; the worker publishes. (Direct-to-Amazon pin links exist too — use them only if your
        Associates account covers that use, or tag products natively in the Pinterest app via Amazon Storefront Linking if you’re in the Influencer Program.)
      </>
    ),
  },
  {
    icon: MousePointerClick,
    title: "5 · Earn on qualifying purchases",
    body: (
      <>
        Shoppers click your pin → landing page (PinPilot counts the click) → Amazon with your tag. If they buy within Amazon’s session rules,
        it’s a <b>qualifying purchase</b> and you earn the advertising fee for that category. Pinterest “outbound clicks” in PinPilot ≠ sales —
        orders and commission appear in <b>Associates Central reports</b>; payouts follow Amazon’s schedule/threshold (e.g. NEFT minimum ₹1,000 in India).
      </>
    ),
  },
];

export default function AffiliatePage() {
  const db = getDb();
  const configured = Boolean(db.amazon.enabled && db.amazon.trackingId);
  const pinCounts: Record<string, number> = {};
  for (const p of db.affiliateProducts) {
    pinCounts[p.id] = db.pins.filter(
      (pin) => pin.affiliateProductId === p.id || pin.linkUrl === `/p/${p.slug}` || (pin.linkUrl || "").includes(p.asin)
    ).length;
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><PiggyBank className="text-amber-600" /> Amazon Affiliate</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          Turn product pins into income: shoppers click your pin, land on your disclosure page, continue to Amazon with your tag, and you earn
          commission on qualifying purchases. Amazon pays you — Pinterest just brings the traffic.
        </p>
      </div>

      <ol className="grid gap-3 lg:grid-cols-2">
        {STEPS.map((s) => (
          <li key={s.title} className="card p-4">
            <p className="flex items-center gap-2 font-extrabold"><s.icon size={17} className="text-amber-600" /> {s.title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{s.body}</p>
          </li>
        ))}
        <li className="card border-amber-200 bg-amber-50/60 p-4">
          <p className="flex items-center gap-2 font-extrabold"><ShieldCheck size={17} className="text-amber-700" /> Disclosure is built in</p>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-700">
            Every affiliate pin’s description starts with <i>“Paid link. As an Amazon Associate I earn from qualifying purchases.”</i> and the
            landing page repeats it prominently — as Amazon’s Operating Agreement requires. Don’t remove it. Never buy through your own links
            (those orders don’t qualify), and keep prices/claims honest: price and availability change on Amazon.
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-amber-800">
            <DollarSign size={15} /> Status: {configured ? `Tagging ON — ${db.amazon.trackingId} on ${db.amazon.marketplace}` : "Not configured yet — add your tracking ID to start earning"}
          </p>
        </li>
      </ol>

      <AffiliatePanel products={db.affiliateProducts} configured={configured} trackingId={db.amazon.trackingId} pinCounts={pinCounts} />
    </div>
  );
}

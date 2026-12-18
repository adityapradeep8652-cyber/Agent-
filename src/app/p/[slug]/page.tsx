import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink, Package, ShieldCheck, TriangleAlert } from "lucide-react";
import { fmtNum } from "@/lib/format";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

async function findProduct(slug: string) {
  const db = getDb();
  return { db, product: db.affiliateProducts.find((p) => p.slug === slug) || null };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { product } = await findProduct(slug);
  return {
    title: product ? `${product.name} — product pick` : "Product pick",
    description: product?.blurb || (product ? `Details and pricing for ${product.name} on Amazon.` : undefined),
  };
}

/**
 * Public product landing page on YOUR site (this deployment's domain).
 * Pinterest Pins point here; the page carries the legally required
 * disclosure prominently and then sends the shopper to Amazon through
 * a tracked redirect (/api/affiliate/click/[id]) that carries your tag.
 * Add this domain as a Site in your Amazon Associates account.
 */
export default async function ProductLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, product } = await findProduct(slug);
  if (!product) notFound();

  const configured = Boolean(db.amazon.enabled && db.amazon.trackingId);
  const requiredStatement = "As an Amazon Associate I earn from qualifying purchases.";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-10">
      <div className="mb-6 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#e60023] to-[#ff5a3c] font-serif text-lg font-bold text-white">P</span>
        <span className="text-sm font-bold text-stone-500">Curated product pick</span>
        <span className="chip ml-auto" style={{ fontSize: ".7rem" }}>{product.marketplace.replace("www.", "")}</span>
      </div>

      {configured ? (
        <div className="flash flash-warn flex items-start gap-2" role="note">
          <ShieldCheck size={17} className="mt-0.5 shrink-0" />
          <p>
            <b>Paid link.</b> {requiredStatement} When you buy through the button below, we may earn a commission at no extra cost to you.
          </p>
        </div>
      ) : (
        <div className="flash flash-err flex items-start gap-2" role="note">
          <TriangleAlert size={17} className="mt-0.5 shrink-0" />
          <p><b>Owner preview:</b> affiliate tracking is not configured yet — add your Amazon Associates tracking ID in PinPilot → Settings → Amazon Associates before sharing this page.</p>
        </div>
      )}

      <article className="card mt-6 overflow-hidden">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt={product.name} className="max-h-[420px] w-full object-cover" />
        ) : (
          <div className="flex h-56 items-center justify-center bg-gradient-to-br from-rose-50 to-orange-50 text-rose-300">
            <Package size={72} strokeWidth={1.2} />
          </div>
        )}
        <div className="p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{product.name}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-stone-600">
            {product.blurb || "A product we picked for this pin. Full details, current price and availability are on Amazon."}
          </p>
          <a
            href={`/api/affiliate/click/${product.id}`}
            rel="sponsored nofollow noopener"
            className="btn btn-primary mt-6 w-full text-base"
            style={{ padding: "0.95rem 1.5rem" }}
          >
            View on Amazon <ExternalLink size={17} />
          </a>
          <p className="hint mt-3 text-center">
            Secure checkout happens on Amazon. Price and availability are subject to change.
            {configured ? <> Tracking: <span className="font-mono">tag={db.amazon.trackingId}</span> · </> : null}
            {fmtNum(product.clicks)} outbound click(s) via this page.
          </p>
        </div>
      </article>

      <footer className="mt-6 text-center text-xs leading-relaxed text-stone-400">
        {configured && <p>{requiredStatement}</p>}
        <p className="mt-1">Amazon and the Amazon logo are trademarks of Amazon.com, Inc. Product prices and availability are accurate as of the date/time indicated and are subject to change.</p>
      </footer>
    </main>
  );
}

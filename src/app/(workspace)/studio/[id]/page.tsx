import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ReadyToPost } from "@/components/ReadyToPost";
import { getAiStatus } from "@/lib/ai";
import { productLinkStatus, studioStatusOf } from "@/lib/studio";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ReadyToPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = getDb();
  const pin = db.pins.find((p) => p.id === id);
  if (!pin) notFound();

  const product = pin.affiliateProductId
    ? db.affiliateProducts.find((p) => p.id === pin.affiliateProductId) || null
    : null;
  const board = pin.boardId ? db.boards.find((b) => b.id === pin.boardId) || null : null;
  const trackingConfigured = Boolean(db.amazon.enabled && db.amazon.trackingId);
  const ai = getAiStatus();
  const providerLabel =
    ai.provider === "openai" && ai.hasApiKey
      ? `OpenAI (${ai.imageModel})`
      : "built-in local generator (demo rendering)";

  return (
    <div className="space-y-5">
      <div>
        <Link href="/studio" className="inline-flex items-center gap-1 text-sm font-bold text-rose-600 hover:underline">
          <ArrowLeft size={15} /> Ready to Post Studio
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">READY TO POST</h1>
        <p className="mt-1 max-w-2xl text-sm text-stone-500">
          Everything for this Pinterest post in one place. Copy the complete package, download the image, publish manually — then mark it published.
        </p>
      </div>
      <ReadyToPost
        pin={{
          id: pin.id,
          title: pin.title,
          description: pin.description,
          altText: pin.altText,
          keywords: pin.keywords,
          linkUrl: pin.linkUrl,
          boardId: pin.boardId,
          imageUrl: pin.imageUrl,
          imagePrompt: pin.ai.prompt,
          status: pin.status,
          studioStatus: studioStatusOf(pin),
          manualPinUrl: pin.manualPinUrl || null,
        }}
        product={
          product
            ? {
                id: product.id,
                name: product.name,
                asin: product.asin,
                marketplace: product.marketplace,
                affiliateUrl: product.affiliateUrl,
                productUrl: product.productUrl,
                linkStatus: productLinkStatus(product, trackingConfigured),
              }
            : null
        }
        boardName={board?.name || null}
        trackingId={db.amazon.enabled && db.amazon.trackingId ? db.amazon.trackingId : null}
        disclosureText={db.amazon.disclosureText || ""}
        providerLabel={providerLabel}
      />
    </div>
  );
}

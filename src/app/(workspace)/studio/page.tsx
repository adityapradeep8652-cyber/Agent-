import { ClipboardList } from "lucide-react";
import { AgentPanel } from "@/components/AgentPanel";
import { StudioLibrary, type StudioLibraryItem } from "@/components/StudioLibrary";
import { StudioResearch, type ResearchProductView } from "@/components/StudioResearch";
import { CATEGORIES, getCategory, getDepartment } from "@/lib/categories";
import { fmtDate } from "@/lib/format";
import { rankProductsForAgent } from "@/lib/agent";
import { buildPinPackage, isDemoProduct, productLinkStatus, studioStatusOf } from "@/lib/studio";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function StudioPage() {
  const db = getDb();
  const trackingConfigured = Boolean(db.amazon.enabled && db.amazon.trackingId);
  const trackingId = db.amazon.enabled && db.amazon.trackingId ? db.amazon.trackingId : null;

  const categories = CATEGORIES.map((c) => ({
    id: c.id,
    label: c.label,
    departmentLabel: getDepartment(c.departmentId)?.label || "",
  }));

  const products: ResearchProductView[] = db.affiliateProducts.map((p) => ({
    id: p.id,
    name: p.name,
    asin: p.asin,
    marketplace: p.marketplace,
    productUrl: p.productUrl,
    affiliateUrl: p.affiliateUrl,
    imageUrl: p.imageUrl,
    blurb: p.blurb,
    categoryId: p.categoryId || null,
    categoryLabel: getCategory(p.categoryId)?.label || "Uncategorised",
    linkStatus: productLinkStatus(p, trackingConfigured),
    clicks: p.clicks,
  }));

  const boardNameById = new Map(db.boards.map((b) => [b.id, b.name]));
  const productById = new Map(db.affiliateProducts.map((p) => [p.id, p]));

  const items: StudioLibraryItem[] = [...db.pins]
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
    .map((pin) => {
      const product = pin.affiliateProductId ? productById.get(pin.affiliateProductId) : undefined;
      const category = getCategory(pin.taxonomy?.categoryId || product?.categoryId);
      return {
        id: pin.id,
        title: pin.title,
        imageUrl: pin.imageUrl,
        studioStatus: studioStatusOf(pin),
        departmentId: pin.taxonomy?.departmentId || category?.departmentId || null,
        departmentLabel: getDepartment(pin.taxonomy?.departmentId || category?.departmentId)?.label || "",
        categoryLabel: pin.taxonomy?.label || category?.label || "",
        updatedLabel: fmtDate(pin.updatedAt || pin.createdAt),
        packageText: buildPinPackage({
          title: pin.title,
          description: pin.description,
          keywords: pin.keywords,
          productName: product?.name,
          asin: product?.asin,
          destinationUrl: pin.linkUrl || product?.affiliateUrl || null,
          boardName: pin.boardId ? boardNameById.get(pin.boardId) || null : null,
          disclosure: db.amazon.disclosureText || undefined,
        }),
      };
    });

  const pinIdByProduct = new Map<string, string>();
  for (const pin of db.pins) {
    if (pin.affiliateProductId && pin.status !== "rejected" && !pinIdByProduct.has(pin.affiliateProductId)) {
      pinIdByProduct.set(pin.affiliateProductId, pin.id);
    }
  }
  const suggestions = rankProductsForAgent(db.affiliateProducts, {})
    .slice(0, 15)
    .map((pick) => {
      const cat = getCategory(pick.product.categoryId);
      return {
        productId: pick.product.id,
        name: pick.product.name,
        asin: pick.product.asin,
        categoryLabel: cat?.label || "Uncategorised",
        boardName: cat?.suggestedBoard || "—",
        reasons: pick.reasons,
        demo: isDemoProduct(pick.product),
        pinId: pinIdByProduct.get(pick.product.id) || null,
      };
    });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><ClipboardList className="text-rose-600" /> Ready to Post Studio</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          One place for everything: find a product → generate image + copy → your tagged affiliate link attached →{" "}
          <b>COPY COMPLETE PIN PACKAGE</b> → download image → publish manually on Pinterest. Search → select → generate → copy → download → post.
        </p>
      </div>
      <AgentPanel categories={categories} suggestions={suggestions} />
      <StudioResearch products={products} categories={categories} trackingConfigured={trackingConfigured} trackingId={trackingId} />
      <StudioLibrary items={items} />
    </div>
  );
}

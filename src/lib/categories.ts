import type { PinFormatId } from "./types";

/**
 * Content taxonomy — the business departments PinPilot publishes into.
 * PRIMARY: Women's & Girls' Fashion · SECONDARY: Technology · Lifestyle.
 * Categories map to suggested Pinterest boards so departments never mix.
 * Content for younger audiences must stay age-appropriate and practical.
 */

export interface Department {
  id: string;
  label: string;
  /** AI niche key used for copy templates/keyword pools. */
  niche: string;
}

export interface PinCategory {
  id: string;
  departmentId: string;
  label: string;
  suggestedBoard: string;
  keywords: string[];
  examples: string[];
  formats: PinFormatId[];
  note?: string;
}

export const DEPARTMENTS: Department[] = [
  { id: "fashion", label: "Women's & Girls' Fashion", niche: "fashion" },
  { id: "tech", label: "Technology & Gadgets", niche: "tech" },
  { id: "lifestyle", label: "Lifestyle & Organization", niche: "lifestyle" },
];

export const PIN_FORMATS: Array<{ id: PinFormatId; label: string }> = [
  { id: "product_recommendation", label: "Product recommendation" },
  { id: "collection", label: "Product collection" },
  { id: "comparison", label: "Product comparison" },
  { id: "top5", label: "Top 5 list" },
  { id: "top10", label: "Top 10 list" },
  { id: "outfit_inspiration", label: "Outfit inspiration" },
  { id: "educational", label: "Educational / infographic" },
  { id: "tutorial", label: "Tutorial" },
];

export function formatLabel(id: PinFormatId | undefined): string {
  return PIN_FORMATS.find((f) => f.id === id)?.label || "Product recommendation";
}

const FASHION_FORMATS: PinFormatId[] = ["outfit_inspiration", "collection", "product_recommendation", "top10"];

export const CATEGORIES: PinCategory[] = [
  // ── PRIMARY: Women's & Girls' Fashion ──
  {
    id: "fashion-daily-wear", departmentId: "fashion", label: "Daily Wear", suggestedBoard: "Women's Daily Fashion",
    keywords: ["casual tops", "shirts", "jeans", "trousers", "kurtis", "everyday dresses", "comfortable clothing", "college outfits", "everyday fashion"],
    examples: ["Casual kurtis for college — 5 easy everyday looks", "Comfortable everyday dresses for Indian summers", "Jeans and top outfit ideas for daily wear"],
    formats: FASHION_FORMATS,
  },
  {
    id: "fashion-party-wear", departmentId: "fashion", label: "Party Wear", suggestedBoard: "Party & Festive Outfits",
    keywords: ["party dresses", "birthday outfits", "wedding guest outfits", "festive outfits", "occasion wear"],
    examples: ["Birthday party outfit ideas for women", "Wedding guest outfits that photograph beautifully", "Festive outfit ideas with desi and western mixes"],
    formats: ["outfit_inspiration", "collection", "top10"],
  },
  {
    id: "fashion-jewellery", departmentId: "fashion", label: "Jewellery", suggestedBoard: "Jewellery & Accessories",
    keywords: ["necklaces", "pendants", "earrings", "bracelets", "rings", "anklets", "jewellery sets", "traditional jewellery", "minimalist jewellery"],
    examples: ["Minimalist gold necklaces for daily wear", "Earrings that elevate a simple outfit", "Traditional jewellery sets for festive looks"],
    formats: ["collection", "product_recommendation", "top10", "comparison"],
  },
  {
    id: "fashion-watches", departmentId: "fashion", label: "Watches", suggestedBoard: "Fashion Watches",
    keywords: ["casual watches", "fashion watches", "minimalist watches", "occasion watches", "women's watches"],
    examples: ["Minimalist watches for everyday outfits", "Casual watches for college and office"],
    formats: ["collection", "product_recommendation", "top5"],
  },
  {
    id: "fashion-bags-accessories", departmentId: "fashion", label: "Bags & Accessories", suggestedBoard: "Bags & Accessories",
    keywords: ["handbags", "sling bags", "wallets", "backpacks", "sunglasses", "hair accessories", "belts", "scarves"],
    examples: ["Everyday handbags that match everything", "Sling bag ideas for college and outings", "Hair accessories that finish an outfit"],
    formats: ["collection", "product_recommendation", "top10"],
  },
  {
    id: "fashion-footwear", departmentId: "fashion", label: "Footwear", suggestedBoard: "Footwear Picks",
    keywords: ["sneakers", "sandals", "flats", "heels", "everyday shoes", "occasion footwear"],
    examples: ["Comfortable sandals for daily wear", "Sneakers that go with dresses and jeans"],
    formats: ["collection", "product_recommendation", "comparison"],
  },
  {
    id: "fashion-girls", departmentId: "fashion", label: "Girls' Fashion", suggestedBoard: "Girls' Fashion",
    keywords: ["girls casual dresses", "girls tops", "girls bags", "girls watches", "hair accessories", "everyday footwear"],
    examples: ["Comfortable casual dresses for school-age girls", "Everyday hair accessories girls actually use"],
    formats: ["collection", "product_recommendation", "outfit_inspiration"],
    note: "Age-appropriate, non-sexualized, practical clothing and accessories only.",
  },
  // ── SECONDARY: Technology & Gadgets ──
  {
    id: "tech-phone-accessories", departmentId: "tech", label: "Phone Accessories", suggestedBoard: "Phone Accessories",
    keywords: ["phone cases", "chargers", "phone stands", "cables", "mobile accessories"],
    examples: ["Phone accessories under budget that are actually useful", "Desk phone stand ideas for calls and reels"],
    formats: ["product_recommendation", "top10", "comparison"],
  },
  {
    id: "tech-computer-accessories", departmentId: "tech", label: "Computer Accessories", suggestedBoard: "Computer & Desk Gear",
    keywords: ["laptop accessories", "mouse", "keyboard", "hubs", "cables", "desk tech"],
    examples: ["Laptop accessories for students and WFH desks"],
    formats: ["collection", "product_recommendation", "top5"],
  },
  {
    id: "tech-gadgets", departmentId: "tech", label: "Useful Gadgets", suggestedBoard: "Useful Gadgets",
    keywords: ["useful gadgets", "home gadgets", "travel gadgets", "smart accessories"],
    examples: ["Small gadgets that genuinely save time"],
    formats: ["top10", "product_recommendation", "educational"],
  },
  {
    id: "tech-desk", departmentId: "tech", label: "Desk Accessories", suggestedBoard: "Desk Setup Ideas",
    keywords: ["desk accessories", "monitor stands", "cable management", "desk lighting"],
    examples: ["Desk accessories for a cleaner workspace"],
    formats: ["collection", "outfit_inspiration"],
  },
  {
    id: "tech-creator", departmentId: "tech", label: "Creator Equipment", suggestedBoard: "Creator Equipment",
    keywords: ["ring lights", "tripods", "microphones", "creator gear", "content creation"],
    examples: ["Beginner creator gear for reels and shorts"],
    formats: ["top5", "collection", "comparison"],
  },
  {
    id: "tech-ai-tools", departmentId: "tech", label: "AI Tools & Learning", suggestedBoard: "AI Tools & Learning",
    keywords: ["AI tools", "AI learning", "productivity AI", "study tools"],
    examples: ["AI tools students use to study faster", "Beginner AI tools for creators"],
    formats: ["educational", "tutorial", "top10"],
  },
  // ── THIRD: Lifestyle & Organization ──
  {
    id: "lifestyle-room-decoration", departmentId: "lifestyle", label: "Room Decoration", suggestedBoard: "Room Decoration",
    keywords: ["room decoration", "bedroom decoration", "wall decor", "cozy room ideas"],
    examples: ["Cozy room decoration on a budget", "Small bedroom wall decor ideas"],
    formats: ["outfit_inspiration", "collection", "tutorial"],
  },
  {
    id: "lifestyle-bedroom", departmentId: "lifestyle", label: "Bedroom Inspiration", suggestedBoard: "Bedroom Ideas",
    keywords: ["bedroom inspiration", "bedroom styling", "cozy bedroom", "small bedroom ideas"],
    examples: ["Small bedroom layouts that feel calm and cozy"],
    formats: ["outfit_inspiration", "collection"],
  },
  {
    id: "lifestyle-home-organization", departmentId: "lifestyle", label: "Home Organization", suggestedBoard: "Home Organization",
    keywords: ["home organization", "storage ideas", "decluttering", "organizers"],
    examples: ["Home organization ideas for small spaces"],
    formats: ["tutorial", "collection", "educational"],
  },
  {
    id: "lifestyle-study-setups", departmentId: "lifestyle", label: "Study Setups", suggestedBoard: "Study Setups",
    keywords: ["study setup", "study desk ideas", "student room", "focus corner"],
    examples: ["Study desk setups for students in small rooms"],
    formats: ["outfit_inspiration", "collection", "tutorial"],
  },
  {
    id: "lifestyle-stationery", departmentId: "lifestyle", label: "Stationery", suggestedBoard: "Stationery & Productivity",
    keywords: ["stationery", "notebooks", "pens", "study stationery", "planners"],
    examples: ["Stationery essentials for students"],
    formats: ["collection", "top10", "product_recommendation"],
  },
  {
    id: "lifestyle-productivity", departmentId: "lifestyle", label: "Productivity Products", suggestedBoard: "Productivity Products",
    keywords: ["productivity products", "planners", "organizers", "focus tools"],
    examples: ["Simple products that improve daily focus"],
    formats: ["educational", "top5", "product_recommendation"],
  },
];

export function getCategory(id: string | null | undefined): PinCategory | null {
  if (!id) return null;
  return CATEGORIES.find((c) => c.id === id) || null;
}

export function getDepartment(id: string | null | undefined): Department | null {
  if (!id) return null;
  return DEPARTMENTS.find((d) => d.id === id) || null;
}

export function categoriesByDepartment(departmentId: string): PinCategory[] {
  return CATEGORIES.filter((c) => c.departmentId === departmentId);
}

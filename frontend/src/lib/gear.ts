/** Equipment and supplier reviews: types, categories and what gets scored.
 *  Keep in step with backend/app/services/gear.py. */

export type GearKind = "equipment" | "supplier";

export interface GearListing {
  id: number;
  kind: GearKind;
  name: string;
  category: string;
  maker: string | null;
  website: string | null;
  approved: boolean;
  average_rating: number | null;
  rating_averages: Record<string, number>;
  review_count: number;
  created_at: string;
}

export interface GearReview {
  id: number;
  listing_id: number;
  listing_name: string;
  listing_kind: GearKind;
  listing_approved: boolean;
  username: string;
  avatar_url: string | null;
  community_status: string | null;
  overall_rating: number;
  ratings: Record<string, number>;
  written_narrative: string;
  photo_url: string | null;
  status: "pending" | "approved" | "rejected";
  is_verified: boolean;
  rejection_reason: string | null;
  created_at: string;
}

interface GearKindInfo {
  title: string;
  plural: string;
  intro: string;
  listHref: string;
  reviewHref: string;
  icon: string;
  categories: { value: string; label: string; icon: string }[];
  ratings: { key: string; label: string }[];
}

export const GEAR: Record<GearKind, GearKindInfo> = {
  equipment: {
    title: "Equipment",
    plural: "equipment",
    intro: "Vaporisers, grinders and storage, reviewed by patients who use them.",
    listHref: "/equipment",
    reviewHref: "/portal/review/equipment",
    icon: "\u{1F4A8}",
    categories: [
      { value: "dry-herb-vaporiser", label: "Dry herb vaporisers", icon: "\u{1F4A8}" },
      { value: "grinder", label: "Grinders", icon: "\u{2699}\u{FE0F}" },
      { value: "storage", label: "Storage", icon: "\u{1FAD9}" },
      { value: "cleaning", label: "Cleaning", icon: "\u{1F9FD}" },
      { value: "accessory", label: "Parts and accessories", icon: "\u{1F50C}" },
    ],
    ratings: [
      { key: "performance", label: "Performance" },
      { key: "build_quality", label: "Build quality" },
      { key: "ease_of_use", label: "Ease of use" },
      { key: "value", label: "Value for money" },
    ],
  },
  supplier: {
    title: "Suppliers",
    plural: "suppliers",
    intro:
      "Shops that sell vaporisers and other equipment, reviewed by patients who bought from them. For medicines, see Pharmacies.",
    listHref: "/suppliers",
    reviewHref: "/portal/review/supplier",
    icon: "\u{1F6D2}",
    categories: [
      { value: "online-shop", label: "Online shops", icon: "\u{1F6D2}" },
      { value: "high-street-shop", label: "High street shops", icon: "\u{1F3EA}" },
      { value: "manufacturer", label: "Direct from the maker", icon: "\u{1F3ED}" },
    ],
    ratings: [
      { key: "delivery", label: "Delivery" },
      { key: "accuracy", label: "Order as described" },
      { key: "customer_service", label: "Customer service" },
      { key: "value", label: "Value for money" },
    ],
  },
};

export function gearHref(kind: GearKind, id: number): string {
  return `/${kind}/${id}`;
}

export function gearCategory(kind: GearKind, value: string) {
  return GEAR[kind].categories.find((c) => c.value === value);
}

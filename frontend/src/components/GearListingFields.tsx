"use client";

import { brand } from "@/lib/brand";
import { GEAR, type GearKind } from "@/lib/gear";

export interface GearListingDraft {
  name: string;
  category: string;
  maker: string;
  website: string;
}

export const EMPTY_GEAR_DRAFT: GearListingDraft = { name: "", category: "", maker: "", website: "" };

const inputClass =
  "mt-1 w-full rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:ring-2";
const inputStyle = { backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` };

/** The details of a listing, shared by the review form ("it isn't listed")
 *  and the admin page. */
export default function GearListingFields({
  kind,
  value,
  onChange,
}: {
  kind: GearKind;
  value: GearListingDraft;
  onChange: (draft: GearListingDraft) => void;
}) {
  const set = (field: keyof GearListingDraft) => (e: { target: { value: string } }) =>
    onChange({ ...value, [field]: e.target.value });
  return (
    <div className="grid gap-3 text-xs sm:grid-cols-2" style={{ color: brand.textMuted }}>
      <label>
        {kind === "equipment" ? "Name and model" : "Shop name"}
        <input required minLength={2} maxLength={120} value={value.name} onChange={set("name")} className={inputClass} style={inputStyle} />
      </label>
      <label>
        Type
        <select required value={value.category} onChange={set("category")} className={inputClass} style={inputStyle}>
          <option value="">Choose one</option>
          {GEAR[kind].categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {kind === "equipment" && (
        <label>
          Maker (optional)
          <input maxLength={120} value={value.maker} onChange={set("maker")} className={inputClass} style={inputStyle} />
        </label>
      )}
      <label>
        Website (optional)
        <input maxLength={500} inputMode="url" value={value.website} onChange={set("website")} className={inputClass} style={inputStyle} />
      </label>
    </div>
  );
}

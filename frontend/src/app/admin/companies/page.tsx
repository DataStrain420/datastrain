"use client";

import { adminFetch } from "@/lib/admin-api";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";

const C = brand;

type Kind = "grower" | "pharmacy" | "clinic";

interface Company {
  kind: Kind;
  id: number;
  name: string;
  confirmed: boolean;
  details: Record<string, string | number | null>;
}

const KIND_TITLES: Record<Kind, string> = {
  grower: "Growers",
  pharmacy: "Pharmacies",
  clinic: "Clinics",
};

const FIELD_LABELS: Record<string, string> = {
  website: "Website",
  phone_number: "Phone number",
  address_street: "Street",
  address_city: "Town or city",
  address_postcode: "Postcode",
  address_country: "Country",
  location: "Location",
  consultation_style: "How appointments work",
  consultation_fee_gbp: "First appointment fee (whole pounds)",
  cqc_report_url: "CQC report link",
};

function CompanyRow({ company, onChange }: { company: Company; onChange: (c: Company) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(company.details);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `/admin/companies/${company.kind}/${company.id}/confirm`;

  async function send(options: RequestInit) {
    setBusy(true);
    setError("");
    try {
      const updated = await adminFetch<Company>(path, options);
      setForm(updated.details);
      onChange(updated);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Please try again.");
    }
    setBusy(false);
  }

  return (
    <li className="px-4 py-3" style={{ borderTop: `1px solid ${C.textMuted}15` }}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 text-sm font-semibold text-white">{company.name}</span>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
          style={{
            backgroundColor: company.confirmed ? `${C.primary}22` : `${C.textMuted}22`,
            color: company.confirmed ? C.primary : C.textMuted,
          }}
        >
          {company.confirmed ? "Confirmed" : "Details hidden"}
        </span>
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`Review ${company.name}`}
          className="rounded-lg px-3 py-1.5 text-xs font-bold transition hover:opacity-80"
          style={{ border: `1px solid ${C.secondary}66`, color: C.secondary }}
        >
          {open ? "Close" : "Review"}
        </button>
      </div>
      {open && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ method: "POST", body: JSON.stringify(form) });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.keys(company.details).map((field) => (
              <label key={field} className="text-xs" style={{ color: C.textMuted }}>
                {FIELD_LABELS[field] ?? field}
                <input
                  value={form[field] ?? ""}
                  required={field === "location"}
                  type={field === "consultation_fee_gbp" ? "number" : "text"}
                  min={0}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2"
                  style={{ backgroundColor: C.bgDeep, border: `1px solid ${C.textMuted}33` }}
                />
              </label>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg px-4 py-2 text-sm font-bold transition hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: C.primary, color: C.bgDeep }}
            >
              {company.confirmed ? "Save changes" : "Company confirmed these, show them"}
            </button>
            {company.confirmed && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void send({ method: "DELETE" })}
                className="rounded-lg px-4 py-2 text-sm font-bold transition hover:opacity-80 disabled:opacity-50"
                style={{ border: `1px solid ${C.textMuted}55`, color: C.textMuted }}
              >
                Hide details again
              </button>
            )}
          </div>
        </form>
      )}
    </li>
  );
}

export default function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminFetch<Company[]>("/admin/companies")
      .then(setCompanies)
      .catch((err) => setError(err instanceof Error ? err.message : "Couldn't load companies."));
  }, []);

  function replace(updated: Company) {
    setCompanies((list) =>
      list?.map((c) => (c.kind === updated.kind && c.id === updated.id ? updated : c)) ?? null
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Companies</h2>
        <p className="mt-1 text-sm" style={{ color: C.textMuted }}>
          Patients see a company&apos;s phone number, address, clinic fee, CQC link and Verified badge
          only after you mark its details as confirmed. Check them with the company first.
        </p>
      </header>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {!companies && !error && <p style={{ color: C.textMuted }}>Loading...</p>}
      {companies &&
        (Object.keys(KIND_TITLES) as Kind[]).map((kind) => (
          <section
            key={kind}
            className="overflow-hidden rounded-2xl"
            style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
          >
            <h3 className="px-4 py-3 text-xs font-bold uppercase tracking-wider" style={{ color: C.textMuted }}>
              {KIND_TITLES[kind]}
            </h3>
            <ul>
              {companies.filter((c) => c.kind === kind).map((c) => (
                <CompanyRow key={c.id} company={c} onChange={replace} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

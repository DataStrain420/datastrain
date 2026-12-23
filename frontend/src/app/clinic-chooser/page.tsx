"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar, { PublicNavActions } from "@/components/Navbar";
import Footer from "@/components/Footer";
import { brand } from "@/lib/brand";
import { useIsDemo } from "@/lib/demo";
import {
  type Answers,
  type Group,
  type Match,
  CHOOSER_CLINICS,
  DEMO_CLINICS,
  FEES_CHECKED,
  FEES_STALE_AFTER_DAYS,
  chooseClinics,
  formatPence,
} from "@/lib/clinic-fees";

const C = brand;

const GROUPS: { value: Group; label: string }[] = [
  { value: "veteran", label: "Armed forces veteran" },
  { value: "nhs-blue-light", label: "NHS worker or Blue Light Card holder" },
  { value: "benefits", label: "Receiving benefits" },
  { value: "student", label: "Student over 18" },
];

const START: Answers = {
  patient: "new",
  groups: [],
  payment: "any",
  inPerson: false,
  sort: "year",
};

const checkedOn = new Date(FEES_CHECKED).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function Choice({
  type,
  name,
  label,
  checked,
  onChange,
}: {
  type: "radio" | "checkbox";
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white transition hover:brightness-125 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white"
      style={{
        backgroundColor: checked ? `${C.primary}18` : C.bgDeep,
        border: `1px solid ${checked ? C.primary : `${C.textMuted}33`}`,
      }}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 shrink-0 focus:outline-none"
        style={{ accentColor: C.primary }}
      />
      {label}
    </label>
  );
}

function RadioQuestion<T extends string>({
  title,
  name,
  value,
  options,
  onChange,
}: {
  title: string;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold text-white">{title}</legend>
      <div className="space-y-2">
        {options.map((o) => (
          <Choice
            key={o.value}
            type="radio"
            name={name}
            label={o.label}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function ResultCard({ match }: { match: Match }) {
  const { clinic, option, year, start } = match;
  return (
    <li className="rounded-2xl p-5" style={{ backgroundColor: C.bgCard }}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h3 className="text-lg font-bold text-white">{clinic.name}</h3>
          <p className="text-sm" style={{ color: C.textMuted }}>
            {option.name}
          </p>
        </div>
        <dl className="flex gap-6">
          <div>
            <dt className="text-xs" style={{ color: C.textMuted }}>
              To start
            </dt>
            <dd className="text-lg font-bold text-white">{formatPence(start)}</dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: C.textMuted }}>
              First year, estimated
            </dt>
            <dd className="text-lg font-bold" style={{ color: C.primary }}>
              {formatPence(year)}
            </dd>
          </div>
        </dl>
      </div>

      <table className="mt-4 w-full text-sm" style={{ color: C.textMuted }}>
        <caption className="sr-only">What {clinic.name} charges in the first year</caption>
        <tbody>
          {option.lines.map((l) => (
            <tr key={l.label} style={{ borderTop: `1px solid ${C.textMuted}20` }}>
              <th scope="row" className="py-2 pr-3 text-left font-normal">
                {l.label}
              </th>
              <td className="whitespace-nowrap py-2 text-right text-white">
                {l.pence === 0 ? "Free" : `${l.times > 1 ? `${l.times} × ` : ""}${formatPence(l.pence)}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {option.note && (
        <p className="mt-2 text-sm" style={{ color: C.textMuted }}>
          {option.note}
        </p>
      )}
      {clinic.feesUrl && <a
        href={clinic.feesUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-block text-sm font-semibold hover:underline"
        style={{ color: C.secondary }}
      >
        See {clinic.name} fees on its own site
      </a>}
    </li>
  );
}

export default function ClinicChooserPage() {
  // Kept in memory only: the answers can be sensitive, so they stay out of
  // the URL, browser storage and the API.
  const [answers, setAnswers] = useState<Answers>(START);
  const [stale, setStale] = useState(false);
  const isDemo = useIsDemo();
  const matches = chooseClinics(answers, isDemo ? DEMO_CLINICS : CHOOSER_CLINICS);

  useEffect(() => {
    const days = (Date.now() - new Date(FEES_CHECKED).getTime()) / 86_400_000;
    setStale(days > FEES_STALE_AFTER_DAYS);
  }, []);

  function set<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((a) => ({ ...a, [key]: value }));
  }

  function toggleGroup(group: Group) {
    setAnswers((a) => ({
      ...a,
      groups: a.groups.includes(group) ? a.groups.filter((g) => g !== group) : [...a.groups, group],
    }));
  }

  return (
    <div className="min-h-screen">
      <Navbar rightSlot={<PublicNavActions />} showSearch />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-extrabold text-white">Clinic chooser</h1>
        <p className="max-w-2xl text-sm leading-relaxed" style={{ color: C.textMuted }}>
          Answer four questions to compare what UK medical cannabis clinics charge. Your answers stay on
          this page and aren&rsquo;t saved.
        </p>

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[20rem_1fr]">
          <form
            aria-label="Your answers"
            className="space-y-6 rounded-2xl p-5"
            style={{ backgroundColor: C.bgCard }}
            onSubmit={(e) => e.preventDefault()}
          >
            <RadioQuestion
              title="Are you already with a clinic?"
              name="patient"
              value={answers.patient}
              onChange={(v) => set("patient", v)}
              options={[
                { value: "new", label: "No, this is my first" },
                { value: "moving", label: "Yes, I want to change" },
              ]}
            />
            <RadioQuestion
              title="How would you like to pay?"
              name="payment"
              value={answers.payment}
              onChange={(v) => set("payment", v)}
              options={[
                { value: "any", label: "Either way" },
                { value: "no-subscription", label: "Without a subscription" },
                { value: "subscription", label: "Monthly or yearly plan" },
              ]}
            />
            <RadioQuestion
              title="What kind of appointment?"
              name="appointment"
              value={answers.inPerson ? "in-person" : "any"}
              onChange={(v) => set("inPerson", v === "in-person")}
              options={[
                { value: "any", label: "Online is fine" },
                { value: "in-person", label: "I want an in-person option" },
              ]}
            />
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-white">
                Do any of these apply? Some clinics charge less.
              </legend>
              <div className="space-y-2">
                {GROUPS.map((g) => (
                  <Choice
                    key={g.value}
                    type="checkbox"
                    name="groups"
                    label={g.label}
                    checked={answers.groups.includes(g.value)}
                    onChange={() => toggleGroup(g.value)}
                  />
                ))}
              </div>
            </fieldset>
          </form>

          <section aria-labelledby="results-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="results-heading" aria-live="polite" className="text-xl font-bold text-white">
                {matches.length === 1 ? "1 clinic fits" : `${matches.length} clinics fit`}
              </h2>
              <label className="flex items-center gap-2 text-sm" style={{ color: C.textMuted }}>
                Sort by
                <select
                  value={answers.sort}
                  onChange={(e) => set("sort", e.target.value as Answers["sort"])}
                  className="rounded-lg px-3 py-2 text-sm text-white"
                  style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}55` }}
                >
                  <option value="year">Lowest first-year cost</option>
                  <option value="start">Lowest cost to start</option>
                </select>
              </label>
            </div>

            <p className="mb-4 text-sm leading-relaxed" style={{ color: C.textMuted }}>
              Medicine is not included and usually costs more than the clinic, so ask about prices before
              you join. Each estimate covers a first appointment, three follow-ups and a prescription sent
              out every month.
            </p>

            {stale && !isDemo && (
              <p
                role="status"
                className="mb-4 rounded-lg px-4 py-3 text-sm text-white"
                style={{ backgroundColor: `${C.tertiary}22`, border: `1px solid ${C.tertiary}` }}
              >
                We last checked these fees on {checkedOn}, so some may have changed.
              </p>
            )}

            {matches.length > 0 ? (
              <ol className="space-y-4">
                {matches.map((m) => (
                  <ResultCard key={m.clinic.name} match={m} />
                ))}
              </ol>
            ) : (
              <div className="rounded-2xl p-6 text-sm" style={{ backgroundColor: C.bgCard }}>
                <p className="text-white">None of the clinics we checked fit all of those answers.</p>
                <p className="mt-1" style={{ color: C.textMuted }}>
                  Try choosing &ldquo;Either way&rdquo; for payment or &ldquo;Online is fine&rdquo; for
                  appointments.
                </p>
              </div>
            )}

            {answers.inPerson && matches.length > 0 && (
              <p className="mt-4 text-sm" style={{ color: C.textMuted }}>
                Other clinics may see patients in person too. We only list the ones that say so on the
                pages we checked.
              </p>
            )}

            <div className="mt-6 space-y-2 text-sm leading-relaxed" style={{ color: C.textMuted }}>
              {isDemo ? <p>These clinics and fees are made up for the demo.</p> : <p>
                We took these fees from each clinic&rsquo;s own website on {checkedOn}. The clinics
                haven&rsquo;t confirmed them to us. We compare the {CHOOSER_CLINICS.length} clinics whose
                fees we could find there, and the order depends only on cost and your answers.
              </p>}
              <p>
                This compares cost, not quality of care, and it isn&rsquo;t medical advice. A specialist
                doctor decides whether treatment is right for you. Read{" "}
                <Link href="/prescription-guide" className="hover:underline" style={{ color: C.secondary }}>
                  how getting a prescription works
                </Link>
                .
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}

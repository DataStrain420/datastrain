/**
 * Fees for the clinic chooser, copied from each clinic's own website.
 *
 * These are not the fees in the clinics table: those came from seed.py and
 * nobody has confirmed them. When you re-check a clinic, update its options and
 * FEES_CHECKED. Only add a clinic whose own site states its fees.
 */

export const FEES_CHECKED = "2026-12-22";

/** After this many days the page warns that the fees may be out of date. */
export const FEES_STALE_AFTER_DAYS = 90;

/**
 * Every clinic is priced on the same first year, so totals can be compared:
 * a first appointment, three follow-ups, and a prescription sent out every
 * month. Four prescriptions come from the appointments; the rest are repeats.
 */
const FOLLOW_UPS = 3;
const MONTHS = 12;
const REPEATS = MONTHS - 1 - FOLLOW_UPS;

export type Group = "veteran" | "nhs-blue-light" | "benefits" | "student";

export interface FeeLine {
  label: string;
  /** Price of one, in pence. */
  pence: number;
  times: number;
}

export interface FeeOption {
  name: string;
  payment: "no-subscription" | "subscription";
  /** Leave out when open to both new patients and people changing clinic. */
  only?: "new" | "moving";
  /** Needs proof that the patient is in one of these groups. */
  groups?: Group[];
  /** The first line is what the patient pays to start. */
  lines: [FeeLine, ...FeeLine[]];
  note?: string;
}

export interface ChooserClinic {
  name: string;
  /** Left out only for the demo's invented clinics. */
  feesUrl?: string;
  /** Its site offers in-person appointments. */
  inPerson?: boolean;
  options: FeeOption[];
}

const line = (label: string, pence: number, times = 1): FeeLine => ({ label, pence, times });
const VETERAN: Group[] = ["veteran"];

export const CHOOSER_CLINICS: ChooserClinic[] = [
  {
    name: "Alternaleaf",
    feesUrl: "https://www.alternaleaf.co.uk/pricing",
    options: [
      {
        name: "Pay as you go",
        payment: "no-subscription",
        lines: [line("First appointment", 2900), line("Follow-ups", 2900, FOLLOW_UPS)],
      },
      {
        name: "Membership",
        payment: "subscription",
        lines: [line("Monthly membership", 500, MONTHS)],
      },
    ],
  },
  {
    name: "Can Clinic (Cantourage)",
    feesUrl: "https://www.canclinic.com/",
    inPerson: true,
    options: [
      {
        name: "Standard",
        payment: "no-subscription",
        only: "new",
        lines: [line("Joining fee, including first appointment", 9900), line("Follow-ups", 2900, FOLLOW_UPS)],
        note: "Another part of its site says £150 to start, so check before you book. It doesn't give a delivery price.",
      },
      {
        name: "Transferring",
        payment: "no-subscription",
        only: "moving",
        lines: [line("Joining fee", 5000), line("Appointments", 2900, FOLLOW_UPS + 1)],
        note: "Its site doesn't give a delivery price.",
      },
    ],
  },
  {
    name: "Curaleaf Clinic",
    feesUrl: "https://curaleafclinic.com/pricing/",
    options: [
      {
        name: "Pay per appointment",
        payment: "no-subscription",
        only: "new",
        lines: [line("First appointment", 3000), line("Follow-ups", 3000, FOLLOW_UPS)],
        note: "The first follow-up is free if you join its patient registry.",
      },
      {
        name: "Pay per appointment, changing clinic",
        payment: "no-subscription",
        only: "moving",
        lines: [line("First two appointments", 0), line("Later follow-ups", 3000, FOLLOW_UPS - 1)],
        note: "Needs a discharge letter from your current clinic, and you have to join its patient registry.",
      },
      {
        name: "Annual plan",
        payment: "subscription",
        lines: [line("Yearly plan, including first appointment", 5000)],
      },
      {
        name: "Monthly plan",
        payment: "subscription",
        lines: [line("Monthly plan, including first appointment", 500, MONTHS)],
      },
      {
        name: "Veterans",
        payment: "no-subscription",
        groups: VETERAN,
        lines: [line("Four appointments a year", 0)],
        note: "Needs proof of service.",
      },
    ],
  },
  {
    name: "Integro Clinics",
    feesUrl: "https://consult.integroclinics.com/",
    options: [
      {
        name: "No appointment fees",
        payment: "no-subscription",
        lines: [line("All appointments", 0), line("Admin fee on each prescription", 499, MONTHS)],
      },
    ],
  },
  {
    name: "Lyphe Clinic",
    feesUrl: "https://lyphe.com/pricing",
    options: [
      {
        name: "Pay as you go",
        payment: "no-subscription",
        lines: [
          line("First appointment", 4900),
          line("Follow-ups", 4900, FOLLOW_UPS),
          line("Repeat prescriptions", 2500, REPEATS),
        ],
      },
      {
        name: "Lyphe Saver, yearly",
        payment: "subscription",
        lines: [line("First appointment", 4900), line("Yearly plan", 9999)],
        note: "Its site isn't clear on whether the plan covers the first appointment. We've counted it as extra.",
      },
      {
        name: "Lyphe Saver, monthly",
        payment: "subscription",
        lines: [line("First appointment", 4900), line("Monthly plan", 999, MONTHS)],
        note: "Its site isn't clear on whether the plan covers the first appointment. We've counted it as extra.",
      },
      {
        name: "Veterans",
        payment: "no-subscription",
        groups: VETERAN,
        lines: [line("Appointments and repeat prescriptions", 0)],
        note: "Needs proof of service.",
      },
    ],
  },
  {
    name: "Mamedica",
    feesUrl: "https://mamedica.co.uk/pricing",
    options: [
      {
        name: "Flex",
        payment: "no-subscription",
        only: "new",
        lines: [
          line("Joining fee", 4900),
          line("Clinic fees in months 1 and 9", 4900, 2),
          line("Delivery", 999, MONTHS),
        ],
      },
      {
        name: "Standard",
        payment: "no-subscription",
        only: "new",
        lines: [line("Joining fee", 15000), line("Clinic fees in months 1, 3, 6 and 9", 7500, 4)],
      },
      {
        name: "Access Scheme",
        payment: "no-subscription",
        only: "new",
        groups: ["veteran", "nhs-blue-light", "benefits", "student"],
        lines: [line("One-off joining fee, with no clinic fees after it", 20000)],
        note: "Needs proof that you qualify.",
      },
      {
        name: "Transfer",
        payment: "no-subscription",
        only: "moving",
        lines: [line("Joining fee", 7500), line("Clinic fees in months 3 and 6", 7500, 2)],
        note: "£75 less if you were with your last clinic for six months or more.",
      },
    ],
  },
  {
    name: "Releaf",
    feesUrl: "https://releaf.co.uk/blog/the-price-of-medical-cannabis-in-the-uk",
    options: [
      {
        name: "Pay as you go",
        payment: "no-subscription",
        lines: [
          line("First appointment", 2999),
          line("Follow-ups", 6999, FOLLOW_UPS),
          line("Repeat prescriptions", 1999, REPEATS),
          line("Delivery", 499, MONTHS),
        ],
        note: "From an article Releaf last updated in May 2026. Its main pricing page doesn't show these fees.",
      },
      {
        name: "Releaf+",
        payment: "subscription",
        lines: [line("First appointment", 2999), line("Monthly membership", 3999, MONTHS)],
        note: "Also gives money off medicine, which isn't counted here.",
      },
    ],
  },
  {
    name: "Wellford Clinics",
    feesUrl: "https://wellfordclinics.com/",
    options: [
      {
        name: "Essential",
        payment: "subscription",
        lines: [line("First appointment and one follow-up", 2000), line("Monthly membership", 500, MONTHS)],
        note: "Covers two more appointments a year.",
      },
      {
        name: "Veterans",
        payment: "no-subscription",
        groups: VETERAN,
        lines: [line("Membership, with two to four appointments a year", 0)],
        note: "Needs proof of service before your first appointment.",
      },
    ],
  },
];

/** Invented clinics for the business demo, matching backend/app/services/demo_seed.py. */
export const DEMO_CLINICS: ChooserClinic[] = [
  {
    name: "Larkhollow Clinic",
    inPerson: true,
    options: [
      {
        name: "Pay as you go",
        payment: "no-subscription",
        lines: [line("First appointment", 6000), line("Follow-ups", 3500, FOLLOW_UPS), line("Repeat prescriptions", 1000, REPEATS)],
      },
      {
        name: "Veterans",
        payment: "no-subscription",
        groups: VETERAN,
        lines: [line("First appointment", 0), line("Follow-ups", 2000, FOLLOW_UPS)],
      },
    ],
  },
  {
    name: "Wrenfield Clinic",
    options: [
      {
        name: "Monthly plan",
        payment: "subscription",
        lines: [line("Monthly plan, with appointments and repeats", 2000, MONTHS)],
      },
    ],
  },
  {
    name: "Fernmoor Clinic",
    inPerson: true,
    options: [
      {
        name: "Standard",
        payment: "no-subscription",
        only: "new",
        lines: [line("First appointment", 9500), line("Follow-ups", 4500, FOLLOW_UPS)],
      },
      {
        name: "Changing clinic",
        payment: "no-subscription",
        only: "moving",
        lines: [line("Transfer appointment", 0), line("Follow-ups", 4500, FOLLOW_UPS)],
      },
    ],
  },
];

export interface Answers {
  patient: "new" | "moving";
  groups: Group[];
  payment: "any" | FeeOption["payment"];
  inPerson: boolean;
  sort: "year" | "start";
}

export interface Match {
  clinic: ChooserClinic;
  option: FeeOption;
  year: number;
  start: number;
}

const yearCost = (o: FeeOption) => o.lines.reduce((sum, l) => sum + l.pence * l.times, 0);

/** Each clinic that fits, with its cheapest option for these answers, cheapest clinic first. */
export function chooseClinics(answers: Answers, clinics = CHOOSER_CLINICS): Match[] {
  const compare =
    answers.sort === "year"
      ? (a: Match, b: Match) => a.year - b.year || a.start - b.start
      : (a: Match, b: Match) => a.start - b.start || a.year - b.year;

  return clinics.filter((clinic) => !answers.inPerson || clinic.inPerson)
    .flatMap((clinic) => {
      const matches = clinic.options
        .filter(
          (o) =>
            (!o.only || o.only === answers.patient) &&
            (!o.groups || o.groups.some((g) => answers.groups.includes(g))) &&
            (answers.payment === "any" || o.payment === answers.payment),
        )
        .map((option) => ({ clinic, option, year: yearCost(option), start: option.lines[0].pence }))
        .sort(compare);
      return matches.slice(0, 1);
    })
    .sort((a, b) => compare(a, b) || a.clinic.name.localeCompare(b.clinic.name));
}

export function formatPence(pence: number): string {
  return pence % 100 === 0 ? `£${pence / 100}` : `£${(pence / 100).toFixed(2)}`;
}

// Family privacy per person (LG_03, 29 Nov 2026). Pure helpers, no supabaseClient, so tests (Node 20) can import this file.
// The DATABASE decides (trigger members_sharing_guard); these helpers only give the screens the same words and the same early check.
import { ageOf } from "./dob";

export type SharingMode = "per_person" | "per_flat";
/** society_profile.sharing_mode -> a valid mode, or null when the column does not exist yet (LG_03 not run: the screens behave as before). */
export const safeSharingMode = (v: unknown): SharingMode | null => (v === "per_person" || v === "per_flat" ? v : null);

export type Basis = "self" | "adult_agreed" | "adult_paper" | "guardian";
export type SwitchKey = "share_name" | "share_mobile" | "share_birthday" | "share_business";
export type Switches = Record<SwitchKey, boolean>;

export type SharingMember = {
  is_head?: boolean | null; dob?: string | null; age?: number | null; mobile?: string | null;
  share_name?: boolean | null; share_mobile?: boolean | null; share_birthday?: boolean | null; share_business?: boolean | null;
  sharing_basis?: string | null; sharing_set_by?: string | null; sharing_set_at?: string | null;
  occupation?: string | null; business_name?: string | null; office_address?: string | null; office_phone?: string | null;
};

export const SWITCHES: { key: SwitchKey; label: string; shows: string; needsName?: boolean }[] = [
  { key: "share_name", label: "Name and relation", shows: "Other logged-in members see this person's name and relation in the DIRECTORY." },
  { key: "share_mobile", label: "Mobile number", shows: "The mobile number is shown next to the name in the DIRECTORY.", needsName: true },
  { key: "share_birthday", label: "Birthday (day and month, never the year)", shows: "The birthday is shown in the DIRECTORY and on the birthday banner.", needsName: true },
  { key: "share_business", label: "Profession and business details", shows: "Profession, business, office address and phone are listed in the BUSINESS tab, with this person's name." },
];

export const BASIS_LABEL: Record<Basis, string> = {
  self: "The person themselves (head of family)",
  adult_agreed: "An adult who agreed through a link",
  adult_paper: "An adult who signed a paper form",
  guardian: "Parent / legal guardian decides",
};

/** Does this row come from a database that has LG_03 (the switches exist)? */
export const hasSharingColumns = (m: object | null | undefined) => !!m && "share_name" in m;

export const switchesOf = (m: SharingMember): Switches => ({
  share_name: !!m.share_name, share_mobile: !!m.share_name && !!m.share_mobile, share_birthday: !!m.share_name && !!m.share_birthday, share_business: !!m.share_business,
});
export const anyShared = (s: Switches) => s.share_name || s.share_mobile || s.share_birthday || s.share_business;

/** Mobile and birthday follow the name: with the name off they are off (the database does the same). */
export function withCascade(s: Switches): Switches {
  return s.share_name ? { ...s } : { ...s, share_mobile: false, share_birthday: false };
}

/** Under 18 from the date of birth or, without one, the typed age. null = not known. */
export function isMinor(m: SharingMember, on = new Date()): boolean | null {
  const a = ageOf({ dob: m.dob, age: m.age }, on);
  return a == null ? null : a < 18;
}

/** What a flat login may choose directly (LG_06): the head for their own details (self), a parent / guardian for a person KNOWN to be under 18.
 *  Any other adult (or a person whose age is unknown) is switched on only by that adult: link or paper form, never by a tick. */
export function basisChoices(m: SharingMember, on = new Date()): Basis[] {
  if (isMinor(m, on) === true) return ["guardian"];
  return m.is_head ? ["self"] : [];
}
/** True when the flat login can tick this person directly (head, or a known minor). */
export const canTickDirectly = (m: SharingMember, on = new Date()) => basisChoices(m, on).length > 0;
export function defaultBasis(m: SharingMember, on = new Date()): Basis {
  const cur = m.sharing_basis as Basis | null | undefined;
  const choices = basisChoices(m, on);
  return cur && choices.includes(cur) ? cur : choices[0];
}

/** The same rules as the database, for a friendly message before saving. null = fine. */
export function sharingError(m: SharingMember, next: Switches, basis: Basis | null, on = new Date()): string | null {
  const s = withCascade(next);
  if (!anyShared(s)) return null;
  if (!basis) return "Say who agreed before switching sharing on.";
  if (basis === "self" && !m.is_head) return "\"The person themselves\" can be used only for the head of family.";
  if ((basis === "adult_agreed" || basis === "adult_paper")) return "Another adult's details are switched on only by that adult: send a link or record a signed paper form.";
  if (basis === "guardian" && isMinor(m, on) !== true) return "A parent or guardian can decide only for a person known to be under 18.";
  if (isMinor(m, on) === true && (s.share_mobile || s.share_birthday || s.share_business)) return "For a person under 18 only the name can be shown.";
  if (!m.is_head && isMinor(m, on) == null) return "Add this person's date of birth or age first.";
  if (s.share_birthday && !m.dob) return "Add a date of birth first to share the birthday.";
  return null;
}

/** "Private" or "Shared: name, mobile". */
export function describeSharing(m: SharingMember): string {
  const s = switchesOf(m);
  if (!anyShared(s)) return "Private";
  const parts = [s.share_name && "name", s.share_mobile && "mobile", s.share_birthday && "birthday", s.share_business && "business details"].filter(Boolean);
  return `Shared: ${parts.join(", ")}`;
}

export type SharingLogRow = {
  id: string; member_id: string | null; flat_id: string; member_name: string | null; changed_by_label: string | null; changed_by_role: string | null;
  action: "switched_on" | "switched_off" | "basis_changed" | "flat_tick_on" | "flat_tick_off"; basis: string | null;
  before_state: Record<string, boolean> | null; after_state: Record<string, boolean> | null; at: string;
  via?: string | null; request_id?: string | null; device?: string | null; note?: string | null;
};
const VIA: Record<string, string> = { consent_link: "by the person's own link", consent_withdraw: "withdrawn by the person's link", paper: "signed paper form recorded by the committee", migration: "carried over from the earlier version" };

const KEY_WORD: Record<string, string> = { name: "name", mobile: "mobile", birthday: "birthday", business: "business details" };
/** One line for the records screen, e.g. "Switched on: name, mobile • an adult who has agreed". */
export function logText(r: SharingLogRow): string {
  const via = r.via && VIA[r.via] ? ` • ${VIA[r.via]}` : "";
  const dev = r.device ? ` • ${r.device}` : "";
  const note = r.note ? ` • ${r.note}` : "";
  const extra = `${via}${dev}${note}`;
  const basis = r.basis === "committee_on_behalf" ? "committee, on behalf of the flat" : r.basis === "flat_head_declared" ? "head of family declared that every adult agreed"
    : r.basis ? BASIS_LABEL[r.basis as Basis]?.toLowerCase() || r.basis : "";
  if (r.action === "flat_tick_on") return `Flat tick ON${basis ? ` • ${basis}` : ""}${extra}`;
  if (r.action === "flat_tick_off") return "Flat tick OFF";
  if (r.action === "basis_changed") return `Who agreed changed${basis ? `: ${basis}` : ""}`;
  const b = r.before_state || {}, a = r.after_state || {};
  const keys = Object.keys(KEY_WORD).filter((k) => (r.action === "switched_on" ? a[k] && !b[k] : b[k] && !a[k])).map((k) => KEY_WORD[k]);
  return `${r.action === "switched_on" ? "Switched ON" : "Switched OFF"}${keys.length ? `: ${keys.join(", ")}` : ""}${r.action === "switched_on" && basis ? ` • ${basis}` : ""}${extra}`;
}

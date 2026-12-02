// Adult consent by the adult (LG_06, PR 2). Pure helpers, no supabaseClient: tests (Node 20) can import this file.
// The DATABASE decides (members_sharing_guard and the consent_* functions); these helpers give the screens the same words and the same early check.
import { ageOf } from "./dob";

export type ConsentItem = "name" | "mobile" | "birthday" | "business";
export const CONSENT_ITEMS: { key: ConsentItem; label: string; hint: string }[] = [
  { key: "name", label: "Name", hint: "" },
  { key: "mobile", label: "Mobile", hint: "needs the name" },
  { key: "birthday", label: "Birthday", hint: "day and month only, needs the name" },
  { key: "business", label: "Business details", hint: "needs the name" },
];
const ORDER: ConsentItem[] = ["name", "mobile", "birthday", "business"];
export const isConsentItem = (v: unknown): v is ConsentItem => ORDER.includes(v as ConsentItem);

export type AskMember = {
  id?: string; name?: string | null; is_head?: boolean | null; dob?: string | null; age?: number | null; mobile?: string | null;
  occupation?: string | null; business_name?: string | null; office_address?: string | null; office_phone?: string | null;
};

/** 'head' = the member marked head of family; 'minor' = known under 18; 'adult' = known 18 or over; 'unknown' = no date of birth and no age. */
export type MemberKind = "head" | "minor" | "adult" | "unknown";
export function memberKind(m: AskMember, on = new Date()): MemberKind {
  if (m.is_head) return "head";
  const a = ageOf({ dob: m.dob, age: m.age }, on);
  if (a == null) return "unknown";
  return a < 18 ? "minor" : "adult";
}

const has = (v: unknown) => typeof v === "string" && v.trim().length > 0;
/** Items that exist for this person (nothing to agree to if the detail is not on file). Same tests as the database. */
export function itemsOnFile(m: AskMember): ConsentItem[] {
  const out: ConsentItem[] = ["name"];
  if (has(m.mobile)) out.push("mobile");
  if (m.dob) out.push("birthday");
  if (has(m.occupation) || has(m.business_name) || has(m.office_address) || has(m.office_phone)) out.push("business");
  return out;
}

/** Mobile, birthday and business need the name; the list comes back in the fixed order, without repeats. */
export function normaliseItems(items: Iterable<string>): ConsentItem[] {
  const set = new Set(Array.from(items).filter(isConsentItem));
  if (set.size > 0 && !set.has("name")) set.add("name");
  return ORDER.filter((k) => set.has(k));
}

/** The database's check for "ask this person to agree" (create_consent_request / record_paper_consent), for a friendly message early. null = fine. */
export function askError(m: AskMember, items: string[], on = new Date()): string | null {
  const list = normaliseItems(items);
  if (list.length === 0) return "Choose what to ask: the name, and optionally mobile, birthday and business details.";
  const kind = memberKind(m, on);
  if (kind === "head") return "The head of family switches their own details on directly; no link is needed.";
  if (kind === "minor") return "This person is under 18: a parent or guardian decides (name only), so no link can be made.";
  if (kind === "unknown") return "Add this person's date of birth or age first, so the society knows they are an adult.";
  const onFile = itemsOnFile(m);
  if (list.includes("mobile") && !onFile.includes("mobile")) return "There is no mobile number on file for this person.";
  if (list.includes("birthday") && !onFile.includes("birthday")) return "There is no date of birth on file for this person.";
  if (list.includes("business") && !onFile.includes("business")) return "There are no business details on file for this person.";
  return null;
}

// ---- links -------------------------------------------------------------------------------------------------------------------------------
/** The secret is 64 hex characters (consent_new_secret). Anything else is not a link: show the general "used or expired" page without asking the database. */
export const SECRET_PATTERN = /^[0-9a-f]{64}$/;
export const secretFromParam = (p: unknown): string | null => (typeof p === "string" && SECRET_PATTERN.test(p) ? p : null);
export const consentPath = (secret: string) => `/consent/${secret}`;
export const withdrawPath = (secret: string) => `/consent/withdraw/${secret}`;
export const consentUrl = (origin: string, secret: string) => `${origin.replace(/\/+$/, "")}${consentPath(secret)}`;
export const withdrawUrl = (origin: string, secret: string) => `${origin.replace(/\/+$/, "")}${withdrawPath(secret)}`;

/** A WhatsApp "send this text" address. The text only holds the first name, the society's short name and the link: nothing about what is asked. */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
export function askMessage(person: string | null | undefined, society: string, link: string): string {
  const first = (person || "").trim().split(/\s+/)[0] || "there";
  return `Hello ${first}, ${society} asks if you agree to show your details to other members in the society's app. The choice is yours. Please open this link, it works once and for 7 days: ${link}`;
}

// ---- short device description (never an internet address) ---------------------------------------------------------------------------------
export function describeDevice(ua: string | null | undefined): string {
  const s = String(ua || "");
  if (!s) return "Unknown device";
  const os = /iPhone|iPad|iPod/i.test(s) ? (/iPad/i.test(s) ? "iPad" : "iPhone")
    : /Android/i.test(s) ? (/Mobile/i.test(s) ? "Android phone" : "Android tablet")
    : /Windows/i.test(s) ? "Windows computer" : /Macintosh|Mac OS X/i.test(s) ? "Mac" : /Linux|X11/i.test(s) ? "Linux computer" : "Device";
  const browser = /EdgA?\/|Edg\//i.test(s) ? "Edge" : /OPR\/|Opera/i.test(s) ? "Opera" : /SamsungBrowser/i.test(s) ? "Samsung Internet"
    : /Firefox|FxiOS/i.test(s) ? "Firefox" : /CriOS|Chrome\//i.test(s) ? "Chrome" : /Safari\//i.test(s) ? "Safari" : "browser";
  return `${os}, ${browser}`;
}

// ---- status of the latest request, as the head sees it ------------------------------------------------------------------------------------
export type ConsentRequestRow = {
  id: string; member_id: string; kind: "link" | "paper"; status: "pending" | "agreed" | "declined" | "revoked" | "superseded";
  items_asked: string[] | null; items_agreed: string[] | null; created_at: string; expires_at: string; decided_at: string | null;
  withdrawn_at?: string | null; same_device?: boolean | null; paper_ref?: string | null; paper_date?: string | null; recorded_by_label?: string | null; created_by_label?: string | null;
};
export type RequestState = "waiting" | "expired" | "agreed" | "declined" | "withdrawn" | "replaced";
export function requestState(r: ConsentRequestRow, now = new Date()): RequestState {
  if (r.status === "pending") return new Date(r.expires_at).getTime() <= now.getTime() ? "expired" : "waiting";
  if (r.status === "agreed") return "agreed";
  if (r.status === "declined") return "declined";
  if (r.status === "revoked") return "withdrawn";
  return "replaced";
}
/** The newest request of each person: the screen shows only that one. */
export function latestByMember(rows: ConsentRequestRow[]): Record<string, ConsentRequestRow> {
  const out: Record<string, ConsentRequestRow> = {};
  for (const r of rows) {
    const cur = out[r.member_id];
    if (!cur || new Date(r.created_at).getTime() > new Date(cur.created_at).getTime()) out[r.member_id] = r;
  }
  return out;
}
const WORD: Record<ConsentItem, string> = { name: "name", mobile: "mobile", birthday: "birthday", business: "business details" };
export const itemsText = (items: string[] | null | undefined) => normaliseItems(items || []).map((k) => WORD[k]).join(", ") || "nothing";
const shortDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
export function requestText(r: ConsentRequestRow, now = new Date()): string {
  switch (requestState(r, now)) {
    case "waiting": return `Waiting for the answer. The link works once and stops on ${shortDate(r.expires_at)}.`;
    case "expired": return "The link ran out before it was used. Make a new one.";
    case "agreed": return r.kind === "paper"
      ? `Agreed on a signed paper form (${r.paper_ref || "no reference"}): ${itemsText(r.items_agreed)}.`
      : `Agreed on ${shortDate(r.decided_at)}: ${itemsText(r.items_agreed)}.`;
    case "declined": return `Said no on ${shortDate(r.decided_at)}. Nothing is shown.`;
    case "withdrawn": return `Stopped sharing on ${shortDate(r.withdrawn_at || r.decided_at)}.`;
    default: return "Replaced by a newer request.";
  }
}

// ---- two ticks on the screens (3 Dec 2026): "personal details" and "business details". The database still keeps four switches (name, mobile, birthday, business). ----
export type ConsentGroup = "personal" | "business";
export const GROUPS: { key: ConsentGroup; label: string; short: string; detail: string }[] = [
  { key: "personal", label: "My personal details", short: "personal details", detail: "Name, mobile number and birthday (day and month only, never the year), whichever are on file." },
  { key: "business", label: "My business details", short: "business details", detail: "Profession, business, office address and phone, listed in the BUSINESS tab with your name." },
];
const PERSONAL: ConsentItem[] = ["name", "mobile", "birthday"];

/** The groups that have something on file (personal always has the name). */
export function groupsOnFile(m: AskMember): ConsentGroup[] {
  return itemsOnFile(m).includes("business") ? ["personal", "business"] : ["personal"];
}
/** Groups -> the four database items, limited to what is on file / was asked. Business alone still carries the name (the database needs it). */
export function itemsForGroups(groups: Iterable<string>, available: ConsentItem[]): ConsentItem[] {
  const g = new Set(Array.from(groups));
  const out: string[] = [];
  if (g.has("personal")) out.push(...PERSONAL.filter((k) => available.includes(k)));
  if (g.has("business") && available.includes("business")) out.push("business");
  return normaliseItems(out);
}
/** Items -> the groups they belong to (name alone counts as personal; business alone as business plus the name that comes with it). */
export function groupsOfItems(items: Iterable<string>): ConsentGroup[] {
  const list = normaliseItems(items);
  const out: ConsentGroup[] = [];
  if (list.some((k) => k === "mobile" || k === "birthday")) out.push("personal");
  else if (list.includes("name") && !list.includes("business")) out.push("personal");
  if (list.includes("business")) out.push("business");
  return out;
}
/** Plain words for the groups, e.g. "personal details and business details". */
export const groupsText = (groups: Iterable<string>) => GROUPS.filter((g) => Array.from(groups).includes(g.key)).map((g) => g.short).join(" and ") || "nothing";

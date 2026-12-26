// Shared types and helpers for the Society Ledger app.
import { ageOf } from "./dob";
import { wordFromPath } from "./societyWord";

export type Flat = {
  id: string;
  tower: string | null;
  floor: number | null;
  flat_no: string | null;
  bhk: string | null;
  maintenance: number | null;
  sqft?: number | null;
  email: string | null;
  owner_name: string | null;
  is_committee: boolean | null;
  status: string | null;
  r2_url?: string | null;
  // Owner / tenant (TENANTS.sql)
  occupancy?: "owner" | "tenant" | null;
  owner_mobile?: string | null;
  owner_address?: string | null;
  tenant_name?: string | null;
  tenant_from?: string | null;
  agreement_until?: string | null;
  committee_role?: string | null; // COMMITTEE_ROLES.sql
  member_since?: string | null; // PRE_PHASE2_A.sql
  share_cert_no?: string | null;
  committee_person?: string | null; // COMMITTEE_PERSON.sql: the family member on the committee (empty = owner)
  committee_members?: CommitteePerson[] | null; // COMMITTEE_PEOPLE.sql: everyone of this flat on the committee
};

export type Notice = { id: string; title: string | null; content: string | null; tower: string | null; file_url?: string | null; created_by?: string | null; created_at: string };
export type EventRow = { id: string; title: string | null; event_date: string | null; end_date?: string | null; type: string | null; description: string | null };
export type Business = { id: string; flat_id: string | null; business_name: string | null; category: string | null; mobile: string | null; description: string | null };
export type StoredFile = { key: string; name: string; url: string; size: number; uploaded: string | null };

export const SOCIETY = {
  name: "AAKAR CO-OP",
  full: "AAKAR CO-OP HOUSING SOCIETY LTD.",
  reg: "G-16551",
  regDate: "16-03-1994",
  building: "SUKH TOWER",
  address: "Sukh Tower, Mirambica Road, Naranpura, Ahmedabad",
  addressLines: ["Mirambica Road, Naranpura", "Ahmedabad - 380013"],
  city: "Ahmedabad",
  publicUrl: "https://aakarsociety.vercel.app", // society_profile.public_url: the address of this society's app (login messages)
  theme: "navy-gold", // society_profile.theme: screen colour theme (lib/themes.ts); printed papers never use it
  style: "classic", // society_profile.ui_style (MT_23): screen style, classic or soft (lib/styles.ts); printed papers never use it; column missing = classic
  sharingMode: null as "per_person" | "per_flat" | null, // society_profile.sharing_mode (LG_03): how family details are agreed; null = LG_03 not run (old one-tick behaviour)
  logo: "", // society_profile.logo_image: a small square picture (data URL); empty = no logo of its own (see lib/societyLogo.ts)
};

/** Society wording for printed papers and screens (19 Nov 2026), all derived from SOCIETY (= the society profile in ADMIN → FLAT SETUP). */
const titleWord = (w: string) => w.toLowerCase().replace(/^[a-z]/, (c) => c.toUpperCase());
/** "AAKAR CO-OP HOUSING SOCIETY LTD." -> "Aakar Co-op Housing Society Ltd." (first letter of each word capital) */
export const titleCase = (t: string) => String(t || "").trim().split(/\s+/).filter(Boolean).map(titleWord).join(" ");
/** "AAKAR CO-OP" -> ["AAKAR", "CO-OP"]: first word and the rest, for the big heading on the login and cover screens. */
export const nameLines = (name: string): [string, string] => { const w = String(name || "").trim().split(/\s+/); return [w[0] || "", w.slice(1).join(" ")]; };
/** What follows the short name in the full name: "AAKAR CO-OP" + "AAKAR CO-OP HOUSING SOCIETY LTD." -> "HOUSING SOCIETY LTD." (full name when it does not start with the short name). */
export const nameSuffix = () => { const n = SOCIETY.name.trim(), f = SOCIETY.full.trim(); return f.toUpperCase().startsWith(n.toUpperCase()) ? f.slice(n.length).trim() : f; };
/** The web address members use: the profile's public address, else the address this page was opened from. */
export const siteUrl = () => {
  if (SOCIETY.publicUrl) return SOCIETY.publicUrl;
  if (typeof window === "undefined") return "";
  // no address set for this society: the address being used, with the society word when it has one (a flat login is looked up inside that society)
  const word = wordFromPath(window.location.pathname);
  return window.location.origin + (word ? `/${word}` : "");
};
/** "Aakar Co-op Housing Society": the full name in words without the trailing "Ltd." (start of WhatsApp messages). */
export const societyShort = () => societyTitle().replace(/\s+Ltd\.?$/i, "");
/** The name members use in everyday messages: "AAKAR CO-OP" -> "Aakar" (a trailing CO-OP is dropped), "GREEN VIEW" -> "Green View". */
export const societyAppName = () => { const [first, rest] = nameLines(SOCIETY.name); return titleCase(/^(co-?op|co-?operative)$/i.test(rest) ? first : SOCIETY.name); };
/** societyAppName() as a file-name part: "Aakar", "Green_View". */
export const fileSlug = () => societyAppName().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
/** Six-digit pin code found in the address lines, or "". */
export const societyPin = () => (`${SOCIETY.addressLines.join(" ")} ${SOCIETY.address}`.match(/\b\d{6}\b/) || [""])[0];
/** Address lines in one line: "Mirambica Road, Naranpura, Ahmedabad – 380013". */
export const addressOneLine = () => SOCIETY.addressLines.map((l) => l.trim()).filter(Boolean).join(", ").replace(/ - (?=\d{6}$)/, " – ");
/** Full postal address with the pin code: "Sukh Tower, Mirambica Road, Naranpura, Ahmedabad – 380013". */
export const addressWithPin = () => `${SOCIETY.address}${societyPin() ? ` – ${societyPin()}` : ""}`;
/** "For Aakar Co-op Housing Society Ltd." */
export const societyTitle = () => titleCase(SOCIETY.full);
/** Year of registration from regDate ("16-03-1994" or "1994-03-16"), or "". */
export const regYear = () => (String(SOCIETY.regDate || "").match(/\b(19|20)\d{2}\b/) || [""])[0];

/** Number part of a flat id: "A1001" -> 1001 */
// The 4 BHK homes of the B building are two numbers joined (flat_no "B201/202", id "B201"; shown under Tower C).
// The first number decides floor and order. Exception (30 Oct 2026): B101 and B102 are two separate flats
// (own owner, own bill), also shown under Tower C. See SPLIT_B101_B102.sql.
export const flatNumber = (f: Flat) => parseInt(((f.flat_no || f.id).match(/\d+/) || ["0"])[0], 10) || 0;
/** Floor from the DB, or worked out from the number (A1001 -> 10, A204 -> 2) */
export const floorOf = (f: Flat) => f.floor ?? Math.floor(flatNumber(f) / 100);
/** Position on the floor (A1003 -> 3) */
export const unitOf = (f: Flat) => flatNumber(f) % 100;
/** Display label: "A1001" -> "A-1001"; joined home "B201/202" -> "B-201/202" */
export const label = (f: Flat) => {
  const no = (f.flat_no || f.id || "").toUpperCase();
  const m = no.match(/^([A-Z])-?(\d+)(?:\/(\d+))?$/);
  return m ? `${m[1]}-${m[2]}${m[3] ? `/${m[3]}` : ""}` : no;
};
export const isOccupied = (f: Flat) => ["filled", "occupied", "sold", "approved"].includes((f.status || "").toLowerCase());
export const statusText = (f: Flat) => (isOccupied(f) ? "Occupied" : f.status ? f.status[0].toUpperCase() + f.status.slice(1) : "Pending");
export const ownerText = (f: Flat) => f.owner_name?.trim() || "Owner not recorded";
/** Committee designations, in display order. Anything else is typed in under "Other". */
export const COMMITTEE_ROLES = ["Chairman", "Secretary", "Treasurer", "Committee Member", "Co-opted Member", "Social Committee"];
const roleRank = (r?: string | null) => { const i = COMMITTEE_ROLES.findIndex((x) => x.toLowerCase() === (r || "").toLowerCase()); return i < 0 ? (r ? COMMITTEE_ROLES.length : 99) : i; };
type FlatKey = { committee_role?: string | null; tower?: string | null; id?: string | null; flat_no?: string | null };
/** Natural flat order (A-101 … A-1201, B-101 … B-1004); rows with no flat number go last. */
export const byFlatKey = (a: FlatKey, b: FlatKey) => {
  // building letter of the flat number (B-701/702 sorts with B-403 and B-1004, even though it is shown under Tower C)
  const n = (f: FlatKey) => parseInt(((f.flat_no || f.id || "").match(/\d+/) || ["0"])[0], 10) || 0;
  const t = (f: FlatKey) => ((f.flat_no || f.id || "").trim().match(/^[A-Za-z]/)?.[0] || (f.tower || "").trim()).toUpperCase();
  return Number(!t(a)) - Number(!t(b)) || t(a).localeCompare(t(b)) || Number(!n(a)) - Number(!n(b)) || n(a) - n(b) || (a.id || "").localeCompare(b.id || "");
};
/** Sort committee flats by designation (Chairman, Secretary, Treasurer, Committee Member, Co-opted Member, …),
 *  and within one designation by flat number (A-101 … A-1201, B-101 … B-1004). */
export const byCommitteeRole = (a: FlatKey, b: FlatKey) => roleRank(a.committee_role) - roleRank(b.committee_role) || byFlatKey(a, b);
export type CommitteePerson = { name: string; role: string };
export type RosterEntry = CommitteePerson & { flat: Flat };
type CF = Pick<Flat, "is_committee" | "committee_role" | "owner_name"> & { committee_person?: string | null; committee_members?: CommitteePerson[] | null };
/** Everyone of this flat on the committee, highest designation first. No list yet: the chosen person or the owner, with the flat's designation. */
export function committeePeople(f: CF): CommitteePerson[] {
  const list = (Array.isArray(f.committee_members) ? f.committee_members : []).filter((p) => p?.name?.trim())
    .map((p) => ({ name: p.name.trim(), role: (p.role || "").trim() || "Committee Member" }));
  if (list.length) return list.sort((a, b) => roleRank(a.role) - roleRank(b.role));
  if (!f.is_committee) return [];
  return [{ name: f.committee_person?.trim() || f.owner_name?.trim() || "Owner not recorded", role: f.committee_role?.trim() || "Committee Member" }];
}
/** Everyone on the committee, one row per person, by designation (Chairman, Secretary, Treasurer, Committee Member,
 *  Co-opted Member, …) and within one designation by flat number. */
export function committeeRoster(flats: Flat[]): RosterEntry[] {
  const rows = flats.filter((f) => f.is_committee).flatMap((f) => committeePeople(f).map((p) => ({ ...p, flat: f })));
  return rows.sort((a, b) => roleRank(a.role) - roleRank(b.role) || byFlatKey(a.flat, b.flat));
}
export const isCoopted = (role?: string | null) => /co-?\s?opted/i.test(role || "");
/** Highest designation in a list (for the flat's own designation). */
export const topRole = (people: CommitteePerson[]) => [...people].sort((a, b) => roleRank(a.role) - roleRank(b.role))[0]?.role || null;
/** Names of the committee members of this flat ("A & B"), else the owner. */
export const committeeName = (f: CF) => committeePeople(f).map((p) => p.name).join(" & ") || f.owner_name?.trim() || "Owner not recorded";
/** "A (Committee Member), B (Co-opted Member)" */
export const committeeText = (f: CF) => committeePeople(f).map((p) => `${p.name} (${p.role})`).join(", ");
/** Directory printout / export: "★ Secretary" when the owner holds it, else "★ Committee Member: NAME • Co-opted Member: NAME". */
export const committeeNote = (f: CF): string => {
  if (!f.is_committee) return "";
  const ps = committeePeople(f);
  const own = (f.owner_name || "").trim().toLowerCase();
  if (!ps.length || (ps.length === 1 && ps[0].name.trim().toLowerCase() === own)) return `★ ${f.committee_role?.trim() || "Committee"}`;
  return "★ " + ps.map((p) => `${p.role}: ${p.name}`).join(" • ");
};
/** COMMITTEE printout: one row per committee person (by designation, then flat); `ownerNote` is set only when the flat owner is someone else. */
export const committeePrintRows = (flats: Flat[]) => {
  const key = (n?: string | null) => (n || "").trim().toLowerCase();
  return committeeRoster(flats).map((r) => ({ flat: r.flat, name: r.name, role: r.role,
    ownerNote: r.flat.owner_name?.trim() && key(r.flat.owner_name) !== key(r.name) ? r.flat.owner_name.trim() : "" }));
};
/** "★ Secretary" or "★ Committee" */
export const committeeBadge = (f: Pick<Flat, "is_committee" | "committee_role">) => (f.is_committee ? `★ ${f.committee_role?.trim() || "Committee"}` : "");
/** Family order everywhere: head first, then self, spouse, children, parents, others; oldest first within a group. */
const REL_ORDER = [/^self$/i, /^(wife|husband|spouse)$/i, /^(son|daughter)$/i, /^(father|mother)$/i];
export const relationRank = (r?: string | null) => { const i = REL_ORDER.findIndex((x) => x.test((r || "").trim())); return i < 0 ? REL_ORDER.length : i; };
export const byFamilyOrder = (a: { is_head?: boolean | null; relation?: string | null; age?: number | null; dob?: string | null; name?: string | null }, b: typeof a) =>
  Number(!!b.is_head) - Number(!!a.is_head) || relationRank(a.relation) - relationRank(b.relation) || (ageOf(b) ?? 0) - (ageOf(a) ?? 0) || (a.name || "").localeCompare(b.name || "");
export const isRented = (f: Pick<Flat, "occupancy">) => f.occupancy === "tenant";
/** Who lives in the flat: the tenant when rented out, otherwise the owner. */
export const residentName = (f: Flat) => (isRented(f) ? f.tenant_name?.trim() || "" : f.owner_name?.trim() || "");
export const rupees = (n: number | null | undefined) => (n == null ? "—" : `₹${Number(n).toLocaleString("en-IN")}`);

export const sortFlats = (a: Flat, b: Flat) => (a.tower || "").localeCompare(b.tower || "") || flatNumber(a) - flatNumber(b);

/** Towers whose top-floor flats own a terrace (higher maintenance). Tower B's top floor (B1003–B1006) has no terrace:
 *  same charges as the other B flats (confirmed 30 Oct 2026). The joined home B1001/1002 is in Tower C, which has one. */
export const TERRACE_TOWERS = ["A", "C"];
/** A charges category: the standard floors or the top (terrace) floor of one tower. */
export type Category = {
  key: string; // e.g. "A_STD" / "A_TERRACE"
  tower: string;
  terrace: boolean;
  label: string;
  floors: string;
  ids: string[];
  range: string;
  maint: number | null;
  sqft: number | null;
  bhk: string;
};

// Society-approved default rates (from the original ledger design)
export const DEFAULT_RATES: Record<string, { maint: number; sqft: number; bhk: string }> = {
  A_STD: { maint: 3500, sqft: 1650, bhk: "3BHK" },
  A_TERRACE: { maint: 5000, sqft: 1850, bhk: "3BHK+T" },
  B_STD: { maint: 2500, sqft: 1100, bhk: "2BHK" },
  B_TERRACE: { maint: 4000, sqft: 1300, bhk: "2BHK+T" },
  C_STD: { maint: 2000, sqft: 950, bhk: "4BHK" },   // placeholder amounts: 4 BHK homes B?01+B?02 (set real ones in ADMIN)
  // C_STD_SINGLE (B101, B102 as separate flats): no default — the committee sets the rate in ADMIN
  C_TERRACE: { maint: 3200, sqft: 1150, bhk: "4BHK+T" },
};

const mostCommon = <T,>(vals: T[]): T | null => {
  const counts = new Map<T, number>();
  vals.forEach((v) => v != null && counts.set(v, (counts.get(v) || 0) + 1));
  let best: T | null = null, n = 0;
  counts.forEach((c, v) => { if (c > n) { n = c; best = v; } });
  return best;
};

/** A joined home carries two numbers in flat_no ("B201/202"). */
export const isJoined = (f: Pick<Flat, "flat_no">) => (f.flat_no || "").includes("/");

/** Build categories from the real flats: per tower, top floor = terrace, the rest = standard. */
export function buildCategories(flats: Flat[], terraceTowers: string[] = TERRACE_TOWERS): Category[] {
  const out: Category[] = [];
  const towers = Array.from(new Set(flats.map((f) => f.tower).filter(Boolean))).sort() as string[];
  for (const t of towers) {
    const inTower = flats.filter((f) => f.tower === t).sort(sortFlats);
    const top = terraceTowers.includes(t) ? Math.max(...inTower.map(floorOf)) : Infinity; // no terrace: one standard group
    // A tower with joined homes (flat_no "B201/202") and single flats (B101, B102) gets the single flats as their own
    // category, so a joined home's rate is never applied to a single flat (and charged twice for one pair).
    const mixed = inTower.some(isJoined) && inTower.some((f) => !isJoined(f));
    const groups: [boolean, boolean, Flat[]][] = [];
    for (const terrace of [false, true]) {
      const list = inTower.filter((f) => (floorOf(f) === top) === terrace);
      if (mixed) { groups.push([terrace, false, list.filter(isJoined)], [terrace, true, list.filter((f) => !isJoined(f))]); }
      else groups.push([terrace, false, list]);
    }
    for (const [terrace, single, list] of groups) {
      if (!list.length) continue;
      const floors = Array.from(new Set(list.map(floorOf))).sort((a, b) => a - b);
      const floorText = floors.length > 1 ? `${floors[0]}-${floors[floors.length - 1]}` : `${floors[0]}`;
      const base = terrace ? `TOWER ${t} FLOOR${floors.length > 1 ? "S" : ""} ${floorText} TERRACE` : `TOWER ${t} FLOOR${floors.length > 1 ? "S" : ""} ${floorText}`;
      out.push({
        key: `${t}_${terrace ? "TERRACE" : "STD"}${single ? "_SINGLE" : ""}`,
        tower: t,
        terrace,
        label: single ? `${base} • SEPARATE FLATS` : base,
        floors: floorText,
        ids: list.map((f) => f.id),
        range: `${list[0].id}-${list[list.length - 1].id}`,
        maint: mostCommon(list.map((f) => f.maintenance)),
        sqft: mostCommon(list.map((f) => f.sqft ?? null)),
        bhk: mostCommon(list.map((f) => f.bhk)) || "",
      });
    }
  }
  return out;
}

export const VAULT_SLOTS = [
  { id: "registration-certificate", name: "Registration Certificate" },
  { id: "bye-laws", name: "Society Bye-laws" },
  { id: "terrace-ownership", name: "Terrace Ownership Agreement", important: true },
  { id: "building-plan", name: "Building Plan Approval" },
  { id: "fire-noc", name: "Fire NOC" },
  { id: "lift-amc", name: "Lift AMC" },
];

/** Sidebar filter: "ALL", a tower letter ("A"), or a category key ("A_TERRACE" / "A_STD"). */
export function inFilter(f: Flat, filter: string, categories: Category[]): boolean {
  if (filter === "ALL") return true;
  if (filter === "COMMITTEE") return !!f.is_committee;
  if (filter.includes("_")) return !!categories.find((c) => c.key === filter)?.ids.includes(f.id);
  return f.tower === filter;
}
export function filterName(filter: string, categories: Category[]): string {
  if (filter === "ALL") return "All towers";
  if (filter === "COMMITTEE") return "Committee members";
  const c = categories.find((x) => x.key === filter);
  if (c) return `Tower ${c.tower} floor${c.floors.includes("-") ? "s" : ""} ${c.floors}${c.terrace ? " (terrace)" : ""}${c.key.endsWith("_SINGLE") ? " (separate flats)" : ""}`;
  return `Tower ${filter}`;
}

/** Family-member summary used by reports: head (owner), spouse, profession, mobile. */
export type MemberLite = { flat_id: string; name: string | null; relation: string | null; mobile: string | null; email?: string | null; is_head: boolean | null; occupation?: string | null; business_name?: string | null };
const SPOUSE = /^(wife|husband|spouse|mrs\.?|mr\.?)$/i;
export function familySummary(flat: Flat, members: MemberLite[]) {
  const mine = members.filter((m) => m.flat_id === flat.id);
  // The family list belongs to whoever lives there: the tenant if rented out.
  const owner = residentName(flat).toLowerCase();
  const head =
    mine.find((m) => m.is_head) ||
    mine.find((m) => /^self$/i.test(m.relation || "")) ||
    (owner ? mine.find((m) => m.name && owner.includes(m.name.toLowerCase())) : undefined) ||
    null;
  const spouse = mine.find((m) => m !== head && SPOUSE.test((m.relation || "").trim())) || null;
  const profession = head ? [head.occupation, head.business_name].filter(Boolean).join(" • ") : "";
  const mobile = head?.mobile || spouse?.mobile || "";
  return { head, spouse, profession, mobile, count: mine.length };
}

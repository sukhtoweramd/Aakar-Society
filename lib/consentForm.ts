// Printable paper consent form (LG_06 PR 3). Pure: builds the HTML text; the screens open it in a print window. No supabaseClient import (tests run on Node 20).
// Only names are printed (never mobile numbers, birthdays or business details): a lost sheet gives little away. The person ticks and signs by hand.
import { memberKind, type AskMember } from "./consentRules";

export const FORM_ROWS_PER_PAGE = 5;
const escapeHtml = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export type FormPerson = { name: string; relation: string };
export type FormInput = {
  society: string;            // full society name (from the profile)
  flat: string;               // "A101", or "" for a blank form
  people: FormPerson[];       // empty = blank form (five empty rows)
  contact?: string | null;    // privacy contact (ADMIN -> FLAT SETUP)
  date: string;               // printing date, already formatted
  mark?: string;              // titleMarkHtml() output (already safe HTML), optional
};

/** Adults who may be given a form: known 18 or over, not the head (the head switches their own details on from the flat's login). */
export function formPeople(members: (AskMember & { name?: string | null; relation?: string | null })[], on = new Date()): FormPerson[] {
  return members.filter((m) => (m.name || "").trim() && memberKind(m, on) === "adult").map((m) => ({ name: String(m.name).trim(), relation: String(m.relation || "").trim() }));
}
/** A short reference printed on every sheet so the committee can type it when recording the signed form: flat + date + sheet number. */
export function formReference(flat: string, dateIso: string, sheet: number): string {
  const d = dateIso.replace(/-/g, "").slice(2, 8);
  return `${(flat || "BLANK").toUpperCase()}-${d}-${sheet}`;
}
export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out.length ? out : [[]];
}

export function consentFormHtml(f: FormInput, dateIso: string): string {
  const pages = chunk(f.people, FORM_ROWS_PER_PAGE);
  const sheets = pages.map((rows, i) => {
    const filled = rows.length ? rows : [];
    const padded = [...filled, ...Array.from({ length: FORM_ROWS_PER_PAGE - filled.length }, () => null)];
    const ref = formReference(f.flat, dateIso, i + 1);
    const body = padded.map((p, k) => `<tr>
        <td class="no">${k + 1}</td>
        <td class="who">${p ? `<b>${escapeHtml(p.name)}</b>${p.relation ? `<div class="rel">${escapeHtml(p.relation)}</div>` : ""}` : `<div class="line">Name:</div>`}</td>
        <td class="tick"><div class="opt"><span class="box"></span>Personal details</div><div class="opt"><span class="box"></span>Business details</div></td>
        <td class="sig"><div class="line">Signature:</div><div class="line">Date:</div></td>
      </tr>`).join("");
    return `<section class="sheet${i ? " newpage" : ""}">
      <h1>${f.mark || ""}${escapeHtml(f.society)}</h1>
      <h2>Consent to show my details to other members</h2>
      <div class="meta"><span>Flat: <b>${escapeHtml(f.flat) || "__________"}</b></span><span>Form reference: <b>${escapeHtml(ref)}</b></span><span>Printed: ${escapeHtml(f.date)}</span></div>
      <p>The society's app can show some details of family members to <b>other logged-in members of this society only</b>. Each adult decides for themselves. Tick what you agree to, then sign. Do not tick anything if you do not agree.</p>
      <ul>
        <li><b>Personal details</b>: your name and relation, your mobile number and your birthday (day and month only, never the year), whichever the society holds.</li>
        <li><b>Business details</b>: your profession, business, office address and phone, listed in the BUSINESS tab with your name.</li>
        <li>Saying no is fine. You keep every service of the society.</li>
        <li>You can stop sharing at any time by telling the head of your family or the committee.${f.contact ? ` Questions or complaints: ${escapeHtml(f.contact)}.` : ""}</li>
        <li>The society keeps this signed paper and a record of the date you agreed.</li>
      </ul>
      <table><thead><tr><th>#</th><th>Adult</th><th>I agree to show</th><th>Signature and date</th></tr></thead><tbody>${body}</tbody></table>
      <p class="foot">Children under 18 are decided by a parent or guardian in the app. Return the signed sheet to the Secretary. For committee use: record this form under reference ${escapeHtml(ref)}.</p>
    </section>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(f.society)} - Consent form ${escapeHtml(f.flat || "blank")}</title><style>
    @page{size:A4 portrait;margin:14mm 12mm}
    *{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box} body{font-family:Inter,Arial,sans-serif;margin:0;color:#1a1a18;font-size:12px}
    h1{margin:0;color:#0f1d3d;font-size:16px} h2{margin:4px 0 8px;font-size:14px} .meta{display:flex;justify-content:space-between;gap:12px;border-top:2px solid #0f1d3d;border-bottom:1px solid #d9d1bb;padding:5px 0;margin-bottom:8px;font-size:11px}
    ul{margin:6px 0 10px;padding-left:18px} li{margin:2px 0} table{width:100%;border-collapse:collapse} th{background:#0f1d3d;color:#fff;text-align:left;padding:5px 7px;font-size:11px}
    td{border:1px solid #cfc7b1;vertical-align:top;padding:7px} td.no{width:6%;text-align:center} td.who{width:30%} td.tick{width:28%} td.sig{width:36%} .rel{color:#7a7568;font-size:10.5px}
    .opt{display:flex;align-items:center;gap:8px;margin:4px 0 10px;font-size:12px} .box{display:inline-block;flex:none;width:15px;height:15px;border:1.5px solid #1a1a18} .line{height:26px;border-bottom:1.5px solid #1a1a18;color:#3a3628;font-size:11px;display:flex;align-items:flex-end} tbody tr{height:78px}
    .foot{font-size:10.5px;color:#4a4638} .newpage{break-before:page;page-break-before:always} .bar{background:#0f1d3d;color:#fff;padding:10px 16px;margin:-24px -24px 18px;display:flex;gap:12px;align-items:center} .bar button{background:#c9a227;color:#000;border:0;padding:8px 16px;font-weight:700;cursor:pointer}
    @media screen{body{padding:24px;max-width:794px;margin:auto} .sheet{margin-bottom:24px;border-bottom:1px dashed #bbb;padding-bottom:16px}} @media print{.bar{display:none}}
  </style></head><body><div class="bar"><button onclick="window.print()">PRINT</button><span>${pages.length} sheet${pages.length > 1 ? "s" : ""}. Choose "Save as PDF" to keep a copy.</span></div>${sheets}</body></html>`;
}

// ---- One tick per flat (sharing_mode = per_flat, e.g. Aakar): a paper record of who agreed. Names only, like the per-person form. ----
export const FLAT_FORM_ROWS_PER_PAGE = 6;
/** Adults for the flat form: the head and everyone known to be 18 or over. People whose age is not on file are left out (add their date of birth first). */
export function flatFormPeople(members: (AskMember & { name?: string | null; relation?: string | null })[], on = new Date()): FormPerson[] {
  return members.filter((m) => (m.name || "").trim() && ["head", "adult"].includes(memberKind(m, on))).map((m) => ({ name: String(m.name).trim(), relation: String(m.relation || "").trim() }));
}
export function flatConsentFormHtml(f: FormInput, dateIso: string): string {
  const pages = chunk(f.people, FLAT_FORM_ROWS_PER_PAGE);
  const sheets = pages.map((rows, i) => {
    const padded = [...rows, ...Array.from({ length: FLAT_FORM_ROWS_PER_PAGE - rows.length }, () => null)];
    const ref = formReference(f.flat, dateIso, i + 1);
    const body = padded.map((p, k) => `<tr>
        <td class="no">${k + 1}</td>
        <td class="who">${p ? `<b>${escapeHtml(p.name)}</b>${p.relation ? `<div class="rel">${escapeHtml(p.relation)}</div>` : ""}` : `<div class="line">Name:</div>`}</td>
        <td class="tick"><div class="opt"><span class="box"></span>I agree</div><div class="opt"><span class="box"></span>I do not agree</div></td>
        <td class="sig"><div class="line">Signature:</div><div class="line">Date:</div></td>
      </tr>`).join("");
    return `<section class="sheet${i ? " newpage" : ""}">
      <h1>${f.mark || ""}${escapeHtml(f.society)}</h1>
      <h2>Family consent to show our details to other members</h2>
      <div class="meta"><span>Flat: <b>${escapeHtml(f.flat) || "__________"}</b></span><span>Form reference: <b>${escapeHtml(ref)}</b></span><span>Printed: ${escapeHtml(f.date)}</span></div>
      <p>The society's app can show our family's <b>names, relation and mobile numbers</b> (DIRECTORY) and our <b>profession and office details</b> (BUSINESS tab) to <b>other logged-in members of this society only</b>. It is never shown to the public. Without this consent only the flat number and the owner's (or tenant's) name are shown.</p>
      <ul>
        <li>Each adult ticks <b>one</b> box and signs. Saying no is fine: you keep every service of the society.</li>
        <li>This flat has <b>one</b> choice for the whole family. <b>If any adult ticks "I do not agree", the flat's details stay private.</b></li>
        <li>You can withdraw at any time by telling the head of your family or the committee.${f.contact ? ` Questions or complaints: ${escapeHtml(f.contact)}.` : ""}</li>
        <li>The society keeps this signed paper as its record, and a record of the date the flat's consent was entered in the app.</li>
      </ul>
      <table><thead><tr><th>#</th><th>Adult</th><th>My choice</th><th>Signature and date</th></tr></thead><tbody>${body}</tbody></table>
      <div class="decl"><b>Head of family:</b> I confirm that every adult of the family has signed above, that I decide for the children under 18, and that the society may enter the flat's consent in the app.<div class="hl"><div class="line">Name:</div><div class="line">Signature:</div><div class="line">Date:</div></div></div>
      <p class="foot">Children under 18 are decided by a parent or guardian. Adults whose age is not yet in the app are not listed: add their date of birth first. Return the signed sheet to the Secretary. For committee use: file under reference ${escapeHtml(ref)}; enter the flat's tick in the app only if every adult ticked "I agree".</p>
    </section>`;
  }).join("");
  return consentFormHtml({ ...f, people: [] }, dateIso).replace(/<section class="sheet[\s\S]*<\/section>/, sheets).replace("</style>", ".decl{border:1.5px solid #1a1a18;padding:7px 9px;margin:10px 0;font-size:11.5px}.hl{display:flex;gap:14px}.hl .line{flex:1}</style>").replace(/Consent form /, "Family consent form ").replace(/\d+ sheets?\./, `${pages.length} sheet${pages.length > 1 ? "s" : ""}.`);
}

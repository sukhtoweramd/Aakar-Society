// Opens the printable consent form in a print window (LG_06 PR 3). Names only; see lib/consentForm.ts.
import { SOCIETY } from "@/lib/society";
import { titleMarkHtml } from "@/lib/societyLogo";
import { consentFormHtml, flatConsentFormHtml, chunk, formReference, FORM_ROWS_PER_PAGE, type FormPerson } from "@/lib/consentForm";

const KEY = (flat: string) => `consent-printed:${flat}`;
/** References of the sheets printed from THIS browser for a flat (newest first), so PAPER CONSENT can offer them. Only references, no names. */
export function printedRefs(flat: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY(flat)) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : []; } catch { return []; }
}
function rememberRefs(flat: string, refs: string[]) {
  if (!flat) return;
  try { localStorage.setItem(KEY(flat), JSON.stringify(Array.from(new Set([...refs, ...printedRefs(flat)])).slice(0, 8))); } catch { /* storage may be blocked: the person types the reference */ }
}

export function printConsentForm(flat: string, people: FormPerson[], contact?: string | null) {
  const w = window.open("", "_blank");
  if (!w) { alert("Please allow pop-ups to print the form."); return; }
  const now = new Date();
  const iso = now.toISOString().slice(0, 10);
  w.document.write(consentFormHtml({ society: SOCIETY.full, flat, people, contact, date: now.toLocaleDateString("en-IN"), mark: titleMarkHtml() }, iso));
  w.document.close(); w.focus();
  rememberRefs(flat, chunk(people, FORM_ROWS_PER_PAGE).map((_, i) => formReference(flat, iso, i + 1)).reverse());
}

import { supabase } from "@/lib/supabaseClient";
/** Reads the society's privacy contact (printed on the form) and opens the form. A failed read just leaves the contact line out. */
export async function printConsentFormWithContact(flat: string, people: FormPerson[]) {
  let contact: string | null = null;
  try { const { data } = await supabase.from("society_profile").select("privacy_contact").eq("id", 1).maybeSingle(); contact = ((data as any)?.privacy_contact as string | null) || null; } catch { /* leave it out */ }
  printConsentForm(flat, people, contact);
}

/** One tick per flat (Aakar): the paper family form. Nothing is remembered or recorded: the committee files the signed paper and ticks MEMBER DIRECTORY CONSENT. */
export async function printFlatConsentForm(flat: string, people: FormPerson[]) {
  const w = window.open("", "_blank");
  if (!w) { alert("Please allow pop-ups to print the form."); return; }
  let contact: string | null = null;
  try { const { data } = await supabase.from("society_profile").select("privacy_contact").eq("id", 1).maybeSingle(); contact = ((data as any)?.privacy_contact as string | null) || null; } catch { /* leave it out */ }
  const now = new Date();
  w.document.write(flatConsentFormHtml({ society: SOCIETY.full, flat, people, contact, date: now.toLocaleDateString("en-IN"), mark: titleMarkHtml() }, now.toISOString().slice(0, 10)));
  w.document.close(); w.focus();
}

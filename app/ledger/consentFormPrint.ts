// Opens the printable consent form in a print window (LG_06 PR 3). Names only; see lib/consentForm.ts.
import { SOCIETY } from "@/lib/society";
import { titleMarkHtml } from "@/lib/societyLogo";
import { consentFormHtml, type FormPerson } from "@/lib/consentForm";

export function printConsentForm(flat: string, people: FormPerson[], contact?: string | null) {
  const w = window.open("", "_blank");
  if (!w) { alert("Please allow pop-ups to print the form."); return; }
  const now = new Date();
  const iso = now.toISOString().slice(0, 10);
  w.document.write(consentFormHtml({ society: SOCIETY.full, flat, people, contact, date: now.toLocaleDateString("en-IN"), mark: titleMarkHtml() }, iso));
  w.document.close(); w.focus();
}

import { supabase } from "@/lib/supabaseClient";
/** Reads the society's privacy contact (printed on the form) and opens the form. A failed read just leaves the contact line out. */
export async function printConsentFormWithContact(flat: string, people: FormPerson[]) {
  let contact: string | null = null;
  try { const { data } = await supabase.from("society_profile").select("privacy_contact").eq("id", 1).maybeSingle(); contact = ((data as any)?.privacy_contact as string | null) || null; } catch { /* leave it out */ }
  printConsentForm(flat, people, contact);
}

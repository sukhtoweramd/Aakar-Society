"use client";
// ADMIN -> PAPER CONSENT (LG_06): the Chairman, Secretary or society owner records that an adult signed a paper form. The database checks who may
// (record_paper_consent) and writes the record; the paper itself stays with the society. Nothing here switches anything on directly.
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { formPeople } from "@/lib/consentForm";
import { printConsentFormWithContact } from "./consentFormPrint";
import { GROUPS, askError, groupsOnFile, itemsForGroups, itemsOnFile, memberKind, normaliseItems, type AskMember } from "@/lib/consentRules";

type M = AskMember & { id: string; name: string | null; relation?: string | null };
const today = () => new Date().toISOString().slice(0, 10);

export default function PaperConsentPanel() {
  const [flat, setFlat] = useState("");
  const [members, setMembers] = useState<M[] | null>(null);
  const [pick, setPick] = useState("");
  const [groups, setGroups] = useState<string[]>(["personal"]);
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function find() {
    setMsg(null); setMembers(null); setPick("");
    const f = flat.trim().toUpperCase();
    if (!f) { setMsg({ ok: false, text: "Type the flat number, for example A101." }); return; }
    const { data, error } = await supabase.from("members").select("id, name, relation, is_head, dob, age, mobile, occupation, business_name, office_address, office_phone").eq("flat_id", f).order("name");
    if (error) { setMsg({ ok: false, text: error.message }); return; }
    setMembers((data as M[]) || []);
    if (!data || data.length === 0) setMsg({ ok: false, text: `No family members found for ${f}.` });
  }
  const person = members?.find((m) => m.id === pick) || null;
  const available = person ? itemsOnFile(person) : [];
  const items = itemsForGroups(groups, available);
  const toggle = (k: string) => setGroups((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));

  async function record() {
    if (!person) { setMsg({ ok: false, text: "Choose the person who signed." }); return; }
    const err = askError(person, items);
    if (err) { setMsg({ ok: false, text: err }); return; }
    if (!ref.trim()) { setMsg({ ok: false, text: "Enter the form reference written on the paper." }); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("record_paper_consent", { p_member: person.id, p_items: normaliseItems(items), p_form_ref: ref.trim(), p_form_date: date, p_language: "en" });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: error.message }); return; }
    setMsg({ ok: true, text: `Recorded: ${person.name} agreed on the paper form ${ref.trim()}. Keep the signed paper safe.` });
    setPick(""); setRef(""); setGroups(["personal"]); find();
  }

  return (
    <div className="space-y-3 min-w-0">
      <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mono text-[10px] tracking-[0.14em] font-bold">PAPER CONSENT</div>
        <p className="text-[13px] opacity-80 mt-1">For an adult who signed a paper form instead of using a link. Record only a form you have in your hands, signed by that person. Only the Chairman, Secretary or society owner can save it. Children under 18 are decided by a parent in the flat's own login.</p>
        <div className="flex gap-2 mt-3">
          <input className="field max-w-[160px]" placeholder="Flat (A101)" value={flat} onChange={(e) => setFlat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
          <button onClick={find} className="btn-line mono text-[11px] px-4 min-h-[44px]">FIND</button>
          <button onClick={() => printConsentFormWithContact("", [])} className="btn-line mono text-[11px] px-4 min-h-[44px]">PRINT BLANK FORM</button>
        </div>
      </div>
      {members && members.length > 0 && (
        <div className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 min-w-0">
          {formPeople(members).length > 0
            ? <button onClick={() => printConsentFormWithContact(flat.trim().toUpperCase(), formPeople(members))} className="btn-navy mono text-[11px] px-4 min-h-[44px] font-semibold">PRINT FORM WITH THE NAMES OF THIS FLAT</button>
            : <div className="mono text-[11px] opacity-70">No adult with a known age to print a form for. Add dates of birth first, or print the blank form.</div>}
          <div className="space-y-2">
            {members.map((m) => {
              const kind = memberKind(m);
              const can = kind === "adult";
              return (
                <label key={m.id} className={`flex items-start gap-2 min-h-[44px] ${can ? "" : "opacity-50"}`}>
                  <input type="radio" name="paper-person" className="mt-1" disabled={!can} checked={pick === m.id} onChange={() => { setPick(m.id); setGroups(["personal"]); setMsg(null); }} />
                  <span className="min-w-0"><b className="break-words">{m.name || "(no name)"}</b>{m.relation ? ` • ${m.relation}` : ""}
                    <span className="block mono text-[10px] opacity-70">{kind === "head" ? "Head of family: switches own details on from the flat's login" : kind === "minor" ? "Under 18: a parent decides" : kind === "unknown" ? "Add date of birth or age first" : "Adult"}</span></span>
                </label>
              );
            })}
          </div>
          {person && (
            <>
              <div className="mono text-[10px] opacity-60">TICKED ON THE FORM</div>
              {GROUPS.filter((g) => groupsOnFile(person).includes(g.key)).map((g) => (
                <label key={g.key} className="flex items-start gap-2 min-h-[44px]">
                  <input type="checkbox" className="mt-1" checked={groups.includes(g.key)} onChange={() => toggle(g.key)} />
                  <span><b>{g.label}</b><span className="block opacity-70 text-[12px]">{g.detail}</span></span>
                </label>
              ))}
              <label className="block"><span className="mono text-[10px] opacity-60">FORM REFERENCE (written on the paper)</span>
                <input className="field mt-0.5 w-full" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} /></label>
              <label className="block"><span className="mono text-[10px] opacity-60">DATE SIGNED</span>
                <input type="date" className="field mt-0.5" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <button disabled={busy} onClick={record} className="btn-navy px-4 py-2 min-h-[44px] mono text-[11px]">{busy ? "SAVING…" : "RECORD SIGNED FORM"}</button>
            </>
          )}
        </div>
      )}
      {msg && <div className={`border p-2 mono text-[11px] break-words ${msg.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</div>}
    </div>
  );
}

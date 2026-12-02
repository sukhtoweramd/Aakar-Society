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
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function find() {
    setMsg(null); setMembers(null); setRows({});
    const f = flat.replace(/[\s-]+/g, "").toUpperCase();
    if (!f) { setMsg({ ok: false, text: "Type the flat number, for example A101." }); return; }
    const { data, error } = await supabase.from("members").select("id, name, relation, is_head, dob, age, mobile, occupation, business_name, office_address, office_phone").eq("flat_id", f).order("name");
    if (error) { setMsg({ ok: false, text: error.message }); return; }
    setMembers((data as M[]) || []);
    if (!data || data.length === 0) setMsg({ ok: false, text: `No family members found for ${f}.` });
  }
  // A whole sheet: every adult on the paper is listed; tick who signed and what each ticked. One reference and date for the sheet.
  type Row = { signed: boolean; groups: string[] };
  const [rows, setRows] = useState<Record<string, Row>>({});
  const rowOf = (id: string): Row => rows[id] || { signed: false, groups: ["personal"] };
  const setRow = (id: string, patch: Partial<Row>) => setRows((cur) => ({ ...cur, [id]: { ...rowOf(id), ...patch } }));
  const toggleGroup = (id: string, k: string) => { const r = rowOf(id); setRow(id, { groups: r.groups.includes(k) ? r.groups.filter((x) => x !== k) : [...r.groups, k] }); };
  const signedPeople = (members || []).filter((m) => rowOf(m.id).signed);

  async function record() {
    if (signedPeople.length === 0) { setMsg({ ok: false, text: "Tick the people who signed the form." }); return; }
    for (const m of signedPeople) {
      const err = askError(m, itemsForGroups(rowOf(m.id).groups, itemsOnFile(m)));
      if (err) { setMsg({ ok: false, text: `${m.name || "A person"}: ${err}` }); return; }
    }
    if (!ref.trim()) { setMsg({ ok: false, text: "Enter the form reference written on the paper." }); return; }
    setBusy(true); setMsg(null);
    const done: string[] = []; let failed = "";
    for (const m of signedPeople) {   // one call per person; the database checks each one and writes its own record
      const { error } = await supabase.rpc("record_paper_consent", { p_member: m.id, p_items: normaliseItems(itemsForGroups(rowOf(m.id).groups, itemsOnFile(m))), p_form_ref: ref.trim(), p_form_date: date, p_language: "en" });
      if (error) { failed = `${m.name || "A person"}: ${error.message}`; break; }
      done.push(m.name || "(no name)");
    }
    setBusy(false);
    if (failed) setMsg({ ok: false, text: `${done.length ? `Recorded: ${done.join(", ")}. ` : ""}Stopped at ${failed} The people after that were not recorded; fix this and record them again.` });
    else setMsg({ ok: true, text: `Recorded on the paper form ${ref.trim()}: ${done.join(", ")}. Keep the signed paper safe.` });
    setRows({}); if (!failed) setRef(""); find();
  }

  return (
    <div className="space-y-3 min-w-0">
      <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mono text-[10px] tracking-[0.14em] font-bold">PAPER CONSENT</div>
        <p className="text-[13px] opacity-80 mt-1">For adults who signed a paper form instead of using a link. Tick everyone who signed the sheet in your hands and record them together, with the sheet's reference. Record only a form you have in your hands, signed by that person. Only the Chairman, Secretary or society owner can save it. Children under 18 are decided by a parent in the flat's own login.</p>
        <div className="flex gap-2 mt-3">
          <input className="field max-w-[160px]" placeholder="Flat (A101)" value={flat} onChange={(e) => setFlat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
          <button onClick={find} className="btn-line mono text-[11px] px-4 min-h-[44px]">FIND</button>
          <button onClick={() => printConsentFormWithContact("", [])} className="btn-line mono text-[11px] px-4 min-h-[44px]">PRINT BLANK FORM</button>
        </div>
      </div>
      {members && members.length > 0 && (
        <div className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 min-w-0">
          {formPeople(members).length > 0
            ? <button onClick={() => printConsentFormWithContact(flat.replace(/[\s-]+/g, "").toUpperCase(), formPeople(members))} className="btn-navy mono text-[11px] px-4 min-h-[44px] font-semibold">PRINT FORM WITH THE NAMES OF THIS FLAT</button>
            : <div className="mono text-[11px] opacity-70">No adult with a known age to print a form for. Add dates of birth first, or print the blank form.</div>}
          <div className="space-y-2">
            {members.map((m) => {
              const kind = memberKind(m);
              const can = kind === "adult";
              const r = rowOf(m.id);
              return (
                <div key={m.id} className={`border border-[var(--border)] p-2 min-w-0 ${can ? "" : "opacity-50"}`}>
                  <label className="flex items-start gap-2 min-h-[44px]">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" disabled={!can} checked={can && r.signed} onChange={(e) => { setMsg(null); setRow(m.id, { signed: e.target.checked }); }} />
                    <span className="min-w-0"><b className="break-words">{m.name || "(no name)"}</b>{m.relation ? ` • ${m.relation}` : ""}
                      <span className="block mono text-[10px] opacity-70">{kind === "head" ? "Head of family: switches own details on from the flat's login" : kind === "minor" ? "Under 18: a parent decides" : kind === "unknown" ? "Add date of birth or age first" : "Adult: tick if this person signed the form"}</span></span>
                  </label>
                  {can && r.signed && GROUPS.filter((g) => groupsOnFile(m).includes(g.key)).map((g) => (
                    <label key={g.key} className="flex items-start gap-2 min-h-[44px] pl-7">
                      <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={r.groups.includes(g.key)} onChange={() => toggleGroup(m.id, g.key)} />
                      <span className="min-w-0"><b>{g.label}</b> <span className="opacity-70 text-[12px]">(ticked on the form)</span></span>
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
          {signedPeople.length > 0 && (
            <>
              <label className="block"><span className="mono text-[10px] opacity-60">FORM REFERENCE (written on the paper, the same for the whole sheet)</span>
                <input className="field mt-0.5 w-full" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} /></label>
              <label className="block"><span className="mono text-[10px] opacity-60">DATE SIGNED</span>
                <input type="date" className="field mt-0.5" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <button disabled={busy} onClick={record} className="btn-navy px-4 py-2 min-h-[44px] mono text-[11px]">{busy ? "SAVING…" : `RECORD ${signedPeople.length} SIGNED ${signedPeople.length === 1 ? "FORM" : "FORMS"}`}</button>
            </>
          )}
        </div>
      )}
      {msg && <div className={`border p-2 mono text-[11px] break-words ${msg.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</div>}
    </div>
  );
}

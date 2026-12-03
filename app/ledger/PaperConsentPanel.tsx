"use client";
// ADMIN -> PAPER CONSENT (LG_06): the Chairman, Secretary or society owner records that an adult signed a paper form. The database checks who may
// (record_paper_consent) and writes the record; the paper itself stays with the society. Nothing here switches anything on directly.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { formPeople } from "@/lib/consentForm";
import { describeSharing, BASIS_LABEL, type SharingMember, type Basis } from "@/lib/memberSharing";
import { printConsentFormWithContact, printedRefs } from "./consentFormPrint";
import { uploadFile, listFiles, deleteFile, fmtSize } from "@/lib/ledgerClient";
import type { StoredFile } from "@/lib/society";
import { FileLink } from "./SecureFile";
import { GROUPS, askError, groupsOnFile, itemsForGroups, itemsOnFile, memberKind, normaliseItems, type AskMember } from "@/lib/consentRules";

type M = AskMember & { id: string; name: string | null; relation?: string | null } & SharingMember;
const today = () => new Date().toISOString().slice(0, 10);

// Optional: a photo or PDF of the signed sheet. NOT required: the signed paper kept by the society is the record. It is only a convenience copy (uses storage space).
function SheetPhotos({ flat, refText }: { flat: string; refText: string }) {
  const [files, setFiles] = useState<StoredFile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const folder = `consentforms/${flat}`;
  const load = async () => { try { setFiles(await listFiles(folder)); } catch { setFiles([]); } };
  useEffect(() => { setFiles(null); setErr(""); load(); /* eslint-disable-next-line */ }, [flat]);
  async function add(file: File | undefined) {
    if (!file) return;
    setErr(""); setBusy(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const base = (refText.trim() || "sheet").replace(/[^a-zA-Z0-9-]/g, "_").slice(0, 40);
      await uploadFile(new File([file], `${base}.${ext}`, { type: file.type }), folder);
      await load();
    } catch (e: any) { setErr(e.message || "Could not save the file."); }
    setBusy(false);
  }
  async function remove(f: StoredFile) { if (!confirm("Remove this photo? The signed paper and the recorded consent are not affected.")) return; try { await deleteFile({ url: f.url, key: f.key }); await load(); } catch (e: any) { setErr(e.message); } }
  return (
    <div className="border border-dashed border-[var(--border)] p-3 space-y-2 min-w-0">
      <div className="mono text-[10px] tracking-[0.14em] font-bold">SIGNED SHEET PHOTO (OPTIONAL)</div>
      <p className="text-[12px] opacity-80">Not required. The signed paper kept by the society is the record, and this app does not need a copy. Add a photo or PDF (up to 4 MB) only if the committee wants a spare copy: it uses storage space. Only committee logins can open it.</p>
      {(files || []).map((f) => (
        <div key={f.key} className="flex items-center gap-2 text-[13px] min-h-[44px] min-w-0">
          <FileLink file={f.url || f.key} className="underline break-all min-w-0">{f.name}</FileLink><span className="opacity-60 shrink-0">{fmtSize(f.size)}</span>
          <button onClick={() => remove(f)} className="text-red-600 ml-auto px-2 min-h-[44px]">✕</button>
        </div>
      ))}
      <label className="btn-line mono text-[11px] px-4 min-h-[44px] inline-flex items-center cursor-pointer">{busy ? "SAVING…" : "ADD PHOTO OR PDF"}
        <input type="file" accept="image/*,application/pdf" className="hidden" disabled={busy} onChange={(e) => { add(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {err && <div role="alert" className="text-red-700 text-[12px]">{err}</div>}
    </div>
  );
}

export default function PaperConsentPanel() {
  const [printed, setPrinted] = useState<string[]>([]);
  const [again, setAgain] = useState<string[]>([]);   // people already recorded who the committee deliberately records once more
  const [flat, setFlat] = useState("");
  const [members, setMembers] = useState<M[] | null>(null);
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function find(keepMsg = false) {
    if (!keepMsg) { setMsg(null); setMembers(null); }
    setRows({}); setAgain([]);
    const f = flat.replace(/[\s-]+/g, "").toUpperCase();
    if (!f) { setMsg({ ok: false, text: "Type the flat number, for example A101." }); return; }
    const { data, error } = await supabase.from("members").select("id, name, relation, is_head, dob, age, mobile, occupation, business_name, office_address, office_phone, share_name, share_mobile, share_birthday, share_business, sharing_basis").eq("flat_id", f).order("name");
    if (error) { setMsg({ ok: false, text: error.message }); return; }
    setMembers((data as M[]) || []);
    setPrinted(printedRefs(f)); setRef((cur) => cur || printedRefs(f).slice(-1)[0] || "");   // sheet 1 of the latest print comes ready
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
    const done: string[] = [], skipped: string[] = []; let failed = "";
    for (const m of signedPeople) {   // one call per person; the database checks each one and writes its own record
      const { error } = await supabase.rpc("record_paper_consent", { p_member: m.id, p_items: normaliseItems(itemsForGroups(rowOf(m.id).groups, itemsOnFile(m))), p_form_ref: ref.trim(), p_form_date: date, p_language: "en" });
      if (error && /was already recorded for this person/.test(error.message)) { skipped.push(m.name || "(no name)"); continue; }   // this sheet is already on file for this person: leave them, carry on with the others
      if (error) { failed = `${m.name || "A person"}: ${error.message}`; break; }
      done.push(m.name || "(no name)");
    }
    setBusy(false);
    const skipText = skipped.length ? ` Already on file for this sheet, left as they were: ${skipped.join(", ")}.` : "";
    if (failed) setMsg({ ok: false, text: `${done.length ? `Recorded: ${done.join(", ")}. ` : ""}${skipText.trim() ? skipText.trim() + " " : ""}Stopped at ${failed} The people after that were not recorded; fix this and record them again.` });
    else if (done.length === 0) setMsg({ ok: false, text: `Nothing new was recorded.${skipText} If this is a new sheet, enter its own reference.` });
    else setMsg({ ok: true, text: `Recorded on the paper form ${ref.trim()}: ${done.join(", ")}.${skipText} Keep the signed paper safe.` });
    setRows({}); if (!failed) setRef(""); find(true);
  }

  return (
    <div className="space-y-3 min-w-0">
      <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mono text-[10px] tracking-[0.14em] font-bold">PAPER CONSENT</div>
        <p className="text-[13px] opacity-80 mt-1">For adults who signed a paper form instead of using a link. Tick everyone who signed the sheet in your hands and record them together, with the sheet's reference. Record only a form you have in your hands, signed by that person. Only the Chairman, Secretary or society owner can save it. Children under 18 are decided by a parent in the flat's own login.</p>
        <div className="flex gap-2 mt-3">
          <input className="field max-w-[160px]" placeholder="Flat (A101)" value={flat} onChange={(e) => setFlat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
          <button onClick={() => find()} className="btn-line mono text-[11px] px-4 min-h-[44px]">FIND</button>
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
              const done = can && describeSharing(m) !== "Private" && (m.sharing_basis === "adult_paper" || m.sharing_basis === "adult_agreed") && !again.includes(m.id);
              return (
                <div key={m.id} className={`border border-[var(--border)] p-2 min-w-0 ${can ? "" : "opacity-50"}`}>
                  <label className="flex items-start gap-2 min-h-[44px]">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" disabled={!can || done} checked={can && !done && r.signed} onChange={(e) => { setMsg(null); setRow(m.id, { signed: e.target.checked }); }} />
                    <span className="min-w-0"><b className="break-words">{m.name || "(no name)"}</b>{m.relation ? ` • ${m.relation}` : ""}
                      <span className="block mono text-[10px] opacity-70">{kind === "head" ? "Head of family: switches own details on from the flat's login" : kind === "minor" ? "Under 18: a parent decides" : kind === "unknown" ? "Add date of birth or age first" : "Adult: tick if this person signed the form"}</span>
                      {done && <button type="button" onClick={() => setAgain((c) => [...c, m.id])} className="btn-line mono text-[11px] px-3 mt-1 min-h-[44px]">RECORD AGAIN WITH A NEW SHEET</button>}
                      {can && <span className={`block mono text-[10px] mt-0.5 ${describeSharing(m) === "Private" ? "opacity-60" : "font-bold text-green-800"}`}>Now: {describeSharing(m)}{describeSharing(m) !== "Private" && m.sharing_basis ? ` • ${(BASIS_LABEL[m.sharing_basis as Basis] || m.sharing_basis).toLowerCase()}` : ""}</span>}</span>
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
                <input className="field mt-0.5 w-full" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} />
                {printed.length > 0 && <span className="flex flex-wrap gap-2 mt-1">{printed.map((r) => <button type="button" key={r} onClick={() => setRef(r)} className={`btn-line mono text-[11px] px-3 min-h-[44px] ${ref === r ? "font-bold" : ""}`}>{r}</button>)}</span>}
                <span className="block text-[11px] opacity-70 mt-1">{printed.length > 0 ? "Sheets printed from this browser. Make sure it is the reference written on the paper in your hands." : "Copy it from the bottom of the paper. It is only remembered automatically when the form was printed from this browser."}</span></label>
              <label className="block"><span className="mono text-[10px] opacity-60">DATE SIGNED</span>
                <input type="date" className="field mt-0.5" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <button disabled={busy} onClick={record} className="btn-navy px-4 py-2 min-h-[44px] mono text-[11px]">{busy ? "SAVING…" : `RECORD ${signedPeople.length} SIGNED ${signedPeople.length === 1 ? "FORM" : "FORMS"}`}</button>
            </>
          )}
        </div>
      )}
      {members && members.length > 0 && <SheetPhotos flat={flat.replace(/[\s-]+/g, "").toUpperCase()} refText={ref} />}
      {msg && <div className={`border p-2 mono text-[11px] break-words ${msg.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</div>}
    </div>
  );
}

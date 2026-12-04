"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { COMMITTEE_ROLES, SOCIETY, regYear, societyTitle } from "@/lib/society";
import { letterPrefixFallback, nextYearExample } from "@/lib/billingPrefix";
import { cleanImage, defaultStamp, docNo, type Settings, type Signatory } from "@/lib/billing";
import { STAMP_COLORS, normalizeDesign, type StampColor, type StampDesign } from "@/lib/stampDesign";
import { fadedBackground } from "@/lib/backgroundImage";
import { safeBackground } from "@/lib/printBackground";
import { hasBuildingBackground, wordFromPath } from "@/lib/societyWord";
import { backgroundSrc } from "@/lib/printBackground";
import { usePathname } from "next/navigation";
import { LATE_FEE_MODES, MAX_GRACE_DAYS, MAX_PERCENT, ruleOf, ruleWords } from "@/lib/lateFee";

export default function BillingSettings({ settings, signatories, email, onChanged }: { settings: Settings; signatories: Signatory[]; email: string; onChanged: () => void }) {
  const [s, setS] = useState<Settings>(settings);
  const [msg, setMsg] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [ns, setNs] = useState({ name: "", designation: "Secretary" }); const [nsImg, setNsImg] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Partial<Settings>>({}); // typed but not yet saved
  useEffect(() => setS({ ...settings, ...dirty }), [settings]); // keep unsaved typing when other parts reload
  const set = (k: keyof Settings, v: any) => { setS((x) => ({ ...x, [k]: v })); setDirty((d) => ({ ...d, [k]: v })); };

  async function save() {
    setBusy(true); setError(""); setMsg("");
    const n = (v: any) => Math.max(0, parseInt(String(v), 10) || 0);
    const upd: any = {
      bill_prefix: s.bill_prefix, bill_last_no: n(s.bill_last_no), other_prefix: s.other_prefix, other_last_no: n(s.other_last_no),
      rcpt_prefix: s.rcpt_prefix, rcpt_last_no: n(s.rcpt_last_no), num_digits: Math.min(8, Math.max(1, n(s.num_digits))), due_days: n(s.due_days),
      account_name: s.account_name || null, bank_name: s.bank_name || null, bank_branch: s.bank_branch || null, account_no: s.account_no || null,
      ifsc: (s.ifsc || "").toUpperCase() || null, upi_id: s.upi_id || null, cheque_payee: s.cheque_payee || null, pay_note: s.pay_note || null,
      bill_signer: s.bill_signer || null, rcpt_signer: s.rcpt_signer || null, updated_by: email, updated_at: new Date().toISOString(),
    };
    if ("rent_multiplier" in settings) {
      const m = Number(String(s.rent_multiplier ?? "").replace(",", "."));
      if (!(m >= 1 && m <= 5)) { setBusy(false); setError("RENTED FLAT MULTIPLIER must be a number from 1 to 5 (e.g. 1.5)."); return; }
      upd.rent_multiplier = m;
    }
    if ("letter_prefix" in settings) { upd.letter_prefix = s.letter_prefix || letterPrefixFallback(s.bill_prefix); upd.letter_last_no = n(s.letter_last_no); }
    if ("late_fee_mode" in settings) {
      const pct = Number(String(s.late_fee_percent ?? 0).replace(",", ".")), fx = Number(String(s.late_fee_fixed ?? 0).replace(",", ".")), gr = Math.floor(Number(s.late_fee_grace_days ?? 0));
      const mode = String(s.late_fee_mode || "off");
      if (!(pct >= 0 && pct <= MAX_PERCENT)) { setBusy(false); setError(`LATE FEE interest must be from 0 to ${MAX_PERCENT} per cent a month.`); return; }
      if (!(fx >= 0 && fx <= 1000000)) { setBusy(false); setError("LATE FEE fixed amount must be zero or more."); return; }
      if (!(gr >= 0 && gr <= MAX_GRACE_DAYS)) { setBusy(false); setError(`GRACE DAYS must be from 0 to ${MAX_GRACE_DAYS}.`); return; }
      upd.late_fee_mode = mode; upd.late_fee_percent = pct; upd.late_fee_fixed = fx; upd.late_fee_grace_days = gr;
    }
    // The last number must not be below a number already issued, or the next document would clash.
    const checks: [string, string, string, string, number][] = [
      ["bills", "bill_no", "Bill", upd.bill_prefix, upd.bill_last_no], ["bills", "bill_no", "Bill", upd.other_prefix, upd.other_last_no],
      ["payments", "receipt_no", "Receipt", upd.rcpt_prefix, upd.rcpt_last_no],
      ...("letter_prefix" in upd ? [["letters", "ref_no", "Letter", upd.letter_prefix, upd.letter_last_no] as [string, string, string, string, number]] : []),
    ];
    for (const [table, col, word, prefix, last] of checks) {
      const { data } = await supabase.from(table).select(col).like(col, `${prefix.replace(/[%_\\]/g, "\\$&")}%`);
      let max = 0, maxNo = "";
      for (const r of (data as any[]) || []) { const rest = String(r[col]).slice(prefix.length); if (/^\d+$/.test(rest) && +rest > max) { max = +rest; maxNo = r[col]; } }
      if (max > last) { setBusy(false); setError(`${word} ${maxNo} already exists, so LAST NO. USED for ${prefix} must be ${max} or more. To reuse lower numbers, delete the newer test ${word.toLowerCase()}s first (main admin).`); return; }
    }
    const { error } = await supabase.from("billing_settings").update(upd).eq("id", 1);
    setBusy(false);
    if (error) setError(error.message); else { setDirty({}); setMsg("Saved."); onChanged(); }
  }
  async function pickImage(file: File | undefined, then: (url: string) => void) {
    if (!file) return; setError("");
    try { then(await cleanImage(file)); } catch (e: any) { setError(e.message); }
  }
  async function saveStamp(url: string | null) {
    const { error } = await supabase.from("billing_settings").update({ stamp_image: url, updated_by: email, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) setError(error.message); else onChanged();
  }
  const pathname = usePathname();
  const shownBg = backgroundSrc(safeBackground(s.print_background), hasBuildingBackground(wordFromPath(pathname)));
  // Stamp designer: the choices are kept on their own (saved with SAVE STAMP DESIGN), not with the numbering form.
  const [design, setDesign] = useState<StampDesign>(() => normalizeDesign(settings.stamp_design));
  useEffect(() => setDesign(normalizeDesign(settings.stamp_design)), [settings.stamp_design]);
  const designDirty = JSON.stringify(design) !== JSON.stringify(normalizeDesign(settings.stamp_design));
  async function saveDesign() {
    setError("");
    const { error } = await supabase.from("billing_settings").update({ stamp_design: design, updated_by: email, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) setError(/stamp_design/.test(error.message) ? "The stamp designer needs one database step first (MT_20_STAMP_BACKGROUND.sql in Supabase)." : error.message); else { setMsg("Stamp design saved."); onChanged(); }
  }
  async function saveBackground(url: string | null) {
    setError("");
    const { error } = await supabase.from("billing_settings").update({ print_background: url, updated_by: email, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) setError(/print_background/.test(error.message) ? "The paper background needs one database step first (MT_20_STAMP_BACKGROUND.sql in Supabase)." : error.message); else { setMsg(url ? "Background saved. It prints faintly behind bills, receipts and letters." : "Background removed."); onChanged(); }
  }
  async function addSignatory() {
    if (!ns.name.trim()) { setError("Enter the signatory's name."); return; }
    const { error } = await supabase.from("signatories").insert([{ name: ns.name.trim(), designation: ns.designation, signature_image: nsImg, created_by: email }]);
    if (error) { setError(error.message); return; }
    setNs({ name: "", designation: "Secretary" }); setNsImg(null); onChanged();
  }
  async function updSignatory(id: string, upd: any) {
    const { error } = await supabase.from("signatories").update(upd).eq("id", id);
    if (error) setError(error.message); else onChanged();
  }

  const F = ({ k, l, w = "", ph = "" }: { k: keyof Settings; l: string; w?: string; ph?: string }) => (
    <label className={`text-[10px] opacity-80 ${w}`}>{l}<input className="field mt-1" placeholder={ph} value={(s[k] as any) ?? ""} onChange={(e) => set(k, e.target.value)} /></label>
  );
  const series = (title: string, p: keyof Settings, n: keyof Settings) => (
    <div className="border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="text-[10px] font-bold tracking-[0.14em]">{title}</div>
      <div className="grid grid-cols-[1fr_110px] gap-2 mt-2">
        <label className="text-[10px] opacity-80">PREFIX<input className="field mt-1" value={(s[p] as any) || ""} onChange={(e) => set(p, e.target.value)} /></label>
        <label className="text-[10px] opacity-80">LAST NO. USED<input className="field mt-1 text-right" inputMode="numeric" value={(s[n] as any) ?? 0} onChange={(e) => set(n, e.target.value.replace(/\D/g, ""))} /></label>
      </div>
      <div className="text-[11px] mt-2">Next number: <b className="text-[var(--navy)]">{docNo(String(s[p] || ""), (parseInt(String(s[n]), 10) || 0) + 1, Number(s.num_digits) || 4)}</b></div>
    </div>
  );

  return (
    <div className="space-y-4 mono text-[11px]">
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-3">{error}</div>}
      <div className="bg-[var(--surface)] border border-[var(--border)] p-5">
        <div className="serif text-[18px] font-bold">Numbering</div>
        <div className="opacity-60 mt-0.5">Enter the last number already used on paper. The app continues from the next one. Change the prefix at the start of each financial year (e.g. {nextYearExample(s.bill_prefix)}).</div>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3 mt-3">
          {series("MAINTENANCE BILLS", "bill_prefix", "bill_last_no")}
          {series("OTHER (ONE-OFF) BILLS", "other_prefix", "other_last_no")}
          {series("RECEIPTS", "rcpt_prefix", "rcpt_last_no")}
          {"letter_prefix" in settings && series("LETTERS", "letter_prefix", "letter_last_no")}
        </div>
        <div className="flex flex-wrap gap-3 mt-3">
          <label className="text-[10px] opacity-80">DIGITS IN NUMBER<input className="field mt-1 !w-[90px]" inputMode="numeric" value={s.num_digits} onChange={(e) => set("num_digits", e.target.value.replace(/\D/g, ""))} /></label>
          <label className="text-[10px] opacity-80">RENTED FLAT MULTIPLIER{"rent_multiplier" in settings
            ? <input className="field mt-1 !w-[90px]" inputMode="decimal" value={s.rent_multiplier ?? ""} onChange={(e) => set("rent_multiplier", e.target.value.replace(/[^\d.,]/g, ""))} />
            : <div className="mt-1 opacity-70">1.5 (run BILLING_ANNUAL.sql to change)</div>} <span className="opacity-70">× standard maintenance</span></label>
          <label className="text-[10px] opacity-80">DUE DATE = BILL DATE +<input className="field mt-1 !w-[90px]" inputMode="numeric" value={s.due_days} onChange={(e) => set("due_days", e.target.value.replace(/\D/g, ""))} /> days</label>
        </div>
      </div>

      {"late_fee_mode" in settings
        ? <div className="bg-[var(--surface)] border border-[var(--border)] p-5">
            <div className="serif text-[18px] font-bold">Late fee</div>
            <div className="opacity-60 mt-0.5">The app only PROPOSES a late fee in BILLING → LATE FEES; a committee login approves or waives each one. Only the owner's maintenance bills are charged. Check the rate against the society's bye-laws or the auditor: the app does not.</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
              <label className="block text-[10px] opacity-80 sm:col-span-2 lg:col-span-1">LATE FEE
                <select className="field mt-1" value={String(s.late_fee_mode || "off")} onChange={(e) => set("late_fee_mode", e.target.value)}>{LATE_FEE_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              <label className="block text-[10px] opacity-80">INTEREST % PER MONTH<input className="field mt-1" inputMode="decimal" disabled={!["percent", "both"].includes(String(s.late_fee_mode))} value={s.late_fee_percent ?? ""} onChange={(e) => set("late_fee_percent", e.target.value.replace(/[^\d.,]/g, ""))} /></label>
              <label className="block text-[10px] opacity-80">FIXED FEE ₹ (ONCE PER BILL)<input className="field mt-1" inputMode="decimal" disabled={!["fixed", "both"].includes(String(s.late_fee_mode))} value={s.late_fee_fixed ?? ""} onChange={(e) => set("late_fee_fixed", e.target.value.replace(/[^\d.,]/g, ""))} /></label>
              <label className="block text-[10px] opacity-80">GRACE DAYS AFTER DUE DATE<input className="field mt-1" inputMode="numeric" value={s.late_fee_grace_days ?? ""} onChange={(e) => set("late_fee_grace_days", e.target.value.replace(/\D/g, ""))} /></label>
            </div>
            <div className="mt-3 border border-[var(--border)] bg-[var(--bg)] p-3 text-[12px]"><b>In words:</b> {ruleWords(ruleOf({ late_fee_mode: s.late_fee_mode, late_fee_percent: String(s.late_fee_percent ?? "").replace(",", "."), late_fee_fixed: String(s.late_fee_fixed ?? "").replace(",", "."), late_fee_grace_days: s.late_fee_grace_days }))} Interest counts every month that has started, on the part of the bill still unpaid (simple, not compounding).</div>
          </div>
        : <div className="border border-dashed border-[var(--border)] p-4 opacity-70">Late fee needs its one-time database step (LATE_FEE.sql) to be run in Supabase.</div>}

      <div className="bg-[var(--surface)] border border-[var(--border)] p-5">
        <div className="serif text-[18px] font-bold">Society bank details</div>
        <div className="opacity-60 mt-0.5">Printed on every bill so members can pay by transfer.</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">
          {F({ k: "account_name", l: "ACCOUNT NAME", ph: societyTitle(), })}
          {F({ k: "bank_name", l: "BANK", ph: "e.g. Bank of Baroda", })}
          {F({ k: "bank_branch", l: "BRANCH", ph: "e.g. Main branch", })}
          {F({ k: "account_no", l: "ACCOUNT NO.", })}
          {F({ k: "ifsc", l: "IFSC", })}
          {F({ k: "upi_id", l: "UPI ID (optional)", })}
          {F({ k: "cheque_payee", l: "CHEQUE IN FAVOUR OF", ph: societyTitle(), w: "sm:col-span-2", })}
          {F({ k: "pay_note", l: "NOTE ON BILLS (optional)", ph: "Kindly pay by the due date…", w: "lg:col-span-3 sm:col-span-2", })}
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] p-5">
        <div className="serif text-[18px] font-bold">Authorised signatories</div>
        <div className="opacity-60 mt-0.5">Sign on plain white paper with dark ink, take a clear photo and upload it. The paper background is removed automatically.</div>
        <div className="mt-3 space-y-2">
          {signatories.map((g) => (
            <div key={g.id} className={`border border-[var(--border)] p-3 flex flex-wrap items-center gap-3 ${g.active ? "bg-white" : "bg-[var(--bg)] opacity-60"}`}>
              <div className="h-14 w-40 border border-dashed border-[var(--border)] grid place-items-center bg-white">{g.signature_image ? <img src={g.signature_image} alt="" className="max-h-12 max-w-[150px]" /> : <span className="opacity-40">no signature</span>}</div>
              <div className="flex-1 min-w-[150px]"><div className="serif text-[14px] font-bold">{g.name}</div><div className="opacity-70">{g.designation}{!g.active ? " • not active" : ""}</div></div>
              <label className="btn-line px-2.5 py-1 cursor-pointer">{g.signature_image ? "REPLACE SIGNATURE" : "UPLOAD SIGNATURE"}<input type="file" hidden accept="image/*" onChange={(e) => pickImage(e.target.files?.[0], (u) => updSignatory(g.id, { signature_image: u }))} /></label>
              <button onClick={() => updSignatory(g.id, { active: !g.active })} className="underline">{g.active ? "Make inactive" : "Make active"}</button>
            </div>
          ))}
          {signatories.length === 0 && <div className="opacity-60">No signatories yet.</div>}
        </div>
        <div className="mt-3 border border-[var(--gold)] bg-[var(--tint)] p-3 flex flex-wrap items-end gap-2">
          <label className="text-[10px] opacity-80">NAME<input className="field mt-1 !w-[200px]" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} /></label>
          <label className="text-[10px] opacity-80">DESIGNATION<select className="field mt-1 !w-[170px]" value={ns.designation} onChange={(e) => setNs({ ...ns, designation: e.target.value })}>{COMMITTEE_ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="btn-line px-3 py-2 cursor-pointer">{nsImg ? "✓ SIGNATURE READY" : "SIGNATURE PHOTO"}<input type="file" hidden accept="image/*" onChange={(e) => pickImage(e.target.files?.[0], setNsImg)} /></label>
          {nsImg && <img src={nsImg} alt="" className="h-10 border border-[var(--border)] bg-white" />}
          <button onClick={addSignatory} className="btn-navy px-4 py-2">+ ADD SIGNATORY</button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          {([["bill_signer", "BILLS SIGNED BY (DEFAULT)"], ["rcpt_signer", "RECEIPTS SIGNED BY (DEFAULT)"]] as const).map(([k, l]) => (
            <label key={k} className="text-[10px] opacity-80">{l}<select className="field mt-1" value={(s[k] as any) || ""} onChange={(e) => set(k, e.target.value || null)}>
              <option value="">— none (blank signature line) —</option>{signatories.filter((g) => g.active).map((g) => <option key={g.id} value={g.id}>{g.designation} – {g.name}</option>)}</select></label>
          ))}
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4 min-w-0">
        <div className="flex flex-wrap gap-5 items-center">
          <div className="h-32 w-32 grid place-items-center bg-white border border-[var(--border)] shrink-0"><img src={s.stamp_image || defaultStamp(design)} alt="Society stamp" className="max-h-28 max-w-28" /></div>
          <div className="flex-1 min-w-[220px]">
            <div className="serif text-[18px] font-bold">Society stamp</div>
            <div className="opacity-60 mt-0.5">{s.stamp_image ? "Using the uploaded stamp photo (it wins over the design below)." : "Using the design below, written from the society details (name, city, registration)."}</div>
            <div className="flex flex-wrap gap-2 mt-2">
              <label className="btn-line px-3 min-h-[44px] inline-flex items-center cursor-pointer">UPLOAD STAMP PHOTO<input type="file" hidden accept="image/*" onChange={(e) => pickImage(e.target.files?.[0], (u) => saveStamp(u))} /></label>
              {s.stamp_image && <button onClick={() => saveStamp(null)} className="underline min-h-[44px]">Use the designed stamp</button>}
            </div>
          </div>
        </div>
        <div className="border-t border-[var(--border)] pt-4 grid gap-4 md:grid-cols-2">
          <div>
            <div className="mono text-[10px] tracking-[0.1em] opacity-60 mb-1">COLOUR</div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(STAMP_COLORS) as StampColor[]).map((k) => (
                <button key={k} type="button" onClick={() => setDesign((d) => ({ ...d, color: k }))} aria-label={k} aria-pressed={design.color === k}
                  className={`h-11 w-11 rounded-full border-2 ${design.color === k ? "border-[var(--gold)] ring-2 ring-[var(--gold)]" : "border-[var(--border)]"}`} style={{ background: STAMP_COLORS[k] }} />
              ))}
            </div>
          </div>
          <label className="block text-[10px] opacity-80">MIDDLE OF THE STAMP
            <select className="field mt-1" value={design.centre} onChange={(e) => setDesign((d) => ({ ...d, centre: e.target.value as StampDesign["centre"] }))}>
              <option value="reg">Registration number{SOCIETY.reg ? ` (${SOCIETY.reg})` : " (none set yet: building name is used)"}</option>
              <option value="building">Building name{SOCIETY.building ? ` (${SOCIETY.building})` : " (none set)"}</option>
              <option value="logo" disabled={!SOCIETY.logo}>Society logo{SOCIETY.logo ? "" : " (add a logo in FLAT SETUP first)"}</option>
            </select></label>
          <label className="block text-[10px] opacity-80">TEXT ON THE TOP RING
            <select className="field mt-1" value={design.ring} onChange={(e) => setDesign((d) => ({ ...d, ring: e.target.value as StampDesign["ring"] }))}>
              <option value="full">Full name ({SOCIETY.full || "—"})</option><option value="short">Short name ({SOCIETY.name || "—"})</option></select></label>
          <div className="space-y-1">
            <label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" className="h-5 w-5" checked={design.city} onChange={(e) => setDesign((d) => ({ ...d, city: e.target.checked }))} /> City along the bottom{SOCIETY.city ? ` (${SOCIETY.city})` : " (none set)"}</label>
            <label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" className="h-5 w-5" checked={design.year} onChange={(e) => setDesign((d) => ({ ...d, year: e.target.checked }))} /> Founding year{regYear() ? ` (EST. ${regYear()})` : " (none set)"}</label>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={saveDesign} disabled={!designDirty} className="btn-navy px-5 min-h-[44px] tracking-[0.1em] disabled:opacity-40">SAVE STAMP DESIGN</button>
          {designDirty && <span className="text-amber-700 font-bold">Not saved yet: the picture shows your choices.</span>}
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] p-5 flex flex-wrap gap-5 items-center">
        <div className="h-32 w-24 grid place-items-center bg-white border border-[var(--border)] overflow-hidden shrink-0">
          {shownBg ? <img src={shownBg} alt="Paper background" className="h-full w-full object-contain" /> : <span className="opacity-50 text-center px-1">none</span>}
        </div>
        <div className="flex-1 min-w-[220px]">
          <div className="serif text-[18px] font-bold">Paper background</div>
          <div className="opacity-60 mt-0.5">A faint picture behind bills, receipts, letters and notices (for example the building). {safeBackground(s.print_background) ? "Your own picture is used." : shownBg ? "Using the building picture that came with this society's papers; upload your own to replace it." : "None yet: the papers print plain."} It can be switched off when printing, in the print window.</div>
          <div className="flex flex-wrap gap-2 mt-2">
            <label className="btn-line px-3 min-h-[44px] inline-flex items-center cursor-pointer">{safeBackground(s.print_background) ? "CHANGE PICTURE" : "UPLOAD PICTURE"}
              <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setError(""); try { await saveBackground(await fadedBackground(f)); } catch (er: any) { setError(er.message); } }} /></label>
            {safeBackground(s.print_background) && <button onClick={() => { if (confirm("Remove the background picture?")) saveBackground(null); }} className="underline min-h-[44px]">Remove</button>}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {Object.keys(dirty).length > 0 && <span className="text-amber-700 font-bold">Unsaved changes</span>}
        <button onClick={save} disabled={busy} className="btn-navy px-6 py-2.5 tracking-[0.1em]">{busy ? "SAVING…" : "SAVE SETTINGS"}</button>
        {msg && <span className="text-emerald-700 font-bold">{msg}</span>}
      </div>
    </div>
  );
}

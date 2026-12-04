"use client";
// BILLING → LATE FEES (4 Dec 2026). The app PROPOSES; a committee login approves (creates an ordinary one-off bill) or waives.
// Rules and maths: lib/lateFee.ts. Nothing is ever posted by itself.
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { label } from "@/lib/society";
import { addDays, dmy, inr, num, reserveNumbers, today, type Bill, type Payment, type Settings, type Signatory } from "@/lib/billing";
import { feeLineText, proposals, ruleActive, ruleOf, ruleWords, type FeeProposal } from "@/lib/lateFee";
import type { Ctx } from "../ctx";

const signerOf = (sg: Signatory[], id: string | null) => { const s = sg.find((x) => x.id === id); return { signer_id: s?.id || null, signer_name: s?.name || null, signer_designation: s?.designation || null }; };

export default function LateFees({ ctx, flats, bills, pays, settings, signatories, onDone, goSettings }: {
  ctx: Ctx; flats: any[]; bills: Bill[]; pays: Payment[]; settings: Settings; signatories: Signatory[]; onDone: () => Promise<void> | void; goSettings: () => void;
}) {
  const installed = "late_fee_mode" in settings;
  const rule = useMemo(() => ruleOf(settings), [settings]);
  const [asOn, setAsOn] = useState(today());
  const list = useMemo(() => (installed ? proposals(bills as any, pays as any, rule, asOn) : []), [installed, bills, pays, rule, asOn]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [done, setDone] = useState("");
  const [waiving, setWaiving] = useState<string | null>(null); const [reason, setReason] = useState("");
  const flatOf = (id: string) => flats.find((f) => f.id === id);
  const chosen = list.filter((p) => picked.has(p.billId));
  const total = chosen.reduce((n, p) => n + p.amount, 0);
  const allTotal = list.reduce((n, p) => n + p.amount, 0);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function approve() {
    if (!chosen.length) return;
    if (!confirm(`Approve ${chosen.length} late fee bill(s), total ₹${inr(total)}?\n\nEach becomes a one-off bill on the flat's ledger.`)) return;
    setBusy(true); setError(""); setDone("");
    try {
      const nos = await reserveNumbers("other", chosen.length);
      const rows = chosen.map((p, i) => {
        const f = flatOf(p.flatId);
        return {
          bill_no: nos[i], flat_id: p.flatId, kind: "other", bill_to: f?.owner_name || null, bill_date: today(), due_date: addDays(today(), settings.due_days || 30),
          lines: [{ description: feeLineText(p, rule), amount: p.amount }], amount: p.amount, ...signerOf(signatories, settings.bill_signer || null),
          late_fee_for: p.billId, late_fee_months: p.months, created_by: ctx.email,
        };
      });
      const { data, error } = await supabase.from("bills").insert(rows).select("bill_no");
      if (error) throw new Error(/bills_one_late_fee_per_month|duplicate/i.test(error.message) ? "One of these late fees was already approved by someone else. The list has been refreshed; please check it." : error.message);
      setDone(`✓ ${(data || []).length} late fee bill(s) created: ${(data || []).map((b: any) => b.bill_no).join(", ")}`); setPicked(new Set());
    } catch (e: any) { setError(e.message); }
    await onDone(); setBusy(false);
  }

  async function waive(p: FeeProposal) {
    if (!reason.trim()) { setError("Write a short reason for waiving."); return; }
    setBusy(true); setError(""); setDone("");
    try {
      const src = bills.find((b) => b.id === p.billId);
      const note = [src?.late_fee_waive_note, `${today()}: ₹${p.amount} waived by ${ctx.email} — ${reason.trim()}`].filter(Boolean).join("\n");
      const { error } = await supabase.from("bills").update({ late_fee_waived: num(src?.late_fee_waived) + p.amount, late_fee_waive_note: note }).eq("id", p.billId);
      if (error) throw error;
      setDone(`Waived ₹${inr(p.amount)} for ${label(flatOf(p.flatId) || { id: p.flatId })}.`); setWaiving(null); setReason(""); setPicked((s) => { const n = new Set(s); n.delete(p.billId); return n; });
    } catch (e: any) { setError(e.message); }
    await onDone(); setBusy(false);
  }

  if (!installed) return <div className="border border-dashed border-[var(--border)] p-6 mono text-[12px] opacity-80">Late fees need their one-time database step (LATE_FEE.sql) to be run in Supabase.</div>;

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 sm:p-5 mono text-[11px] space-y-3">
      <div className="serif text-[18px] font-bold">Late fees</div>
      <div className="border border-[var(--border)] bg-[var(--bg)] p-3 text-[12px]"><b>Rule now:</b> {ruleWords(rule)}{" "}
        <button onClick={goSettings} className="underline min-h-[44px] sm:min-h-0">Change in SETTINGS</button></div>
      {!ruleActive(rule) && <div className="border border-amber-300 bg-amber-50 text-amber-900 p-3">Late fee is switched off. Choose the rule in BILLING → SETTINGS → Late fee first; nothing is proposed until then.</div>}
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2.5">{error}</div>}
      {done && <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 font-bold p-2.5">{done}</div>}
      {ruleActive(rule) && (
        <>
          <div className="flex flex-wrap items-end gap-3 justify-between">
            <label className="text-[10px] opacity-80">AS ON<input type="date" className="field mt-1 !w-[160px]" value={asOn} onChange={(e) => setAsOn(e.target.value || today())} /></label>
            <div className="text-[12px]"><b>{list.length}</b> proposed • total <b>₹{inr(allTotal)}</b></div>
          </div>
          {list.length === 0 && <div className="border border-dashed border-[var(--border)] p-6 text-center opacity-70">No late fee to propose as on {dmy(asOn)}.</div>}
          <div className="space-y-2">
            {list.map((p) => { const f = flatOf(p.flatId); const open = waiving === p.billId; return (
              <div key={p.billId} className={`border rounded-[6px] p-3 ${picked.has(p.billId) ? "border-[var(--gold)] bg-[var(--tint-2)]" : "border-[var(--border)] bg-white"}`}>
                <div className="flex items-start gap-3">
                  <input type="checkbox" className="h-6 w-6 mt-1 shrink-0" aria-label={`Choose ${f ? label(f) : p.flatId}`} checked={picked.has(p.billId)} onChange={() => toggle(p.billId)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <b className="text-[14px]">{f ? label(f) : p.flatId}</b><b className="text-[15px] text-amber-700">₹{inr(p.amount)}</b>
                    </div>
                    <div className="truncate opacity-80">{f?.owner_name || "owner not recorded"}</div>
                    <div className="opacity-80 mt-1">Bill {p.billNo} • unpaid ₹{inr(p.unpaid)} • late since {dmy(p.startsOn)} • {p.months} month{p.months === 1 ? "" : "s"} started</div>
                    <div className="opacity-70">Interest ₹{inr(p.interest)} + fixed ₹{inr(p.fixed)} = ₹{inr(p.totalDue)}{p.alreadyCharged + p.alreadyWaived > 0 ? ` − already charged or waived ₹${inr(p.alreadyCharged + p.alreadyWaived)}` : ""}</div>
                  </div>
                </div>
                {open ? (
                  <div className="mt-2 space-y-2">
                    <input className="field" placeholder="Reason for waiving (kept on the bill)" value={reason} onChange={(e) => setReason(e.target.value)} />
                    <div className="flex gap-2"><button onClick={() => waive(p)} disabled={busy} className="btn-navy px-4 min-h-[44px]">CONFIRM WAIVER</button><button onClick={() => { setWaiving(null); setReason(""); }} className="underline min-h-[44px] px-2">Cancel</button></div>
                  </div>
                ) : <button onClick={() => { setWaiving(p.billId); setReason(""); setError(""); }} className="underline mt-1 min-h-[44px]">Waive this one…</button>}
              </div>); })}
          </div>
          {list.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 sticky bottom-0 bg-[var(--surface)] py-2">
              <div className="flex gap-3 text-[12px]"><button className="underline min-h-[44px]" onClick={() => setPicked(new Set(list.map((p) => p.billId)))}>Choose all</button><button className="underline min-h-[44px]" onClick={() => setPicked(new Set())}>Choose none</button></div>
              <button onClick={approve} disabled={busy || !chosen.length} className="btn-navy px-5 min-h-[44px] tracking-[0.08em] disabled:opacity-50">{busy ? "WORKING…" : `APPROVE ${chosen.length} • ₹${inr(total)}`}</button>
            </div>
          )}
        </>
      )}
      <div className="opacity-60">Only the owner's maintenance bills earn a late fee. A fee that is approved or waived is not proposed again; later months add only the new part. Approved fees are one-off bills: cancel one in the flat's ledger if it was a mistake.</div>
    </div>
  );
}

"use client";
// BILLING → DUES BANNER (5 Dec 2026). The committee decides who appears on the scrolling "pending maintenance" strip that members see.
//   1. Setting: on / off and how many days overdue (default 90). Changed by the Chairman, a Secretary or the society owner (the database checks).
//   2. Flats over the limit: the committee TICKS each flat that may show. Nothing shows until ticked; a flat that crosses the limit later is not shown until ticked.
//   3. Flats in dispute never show; marking a dispute removes the tick, and ending it does not bring the flat back by itself.
// Which flats are candidates: lib/duesBanner.ts (the same rules as the database function dues_banner() that members read). Nothing here sends anything.
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { label } from "@/lib/society";
import { dmy, inr, today, type Bill, type Payment, type Settings } from "@/lib/billing";
import { candidates, settingOf, MAX_DAYS } from "@/lib/duesBanner";
import DuesStrip, { useDuesBanner } from "../DuesStrip";
import type { Ctx } from "../ctx";

export default function DuesBannerPanel({ ctx, flats, bills, pays, settings, onDone }: {
  ctx: Ctx; flats: any[]; bills: Bill[]; pays: Payment[]; settings: Settings; onDone: () => Promise<void> | void;
}) {
  const set = settingOf(settings as any);
  const installed = set.installed && flats.length > 0 && "dues_banner_ok" in flats[0];
  const [days, setDays] = useState(String(set.days));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [done, setDone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  const [pick, setPick] = useState(""); const [pickNote, setPickNote] = useState("");
  const preview = useDuesBanner(false, null, refresh);
  const flatLabel = (id: string) => label(flats.find((f) => f.id === id) || ({ id, flat_no: id } as any));

  const limit = settingOf({ dues_banner_on: true, dues_banner_days: days }).days;
  const list = useMemo(() => (installed ? candidates(flats, bills as any, pays as any, set.days, today()) : []), [installed, flats, bills, pays, set.days]);
  const disputed = flats.filter((f) => f.dues_disputed === true);
  const ticked = flats.filter((f) => f.dues_banner_ok === true);
  const tickedHidden = ticked.filter((f) => !list.some((c) => c.flatId === f.id)).length;
  const showing = list.filter((c) => c.shows).length;

  async function run(what: () => PromiseLike<{ error: any }>, ok: string) {
    setBusy(true); setError(""); setDone("");
    try { const { error } = await what(); if (error) throw error; setDone(ok); await ctx.reloadFlats(); await onDone(); setRefresh((n) => n + 1); }
    catch (e: any) { setError(e.message || String(e)); }
    setBusy(false);
  }
  const saveSetting = (on: boolean) => {
    const n = Math.floor(Number(days));
    if (!(n >= 1 && n <= MAX_DAYS)) { setError(`Days must be between 1 and ${MAX_DAYS}.`); return Promise.resolve(); }
    return run(() => supabase.from("billing_settings").update({ dues_banner_on: on, dues_banner_days: n }).eq("id", 1), on ? `Banner is ON: flats overdue by more than ${n} days that you tick will show.` : "Banner is OFF.");
  };
  const tick = (ids: string[], v: boolean) => run(async () => {
    for (const id of ids) { const { error } = await supabase.from("flats").update({ dues_banner_ok: v }).eq("id", id); if (error) return { error }; }
    return { error: null };
  }, v ? `${ids.length} flat${ids.length === 1 ? "" : "s"} ticked: shown on the banner.` : `${ids.length} flat${ids.length === 1 ? "" : "s"} unticked.`);
  const markDispute = (id: string, text: string) => run(() => supabase.from("flats").update({ dues_disputed: true, dues_dispute_note: text.trim() || null }).eq("id", id), `Flat ${flatLabel(id)} marked as in dispute: it will not show.`)
    .then(() => { setNote(null); setPick(""); setPickNote(""); });
  const endDispute = (id: string) => confirm(`End the dispute for flat ${flatLabel(id)}?\n\nThe flat will NOT appear on the banner until you tick it again.`) ? run(() => supabase.from("flats").update({ dues_disputed: false }).eq("id", id), `Dispute ended for ${flatLabel(id)}. Tick it again if it should show.`) : Promise.resolve();

  if (!installed) return <div className="border border-dashed border-[var(--border)] p-8 text-center mono text-[12px] opacity-70">The dues banner needs its one-time database step (DUES_BANNER.sql) to be run in Supabase.</div>;

  return (
    <div className="space-y-4 min-w-0">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 space-y-3 mono text-[12px]">
        <div className="text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">DUES BANNER • SETTING</div>
        <div className="opacity-80 leading-relaxed">A scrolling strip on the home screen and in the login banner showing flat, owner and the maintenance pending. Only flats you tick below show. Only the owner&apos;s maintenance bills count (not one-off bills or late fees).</div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-[10px] font-bold tracking-[0.1em]">SHOW FLATS OVERDUE BY MORE THAN (DAYS)
            <input className="field !w-[120px] mt-1 block" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 4))} /></label>
          <button disabled={busy} onClick={() => saveSetting(set.on)} className="btn-line px-4 min-h-[44px] text-[12px] tracking-[0.06em] font-bold">SAVE DAYS</button>
          <button disabled={busy} onClick={() => saveSetting(!set.on)} className={`px-4 min-h-[44px] text-[12px] tracking-[0.06em] font-bold ${set.on ? "bg-red-700 text-white" : "btn-navy"}`}>{set.on ? "TURN BANNER OFF" : "TURN BANNER ON"}</button>
          <span className={`px-2 py-1 font-bold ${set.on ? "bg-emerald-100 text-emerald-800" : "bg-[var(--bg-soft)]"}`}>{set.on ? `ON • more than ${set.days} days` : "OFF"}</span>
        </div>
        <div className="opacity-60">Setting and ticks can be changed by the Chairman, a Secretary or the society owner. Check your bye-laws or an AGM / committee resolution before showing names.</div>
      </div>

      {(error || done) && <div className={`border p-3 mono text-[12px] ${error ? "border-red-300 bg-red-50 text-red-700" : "border-emerald-300 bg-emerald-50 text-emerald-800"}`}>{error || done}</div>}

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 space-y-3 mono text-[12px]">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <div className="text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">FLATS OVER {set.days} DAYS • TICK THE ONES TO SHOW</div>
            <div className="opacity-70 mt-0.5">{list.length} flat{list.length === 1 ? "" : "s"} over the limit • {showing} ticked{tickedHidden ? ` • ${tickedHidden} more ticked but under the limit now (not shown)` : ""}</div>
          </div>
          {list.length > 0 && <div className="flex gap-2">
            <button disabled={busy} onClick={() => tick(list.filter((c) => !c.disputed && !c.ticked).map((c) => c.flatId), true)} className="btn-line px-3 min-h-[44px] text-[11px] font-bold">TICK ALL</button>
            <button disabled={busy} onClick={() => tick(list.filter((c) => c.ticked).map((c) => c.flatId), false)} className="btn-line px-3 min-h-[44px] text-[11px] font-bold">UNTICK ALL</button>
          </div>}
        </div>
        {list.length === 0 && <div className="border border-dashed border-[var(--border)] p-5 text-center opacity-70">No flat has maintenance overdue by more than {set.days} days.</div>}
        <div className="grid gap-2">
          {list.map((c) => (
            <div key={c.flatId} className={`min-w-0 border p-3 ${c.disputed ? "bg-amber-50 border-amber-300" : c.ticked ? "bg-[var(--tint-2)] border-[var(--gold)]" : "border-[var(--border)]"}`}>
              <div className="flex items-start gap-3">
                <input type="checkbox" className="h-6 w-6 mt-1 shrink-0" checked={c.ticked} disabled={busy || c.disputed} onChange={(e) => tick([c.flatId], e.target.checked)} aria-label={`Show flat ${flatLabel(c.flatId)}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"><b className="text-[14px]">{flatLabel(c.flatId)}</b><span className="break-words">{c.owner || "—"}</span></div>
                  <div className="opacity-75 mt-0.5">₹{inr(c.due)} pending • oldest due {dmy(c.oldest)} • <b className="text-red-700">{c.days} days</b></div>
                  {c.disputed && <div className="text-amber-800 font-bold mt-1">IN DISPUTE: not shown</div>}
                </div>
                {!c.disputed && <button disabled={busy} onClick={() => setNote({ id: c.flatId, text: "" })} className="btn-line px-3 min-h-[44px] text-[11px] font-bold shrink-0">IN DISPUTE</button>}
              </div>
              {note?.id === c.flatId && (
                <div className="mt-2 flex flex-wrap gap-2 items-center">
                  <input className="field flex-1 min-w-[180px]" placeholder="Short note (optional), e.g. cheque dispute, AGM matter" value={note.text} onChange={(e) => setNote({ id: c.flatId, text: e.target.value })} />
                  <button disabled={busy} onClick={() => markDispute(c.flatId, note.text)} className="btn-navy px-4 min-h-[44px] text-[11px] font-bold">MARK IN DISPUTE</button>
                  <button onClick={() => setNote(null)} className="btn-line px-3 min-h-[44px] text-[11px]">CANCEL</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 space-y-3 mono text-[12px]">
        <div className="text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">FLATS WITH DUES IN DISPUTE • NEVER SHOWN</div>
        {disputed.length === 0 && <div className="opacity-60">None.</div>}
        <div className="grid gap-2">
          {disputed.map((f) => (
            <div key={f.id} className="min-w-0 border border-amber-300 bg-amber-50 p-3 flex items-start gap-3">
              <div className="min-w-0 flex-1"><b>{label(f)}</b> <span className="break-words">{f.owner_name || ""}</span>
                {f.dues_dispute_note && <div className="opacity-75 break-words">{f.dues_dispute_note}</div>}
                {f.dues_dispute_at && <div className="opacity-60">since {dmy(String(f.dues_dispute_at).slice(0, 10))}</div>}</div>
              <button disabled={busy} onClick={() => endDispute(f.id)} className="btn-line px-3 min-h-[44px] text-[11px] font-bold shrink-0">END DISPUTE</button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 items-end pt-1">
          <label className="text-[10px] font-bold tracking-[0.1em]">MARK ANOTHER FLAT
            <select className="field !w-[140px] mt-1 block" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose flat</option>{flats.filter((f) => !f.dues_disputed).map((f) => <option key={f.id} value={f.id}>{label(f)}</option>)}</select></label>
          <input className="field flex-1 min-w-[180px]" placeholder="Short note (optional)" value={pickNote} onChange={(e) => setPickNote(e.target.value)} />
          <button disabled={busy || !pick} onClick={() => markDispute(pick, pickNote)} className="btn-navy px-4 min-h-[44px] text-[11px] font-bold">MARK IN DISPUTE</button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="mono text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">WHAT MEMBERS SEE NOW</div>
        {preview.length ? <DuesStrip rows={preview} flatLabel={flatLabel} isTenant={false} />
          : <div className="border border-dashed border-[var(--border)] p-4 mono text-[12px] opacity-70">{set.on ? "Nothing yet: no ticked flat is over the limit." : "Nothing: the banner is off."}</div>}
        <div className="mono text-[11px] opacity-60">Tenant logins see only their own flat&apos;s line. Members who have not accepted the legal documents see nothing.</div>
      </div>
    </div>
  );
}

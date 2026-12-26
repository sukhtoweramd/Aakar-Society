"use client";
// Dues banner strip (5 Dec 2026): a slow scrolling line of flats whose maintenance is overdue (flat, name, amount), on the home screen of every login.
// The list comes from the database function dues_banner() (DUES_BANNER.sql): only flats the committee ticked, not in dispute, over the society's limit.
// A tenant login gets only its own flat's line. The strip hides itself when there is nothing to show, the banner is off, or the function is not installed.
// Tap the strip to open the whole list as a table. Rules and words: lib/duesBanner.ts.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { forViewer, lineText, type StripRow } from "@/lib/duesBanner";

/** The strip's rows for this login; null until read (or when nothing can be shown). Any error counts as "nothing to show". */
export function useDuesBanner(isTenant: boolean, tenantFlat: string | null, refresh = 0): StripRow[] {
  const [rows, setRows] = useState<StripRow[]>([]);
  useEffect(() => {
    let live = true;
    supabase.rpc("dues_banner").then(({ data, error }) => {
      if (!live || error || !Array.isArray(data)) return;
      setRows(forViewer(data as StripRow[], { isTenant, tenantFlat }));
    });
    return () => { live = false; };
  }, [isTenant, tenantFlat, refresh]);
  return rows;
}

const inr = (n: number | string) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function DuesStrip({ rows, flatLabel, isTenant }: { rows: StripRow[]; flatLabel: (id: string) => string; isTenant: boolean }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  const lines = rows.map((r) => lineText(r, flatLabel));
  const items = (dup: boolean) => lines.map((t, k) => (
    <span key={(dup ? "d" : "a") + k} className="px-5 font-bold" aria-hidden={dup || undefined}>{t}<span className="px-5 text-[var(--gold)]">◆</span></span>
  ));
  return (
    <section aria-label="Pending maintenance" className="dues-strip soft-strip border border-[var(--border)] bg-[var(--surface)] min-w-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="w-full min-h-[44px] flex items-stretch text-left bg-[var(--navy)] text-white">
        <span className="shrink-0 bg-[var(--gold)] text-black mono text-[10px] font-bold tracking-[0.12em] px-2.5 flex items-center">PENDING MAINTENANCE</span>
        <span className="min-w-0 flex-1 overflow-hidden flex items-center mono text-[12px]">
          <span className="dues-track" style={{ ["--dues-secs" as any]: `${Math.max(24, rows.length * 7)}s` }}>
            {items(false)}<span className="dues-dup inline-flex">{items(true)}</span>
          </span>
        </span>
        <span className="shrink-0 px-2.5 flex items-center mono text-[10px] font-bold tracking-[0.1em] text-[var(--gold)]">{open ? "HIDE ▴" : "LIST ▾"}</span>
      </button>
      {open && (
        <div className="p-3 space-y-2 fade-in">
          <div className="mono text-[11px] opacity-75 leading-snug">
            Flats whose maintenance has been pending for a long time, as ticked by the committee. {isTenant ? "Your flat is on this list: please tell the owner." : "If you have already paid, or your dues are under discussion with the committee, please tell the committee."}
          </div>
          <div className="border border-[var(--border)] overflow-auto max-h-[320px]">
            <table className="w-full text-[12px]">
              <thead><tr className="bg-[var(--navy)] text-white text-left mono text-[10px]"><th className="px-2.5 py-2">FLAT</th><th className="px-2.5 py-2">OWNER</th><th className="px-2.5 py-2 text-right">PENDING ₹</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.flat_id} className="border-b border-[var(--border)]">
                  <td className="px-2.5 py-2 font-bold whitespace-nowrap">{flatLabel(r.flat_id)}</td>
                  <td className="px-2.5 py-2 min-w-0 break-words">{r.owner_name || "—"}</td>
                  <td className="px-2.5 py-2 text-right font-bold text-amber-700 whitespace-nowrap">{inr(r.due)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

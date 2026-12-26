"use client";
// Committee home: "what needs you" cards (5 Dec 2026). Counts come from usePending (passed in) plus two extras read here when the
// home opens: late fees waiting for approval and polls past their last day. Everything is read through the committee login's own
// client (database rules apply). A card only OPENS the right screen; nothing is changed from here. Rules and words: lib/needsMe.ts.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { today } from "@/lib/billing";
import { proposals, ruleActive, ruleOf } from "@/lib/lateFee";
import { needCards, needSummary, pollsPastLastDay, type NeedCard, type NeedExtra } from "@/lib/needsMe";
import { setViewHint } from "@/lib/viewHint";
import type { PendingParts } from "@/lib/pendingTotals";
import type { Tile } from "@/lib/phoneMenu";
import type { Tab } from "./ctx";

/** Late fees proposed and polls past their last day. Any failed read counts as 0 (the card simply does not show). */
function useExtras(): NeedExtra | null {
  const [x, setX] = useState<NeedExtra | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      let lateFees = 0, pollsToClose = 0;
      try {
        const { data: s, error } = await supabase.from("billing_settings").select("late_fee_mode,late_fee_percent,late_fee_fixed,late_fee_grace_days").eq("id", 1).maybeSingle();
        const rule = ruleOf(!error ? (s as any) : null);
        if (ruleActive(rule)) {
          const [b, p] = await Promise.all([
            supabase.from("bills").select("id,bill_no,flat_id,kind,status,amount,due_date,tenant_bill,late_fee_for,late_fee_months,late_fee_waived"),
            supabase.from("payments").select("bill_id,amount,status"),
          ]);
          if (!b.error && !p.error) lateFees = proposals((b.data as any[]) || [], (p.data as any[]) || [], rule, today()).length;
        }
      } catch { /* no late fee card */ }
      try {
        const { data, error } = await supabase.from("polls").select("status,closes_on").eq("status", "open");
        if (!error) pollsToClose = pollsPastLastDay((data as any[]) || [], today());
      } catch { /* no poll card */ }
      if (live) setX({ lateFees, pollsToClose });
    })();
    return () => { live = false; };
  }, []);
  return x;
}

export default function NeedsMe({ parts, onOpen }: { parts: PendingParts & { loaded?: boolean }; onOpen: (t: Tile) => void }) {
  const extra = useExtras();
  const ready = !!parts.loaded && extra !== null;
  const cards = needCards(parts, extra);
  const open = (c: NeedCard) => {
    if (c.view) setViewHint(c.tab, c.view);
    onOpen({ key: `need-${c.key}`, label: c.label, icon: "check", tab: c.tab as Tab });
  };
  return (
    <section aria-label="What needs you" className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="mono text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">NEEDS YOU</div>
        <div className="mono text-[11px] opacity-70">{ready ? needSummary(cards) : "Checking…"}</div>
      </div>
      {ready && cards.length === 0 && (
        <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 p-3 mono text-[12px] font-bold">Nothing is waiting for you right now.</div>
      )}
      {cards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {cards.map((c) => (
            <button key={c.key} type="button" onClick={() => open(c)}
              className={`soft-need soft-need-${c.tone} min-w-0 min-h-[64px] text-left bg-[var(--surface)] border border-[var(--border)] active:border-[var(--gold)] hover:border-[var(--gold)] flex items-center gap-3 px-3 py-2`}>
              <span className={`soft-count serif text-[28px] font-[800] leading-none w-[44px] shrink-0 text-center ${c.tone === "red" ? "text-red-700" : "text-amber-700"}`}>{c.count}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold leading-tight text-[var(--navy)]">{c.label}</span>
                <span className="block mono text-[11px] opacity-70 leading-snug">{c.hint}</span>
              </span>
              <span className="soft-act mono text-[11px] font-bold tracking-[0.06em] text-[var(--navy)] shrink-0">{c.action} →</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

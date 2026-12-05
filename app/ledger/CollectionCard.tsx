"use client";
// Committee home: collection so far = everything received against everything billed, to date (decided 5 Dec 2026). Same totals as the Billing header.
// Read through the committee's own client (database rules apply); any failed read hides the numbers. Only OPENS BILLING -> DUES. Maths: lib/collection.ts.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { collectionOf, type Collection } from "@/lib/collection";
import { setViewHint } from "@/lib/viewHint";
import type { Tile } from "@/lib/phoneMenu";

const inr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

/** All rows of a table, 1000 at a time (a read returns at most 1000 rows). */
async function readAll(table: string, cols: string): Promise<any[] | null> {
  const out: any[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await supabase.from(table).select(cols).range(from, from + 999);
    if (error) return null;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
  return out;
}

export default function CollectionCard({ onOpen }: { onOpen: (t: Tile) => void }) {
  const [c, setC] = useState<Collection | null | "none">(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [b, p] = await Promise.all([readAll("bills", "id,flat_id,status,amount,tenant_bill"), readAll("payments", "bill_id,status,amount")]);
        if (live) setC(b && p ? collectionOf(b as any, p as any) : "none");
      } catch { if (live) setC("none"); }
    })();
    return () => { live = false; };
  }, []);
  if (c === "none") return null;
  const open = () => { setViewHint("BILLING", "DUES"); onOpen({ key: "need-collection", label: "Collection", icon: "bill", tab: "BILLING" }); };
  return (
    <button type="button" onClick={open} className="min-w-0 w-full text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold)] p-4 space-y-2">
      <div className="mono text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)]">COLLECTION TO DATE</div>
      {c === null ? <div className="mono text-[12px] opacity-60">Checking…</div> : c.pct === null ? <div className="mono text-[12px] opacity-70">Nothing billed yet.</div> : (<>
        <div className="serif text-[34px] font-[800] leading-none text-[var(--navy)]">{c.pct}%</div>
        <div className="h-2 bg-[var(--bg-soft)] border border-[var(--border)]"><div className="h-full bg-[var(--gold)]" style={{ width: `${c.pct}%` }} /></div>
        <div className="mono text-[11px] opacity-80 leading-snug">₹{inr(c.received)} received of ₹{inr(c.billed)} billed • <b className="text-amber-700">₹{inr(c.due)} outstanding</b></div>
        <div className="mono text-[10px] opacity-55 leading-snug">All active bills to date (owners&apos; bills, late fees included). Opens the dues list.</div>
      </>)}
    </button>
  );
}

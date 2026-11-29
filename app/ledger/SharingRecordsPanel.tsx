"use client";
// ADMIN -> SHARING RECORDS (LG_03): who agreed to show what, and when. Read only; rows are the member_sharing_log table, read through the
// committee login's own client (society wall applies). Used to answer a third-party query about a person's details.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { logText, type SharingLogRow } from "@/lib/memberSharing";

const PAGE = 100;

export default function SharingRecordsPanel() {
  const [rows, setRows] = useState<SharingLogRow[] | null>(null);
  const [error, setError] = useState("");
  const [flat, setFlat] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let off = false;
    (async () => {
      let q = supabase.from("member_sharing_log").select("*").order("at", { ascending: false }).limit(limit);
      if (flat.trim()) q = q.ilike("flat_id", flat.trim());
      const { data, error } = await q;
      if (off) return;
      if (error) { setError(/member_sharing_log/.test(error.message) ? "Sharing records need one database step first (LG_03_MEMBER_SHARING.sql in Supabase)." : error.message); setRows([]); return; }
      setError(""); setRows((data as SharingLogRow[]) || []);
    })();
    return () => { off = true; };
  }, [flat, limit]);

  return (
    <div className="space-y-3 min-w-0">
      <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mono text-[10px] tracking-[0.14em] font-bold">SHARING RECORDS</div>
        <p className="text-[13px] opacity-80 mt-1">Every time a family member's details were switched on or off, who did it, and who had agreed. Records cannot be edited or deleted.</p>
        <input className="field mt-3 max-w-[220px]" placeholder="Flat (e.g. A101)" value={flat} onChange={(e) => { setFlat(e.target.value); setLimit(PAGE); }} />
      </div>
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2 mono text-[11px]">{error}</div>}
      {rows === null && <div className="mono text-[11px] opacity-60">Loading…</div>}
      {rows && rows.length === 0 && !error && <div className="mono text-[11px] opacity-60 border border-dashed border-[var(--border)] p-4">No records yet.</div>}
      <div className="space-y-2">
        {(rows || []).map((r) => (
          <div key={r.id} className="border border-[var(--border)] bg-[var(--bg)] p-3 min-w-0">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="serif text-[14px] font-bold break-words">{r.flat_id}{r.member_name ? ` • ${r.member_name}` : " • whole flat"}</span>
              <span className="mono text-[10px] opacity-60">{new Date(r.at).toLocaleString("en-IN")}</span>
            </div>
            <div className="mono text-[11px] mt-1 break-words">{logText(r)}</div>
            <div className="mono text-[10px] opacity-60 mt-0.5 break-all">by {r.changed_by_label || "server"}{r.changed_by_role ? ` (${r.changed_by_role})` : ""}</div>
          </div>
        ))}
      </div>
      {rows && rows.length >= limit && <button onClick={() => setLimit(limit + PAGE)} className="btn-line mono text-[11px] px-4 min-h-[44px]">SHOW MORE</button>}
    </div>
  );
}

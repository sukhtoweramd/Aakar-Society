"use client";
// Shared by the member POLLS tab and the committee POLLS view (4 Dec 2026): loading and result bars. Rules and words: lib/polls.ts.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { resultRows, turnoutText, type Poll, type PollOption, type Tally } from "@/lib/polls";

export type PollRow = { poll: Poll; options: PollOption[]; tally: Tally };

/** All polls this login may read (a flat login: open and closed; committee: also drafts), with choices and counts (the database decides what counts are shown). */
export function usePolls() {
  const [rows, setRows] = useState<PollRow[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const { data: polls, error: e } = await supabase.from("polls").select("*").order("created_at", { ascending: false });
    if (e) { if (/does not exist|schema cache|relation/i.test(e.message)) setMissing(true); else setError(e.message); setRows([]); return; }
    const ps = (polls as Poll[]) || [];
    const { data: opts } = ps.length ? await supabase.from("poll_options").select("*").in("poll_id", ps.map((p) => p.id)).order("sort_order") : { data: [] as PollOption[] };
    const tallies = await Promise.all(ps.map(async (p) => { const { data } = await supabase.rpc("poll_tally", { p_poll: p.id }); return (data as Tally) || null; }));
    setRows(ps.map((p, i) => ({ poll: p, options: ((opts as PollOption[]) || []).filter((o) => o.poll_id === p.id), tally: tallies[i] })));
    setError(""); setMissing(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { rows, missing, error, load };
}

export function ResultBars({ options, tally, mine }: { options: PollOption[]; tally: Tally; mine?: string | null }) {
  if (!tally || !tally.counts) return null;
  const rows = resultRows(options, tally.counts);
  return (
    <div className="space-y-2" role="list" aria-label="Poll results">
      {rows.map((r) => (
        <div key={r.id} role="listitem">
          <div className="flex justify-between gap-3 text-[13px]"><span className={r.leading ? "font-bold" : ""}>{r.label}{mine === r.id ? " ✓ your vote" : ""}</span><span className="shrink-0 font-bold">{r.votes} • {r.percent}%</span></div>
          <div className="h-3 rounded-full bg-[var(--tint)] overflow-hidden"><div className="h-3 rounded-full bg-[var(--gold)]" style={{ width: `${r.percent}%`, opacity: r.leading ? 1 : 0.6 }} /></div>
        </div>
      ))}
      <div className="opacity-70 text-[12px]">{turnoutText(tally.voted, tally.flats_total)}</div>
    </div>
  );
}

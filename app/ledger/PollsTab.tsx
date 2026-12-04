"use client";
// POLLS (member screen, 4 Dec 2026): a flat votes once and can change its vote until the poll closes; counts show after it closes.
// The committee sees counts any time. Tenants have no POLLS screen. The database decides everything (cast_poll_vote, poll_tally).
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { dmy, today } from "@/lib/billing";
import { POLL_NOTE, effectiveState } from "@/lib/polls";
import type { Ctx } from "./ctx";
import { ResultBars, usePolls, type PollRow } from "./PollsCommon";

export default function PollsTab({ ctx }: { ctx: Ctx }) {
  const { rows, missing, error, load } = usePolls();
  if (missing) return <div className="border border-dashed border-[var(--border)] p-6 mono text-[12px] opacity-80">Polls are not switched on yet.</div>;
  if (rows === null) return <div className="mono text-[12px] opacity-60 p-6">Loading polls…</div>;
  const shown = rows.filter((r) => r.poll.status !== "draft");
  return (
    <div className="space-y-3 fade-in">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 sm:p-5">
        <div className="serif text-[22px] font-bold">{ctx.isCommittee ? "Poll results" : "Polls"}</div>
        <div className="mono text-[11px] opacity-70 mt-1">{POLL_NOTE}</div>
        {!ctx.myFlat && <div className="mono text-[11px] text-amber-800 mt-2">Only a flat login votes{ctx.isCommittee ? "; you see the counts as a committee member" : ""}.</div>}
      </div>
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-3 mono text-[12px]">{error}</div>}
      {shown.length === 0 && <div className="border border-dashed border-[var(--border)] p-8 text-center mono text-[12px] opacity-70">No polls at the moment.</div>}
      {shown.map((r) => <PollCard key={r.poll.id} r={r} canVote={!!ctx.myFlat} reload={load} />)}
    </div>
  );
}

function PollCard({ r, canVote, reload }: { r: PollRow; canVote: boolean; reload: () => Promise<void> }) {
  const { poll, options, tally } = r;
  const state = effectiveState(poll, today());
  const mine = tally?.my_option || null;
  const [pick, setPick] = useState<string | null>(mine);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function vote() {
    if (!pick) return;
    setBusy(true); setErr(""); setMsg("");
    const { error } = await supabase.rpc("cast_poll_vote", { p_poll: poll.id, p_option: pick });
    if (error) setErr(error.message); else { setMsg(mine ? "Your vote is changed." : "Thank you, your vote is recorded."); await reload(); }
    setBusy(false);
  }
  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 sm:p-5 mono text-[12px] space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="serif text-[18px] font-bold min-w-0 break-words">{poll.title}</div>
        <span className={`text-[10px] font-bold tracking-[0.1em] px-2 py-1 rounded ${state === "open" ? "bg-emerald-50 text-emerald-800" : "bg-[var(--tint)] opacity-80"}`}>{state === "open" ? "OPEN" : "CLOSED"}</span>
      </div>
      {poll.description && <div className="opacity-80 whitespace-pre-wrap break-words">{poll.description}</div>}
      <div className="opacity-60">{state === "open" ? (poll.closes_on ? `Last day to vote: ${dmy(poll.closes_on)}` : "Open until the committee closes it") : `Closed${poll.closed_at ? ` on ${dmy(poll.closed_at.slice(0, 10))}` : poll.closes_on ? ` on ${dmy(poll.closes_on)}` : ""}`}</div>
      {state === "open" ? (
        <>
          <div className="space-y-2" role="radiogroup" aria-label={poll.title}>
            {options.map((o) => (
              <label key={o.id} className={`flex items-center gap-3 border rounded-[6px] px-3 min-h-[48px] cursor-pointer ${pick === o.id ? "border-[var(--gold)] bg-[var(--tint-2)]" : "border-[var(--border)] bg-white"} ${canVote ? "" : "opacity-60 cursor-not-allowed"}`}>
                <input type="radio" name={poll.id} className="h-5 w-5" disabled={!canVote} checked={pick === o.id} onChange={() => setPick(o.id)} />
                <span className="text-[14px] break-words min-w-0">{o.label}</span>
              </label>
            ))}
          </div>
          {canVote && <button onClick={vote} disabled={busy || !pick || pick === mine} className="btn-navy px-5 min-h-[44px] tracking-[0.08em] disabled:opacity-50">{busy ? "SAVING…" : mine ? "CHANGE MY VOTE" : "VOTE"}</button>}
          {mine && !msg && <div className="text-emerald-800 font-bold">✓ Your flat has voted. You can change it until the poll closes.</div>}
          {msg && <div className="text-emerald-800 font-bold">✓ {msg}</div>}
          {err && <div className="text-red-700">{err}</div>}
          {tally?.counts ? <div className="border-t border-[var(--border)] pt-3"><div className="text-[10px] font-bold tracking-[0.12em] mb-2">LIVE COUNTS (COMMITTEE ONLY)</div><ResultBars options={options} tally={tally} mine={mine} /></div>
            : <div className="opacity-60">Results are shown after the poll closes.</div>}
        </>
      ) : <ResultBars options={options} tally={tally} mine={mine} />}
    </div>
  );
}

"use client";
// COMMITTEE → POLLS (4 Dec 2026): write a poll (draft), open it, close it, delete it. Counts are visible to the committee any time.
// Choices and the question are fixed once a poll is open (the database enforces it). Who voted what is never shown, only counts and turnout.
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { dmy, today } from "@/lib/billing";
import { societyShort } from "@/lib/society";
import { MAX_OPTIONS, POLL_NOTE, draftProblems, effectiveState, openText } from "@/lib/polls";
import type { Ctx } from "./ctx";
import { ResultBars, usePolls, type PollRow } from "./PollsCommon";

export default function PollsPanel({ ctx }: { ctx: Ctx }) {
  const { rows, missing, error: loadError, load } = usePolls();
  const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [closesOn, setClosesOn] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [done, setDone] = useState("");
  if (missing) return <div className="border border-dashed border-[var(--border)] p-6 mono text-[12px] opacity-80">Polls need their one-time database step (POLLS.sql) to be run in Supabase.</div>;
  if (rows === null) return <div className="mono text-[12px] opacity-60 p-6">Loading polls…</div>;

  async function save() {
    const problems = draftProblems(title, description, options, closesOn, today());
    if (problems.length) { setError(problems.join(" ")); return; }
    setBusy(true); setError(""); setDone("");
    const { data: poll, error: e1 } = await supabase.from("polls").insert({ title: title.trim(), description: description.trim() || null, closes_on: closesOn || null, created_by: ctx.email }).select("id").single();
    if (e1 || !poll) { setError(e1?.message || "Could not save."); setBusy(false); return; }
    const labels = options.map((o) => o.trim()).filter(Boolean);
    const { error: e2 } = await supabase.from("poll_options").insert(labels.map((label, i) => ({ poll_id: poll.id, label, sort_order: i + 1 })));
    if (e2) { await supabase.from("polls").delete().eq("id", poll.id); setError(e2.message); setBusy(false); return; }
    setTitle(""); setDescription(""); setClosesOn(""); setOptions(["", ""]); setDone("Saved as a draft. Open it when you are ready for members to vote."); await load(); setBusy(false);
  }
  async function setStatus(p: PollRow, status: "open" | "closed") {
    if (!confirm(status === "open" ? "Open this poll for members to vote? The question and choices can no longer be changed." : "Close this poll now? Members will see the results and nobody can vote any more.")) return;
    setBusy(true); setError(""); setDone("");
    const { error: e } = await supabase.from("polls").update({ status }).eq("id", p.poll.id);
    if (e) setError(e.message); else setDone(status === "open" ? "The poll is open." : "The poll is closed; members now see the results.");
    await load(); setBusy(false);
  }
  async function remove(p: PollRow) {
    if (!confirm(`Delete "${p.poll.title}"${p.tally?.voted ? ` and its ${p.tally.voted} vote(s)` : ""}? This cannot be undone.`)) return;
    setBusy(true); setError("");
    const { error: e } = await supabase.from("polls").delete().eq("id", p.poll.id);
    if (e) setError(e.message);
    await load(); setBusy(false);
  }
  const setOpt = (i: number, v: string) => setOptions((o) => o.map((x, j) => (j === i ? v : x)));

  return (
    <div className="space-y-4">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 sm:p-5 mono text-[12px] space-y-3">
        <div className="serif text-[18px] font-bold">New poll</div>
        <div className="opacity-70">{POLL_NOTE} One vote per flat; a flat can change its vote until the poll closes. Members see the counts only after it closes. Tenants do not vote.</div>
        {(error || loadError) && <div className="border border-red-200 bg-red-50 text-red-700 p-2.5">{error || loadError}</div>}
        {done && <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 font-bold p-2.5">{done}</div>}
        <label className="block text-[10px] opacity-80">QUESTION<input className="field mt-1" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Which day for the Diwali get-together?" /></label>
        <label className="block text-[10px] opacity-80">EXPLANATION (OPTIONAL)<textarea className="field mt-1 min-h-[80px]" value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} /></label>
        <div className="space-y-2">
          <div className="text-[10px] opacity-80">CHOICES (2 TO {MAX_OPTIONS})</div>
          {options.map((o, i) => (
            <div key={i} className="flex gap-2"><input className="field flex-1" value={o} maxLength={200} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Choice ${i + 1}`} />
              {options.length > 2 && <button onClick={() => setOptions((x) => x.filter((_, j) => j !== i))} aria-label={`Remove choice ${i + 1}`} className="min-h-[44px] min-w-[44px] text-red-600">✕</button>}</div>
          ))}
          {options.length < MAX_OPTIONS && <button onClick={() => setOptions((o) => [...o, ""])} className="underline min-h-[44px]">+ add a choice</button>}
        </div>
        <label className="block text-[10px] opacity-80">LAST DAY TO VOTE (OPTIONAL)<input type="date" className="field mt-1 !w-[170px]" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} /></label>
        <button onClick={save} disabled={busy} className="btn-navy px-5 min-h-[44px] tracking-[0.08em] disabled:opacity-50">{busy ? "SAVING…" : "SAVE AS DRAFT"}</button>
      </div>

      {rows.length === 0 && <div className="border border-dashed border-[var(--border)] p-8 text-center mono text-[12px] opacity-70">No polls yet.</div>}
      {rows.map((r) => {
        const state = effectiveState(r.poll, today());
        return (
          <div key={r.poll.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-[4px] p-4 sm:p-5 mono text-[12px] space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="serif text-[18px] font-bold min-w-0 break-words">{r.poll.title}</div>
              <span className="text-[10px] font-bold tracking-[0.1em] px-2 py-1 rounded bg-[var(--tint)]">{state === "draft" ? "DRAFT" : state === "open" ? "OPEN" : "CLOSED"}</span>
            </div>
            {r.poll.description && <div className="opacity-80 whitespace-pre-wrap break-words">{r.poll.description}</div>}
            <div className="opacity-60">{state === "draft" ? "Not visible to members yet." : state === "open" ? (r.poll.closes_on ? `Open until ${dmy(r.poll.closes_on)}` : "Open until you close it") : "Closed: members see the results."}</div>
            {state === "draft" ? <ul className="list-disc pl-5 space-y-1">{r.options.map((o) => <li key={o.id}>{o.label}</li>)}</ul> : <ResultBars options={r.options} tally={r.tally} />}
            <div className="flex flex-wrap gap-2 items-center">
              {state === "draft" && <button onClick={() => setStatus(r, "open")} disabled={busy} className="btn-navy px-4 min-h-[44px]">OPEN POLL</button>}
              {state === "open" && <>
                <button onClick={() => setStatus(r, "closed")} disabled={busy} className="btn-navy px-4 min-h-[44px]">CLOSE NOW</button>
                <a target="_blank" rel="noopener noreferrer" className="btn-line px-4 min-h-[44px] inline-flex items-center" href={`https://wa.me/?text=${encodeURIComponent(openText(societyShort(), r.poll, dmy))}`}>📲 WhatsApp text</a></>}
              {state !== "open" && <button onClick={() => remove(r)} disabled={busy} className="underline text-red-700 min-h-[44px] px-2">Delete</button>}
              {state === "open" && r.poll.status === "open" && <span className="opacity-60">Close the poll first, then it can be deleted.</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

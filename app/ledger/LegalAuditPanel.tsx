"use client";
// ADMIN -> ACCEPTANCES (PR 6): who accepted which version of which legal document, and who still has to. Society owner only (the server checks).
// Read only. CSV is built here from the rows the server returned; reminder text is for the owner to paste into the society's own group.
import { useEffect, useState } from "react";
import { api } from "@/lib/ledgerClient";
import { societyShort, siteUrl, fileSlug } from "@/lib/society";
import { auditCsv, pendingFlats, reminderText, type Audit } from "@/lib/legalAudit";

const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
type Filter = "ALL" | "PENDING" | "DONE";

export default function LegalAuditPanel() {
  const [audit, setAudit] = useState<Audit | null>(null);
  const [error, setError] = useState("");
  const [notInstalled, setNotInstalled] = useState(false);
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let off = false;
    api("/api/legal-audit").then((j) => { if (off) return; setNotInstalled(!j.installed); setAudit(j.audit || null); }).catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, []);

  async function download() {
    try {
      const j = await api("/api/legal-audit?export=1");
      if (!j.audit) return;
      const blob = new Blob(["﻿" + auditCsv(j.audit)], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${fileSlug() || "Society"}_acceptances_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e: any) { setError(e.message); }
  }
  async function copyReminder() {
    if (!audit) return;
    const text = reminderText(societyShort(), siteUrl(), pendingFlats(audit));
    try { await navigator.clipboard.writeText(text); setMsg("Reminder text copied. Paste it into your society's group."); } catch { setMsg(text); }
  }

  const rows = (audit?.rows || []).filter((r) => filter === "ALL" || (filter === "PENDING" ? r.pending.length > 0 : r.due > 0 && !r.pending.length));

  return (
    <div className="space-y-3 min-w-0">
      <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mono text-[10px] tracking-[0.14em] font-bold">ACCEPTANCES</div>
        <p className="text-[13px] opacity-80 mt-1">Who has accepted which version of each legal document, and who still has to. Records cannot be edited or deleted. Only the main admin login sees this page.</p>
      </div>
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2 mono text-[11px] break-words">{error}</div>}
      {!audit && !error && <div className="mono text-[11px] opacity-60">Loading…</div>}
      {notInstalled && <div className="border border-dashed border-[var(--border)] p-4 mono text-[11px]">The legal tables are not installed on this database yet (LG_01 in Supabase).</div>}
      {audit && (
        <>
          {audit.docs.length === 0 && <div className="border border-dashed border-[var(--border)] p-4 mono text-[11px]">No document is published yet, so nothing is asked of anyone.</div>}
          <div className="grid gap-2 sm:grid-cols-2">
            {audit.docs.map((d) => (
              <div key={d.doc_key} className="border border-[var(--border)] bg-[var(--bg)] p-3 min-w-0">
                <div className="serif text-[14px] font-bold break-words">{d.title} <span className="mono text-[10px] opacity-60">version {d.version}</span></div>
                <div className="mono text-[11px] mt-1">{d.accepted} of {d.due} logins accepted</div>
                <div className="mono text-[10px] opacity-60">{d.required_at === "onboarding" ? "Society owner, once" : "Every login, once"}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(["PENDING", "DONE", "ALL"] as Filter[]).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={(filter === f ? "btn-navy" : "btn-line") + " mono text-[11px] px-4 min-h-[44px]"}>
                {f === "PENDING" ? `NOT YET (${audit.totals.pending})` : f === "DONE" ? `ACCEPTED (${audit.totals.complete})` : `ALL (${audit.totals.logins})`}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={download} className="btn-line mono text-[11px] px-4 min-h-[44px]">DOWNLOAD CSV</button>
            <button onClick={copyReminder} disabled={!audit.totals.pending} className="btn-line mono text-[11px] px-4 min-h-[44px] disabled:opacity-40">COPY REMINDER TEXT</button>
          </div>
          {msg && <div className="border border-[var(--border)] bg-[var(--tint)] p-2 mono text-[11px] break-words whitespace-pre-wrap">{msg}</div>}
          {rows.length === 0 && <div className="mono text-[11px] opacity-60 border border-dashed border-[var(--border)] p-4">{filter === "PENDING" ? "Everyone has accepted." : "Nothing to show."}</div>}
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="border border-[var(--border)] bg-[var(--bg)] p-3 min-w-0">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="serif text-[14px] font-bold break-words">{r.flat_id ? `${r.flat_id} • ` : ""}{r.role}</span>
                  <span className={"mono text-[10px] " + (r.pending.length ? "text-amber-700" : "opacity-60")}>{r.due === 0 ? "nothing due" : r.pending.length ? `${r.pending.length} to accept` : "accepted"}</span>
                </div>
                <div className="mono text-[10px] opacity-60 break-all">{r.login}</div>
                {r.pending.map((p) => <div key={p.doc_key} className="mono text-[11px] mt-1 break-words">Not yet: {p.title} v{p.version}{p.hadOlder ? " (accepted an older version)" : ""}</div>)}
                {r.done.map((d) => <div key={d.doc_key} className="mono text-[11px] mt-1 opacity-80 break-words">{d.title} v{d.version} • {when(d.accepted_at)}</div>)}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

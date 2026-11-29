"use client";
// First-login acceptance (PR 3): the Society Privacy Notice and Application Terms. LegalGate hides family / directory screens until the login has accepted
// (the database hides the same data too: legal_ok(), LG_04); LegalFullGate shows ONLY the accept page right after login, for every kind of login.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabaseClient";
import { LEGAL_DOCS, renderDoc } from "@/lib/legalDocs";
import { hasOnboarding, pendingDocs, type LegalStatusItem } from "@/lib/legalStatus";
import { societyTitle } from "@/lib/society";

/** null = not read yet; [] = nothing to accept (or the database step is not installed). */
export function useLegalPending() {
  const [items, setItems] = useState<LegalStatusItem[] | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_legal_status");
    setItems(error ? [] : pendingDocs(data));
  }, []);
  useEffect(() => { load(); }, [load]);
  return { items, reload: load };
}

function DocText({ item }: { item: LegalStatusItem }) {
  const doc = LEGAL_DOCS.find((d) => d.key === item.doc_key && d.version === item.version);
  if (!doc) return <div className="mono text-[11px] text-red-700">This document is not in this version of the app. Please reload the page.</div>;
  const d = renderDoc(doc, societyTitle());
  return (
    <details className="border border-[var(--border)] bg-[var(--surface)]">
      <summary className="p-3 cursor-pointer min-h-[44px] serif text-[15px]">{d.title} <span className="mono text-[10px] opacity-60">version {d.version}</span></summary>
      <div className="px-3 pb-3 space-y-2 max-h-[55vh] overflow-auto">
        <div className="mono text-[11px] opacity-70">{d.between}</div>
        {d.sections.map((s) => (
          <div key={s.title}>
            <div className="mono text-[12px] font-bold">{s.title}</div>
            {s.paras?.map((p, i) => <p key={i} className="mono text-[12px] opacity-85 mt-1 break-words">{p}</p>)}
            {s.bullets && <ul className="list-disc pl-5 mt-1 space-y-1">{s.bullets.map((b, i) => <li key={i} className="mono text-[12px] opacity-85 break-words">{b}</li>)}</ul>}
          </div>
        ))}
      </div>
    </details>
  );
}

export function AcceptPanel({ items, onDone }: { items: LegalStatusItem[]; onDone: () => void }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function accept() {
    setBusy(true); setError("");
    for (const i of items) {
      const { error: e } = await supabase.rpc("accept_legal_document", { p_doc_key: i.doc_key, p_version: i.version });
      if (e) { setError(e.message); setBusy(false); return; }
    }
    setBusy(false); onDone();
  }
  return (
    <div className="border border-[var(--gold)] bg-[var(--tint)] p-4 space-y-3 min-w-0">
      <div className="mono text-[10px] tracking-[0.14em] font-bold">PLEASE READ AND ACCEPT</div>
      <p className="text-[13px] opacity-80">Open each document and read it. Your acceptance is recorded with the date. It is asked once, and again only if a document changes.</p>
      {items.map((i) => <DocText key={`${i.doc_key}-${i.version}`} item={i} />)}
      <label className="flex items-start gap-2 min-h-[44px] mono text-[11px]">
        <input type="checkbox" className="mt-1" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>I have read the {items.map((i) => i.title).join(" and the ")} and I accept {items.length > 1 ? "them" : "it"}.{hasOnboarding(items) ? ` I accept the ${items.filter((i) => i.required_at === "onboarding").map((i) => i.title).join(" and the ")} on behalf of ${societyTitle()}, as its owner.` : ""}</span>
      </label>
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2 mono text-[11px]">{error}</div>}
      <button disabled={!ok || busy} onClick={accept} className="btn-navy px-5 py-2 min-h-[44px] tracking-[0.1em] disabled:opacity-50">{busy ? "SAVING…" : "ACCEPT"}</button>
    </div>
  );
}

/** Shows the screen only when nothing is waiting for this login; otherwise the accept panel in its place. */
export function LegalGate({ children }: { children: ReactNode }) {
  const { items, reload } = useLegalPending();
  if (items === null) return <div className="mono text-[11px] opacity-60 p-4">Loading…</div>;
  if (items.length === 0) return <>{children}</>;
  return (
    <div className="space-y-3">
      <div className="border border-[var(--border)] bg-[var(--bg)] p-4 mono text-[12px]">This screen shows other members&apos; details. Please accept the documents below first.</div>
      <AcceptPanel items={items} onDone={reload} />
    </div>
  );
}

/** Right after login (and after a forced password change): a login that still has something to accept sees ONLY this page, with LOG OUT.
 *  Accepting opens the normal app. If the status cannot be read the app opens (the database still hides other people's details). */
export function LegalFullGate({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const { items, reload } = useLegalPending();
  if (items === null) return <div className="min-h-screen grid place-items-center mono text-[12px] opacity-60">Loading ledger…</div>;
  if (items.length === 0) return <>{children}</>;
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] px-4 py-8">
      <div className="max-w-[820px] mx-auto space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="serif text-[22px] font-bold break-words">{societyTitle()}</div>
          <button onClick={onLogout} className="btn-line mono text-[11px] tracking-[0.1em] px-4 min-h-[44px]">LOG OUT</button>
        </div>
        <p className="text-[13px] opacity-80">Before you continue, please read and accept the documents below. This is asked once.{hasOnboarding(items) ? " As the society owner you are also asked to accept the agreement between the Society and the platform; until you do, logins cannot be created and GO LIVE is blocked." : ""}</p>
        <AcceptPanel items={items} onDone={reload} />
      </div>
    </div>
  );
}

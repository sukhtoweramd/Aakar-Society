"use client";
import { useEffect, useState } from "react";
import { consentClient } from "@/lib/consentClient";
import { itemsText } from "@/lib/consentRules";
import { GENERIC_PROBLEM } from "@/lib/consentCopy";

type View = { ok: boolean; society?: string; person?: string; state?: string; items?: string[]; decided_at?: string; withdrawn_at?: string | null; contact?: string | null };

export default function WithdrawConsent({ secret }: { secret: string | null }) {
  const [view, setView] = useState<View | null>(null);
  const [loading, setLoading] = useState(!!secret);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (!secret) return;
    let alive = true;
    (async () => {
      try {
        const { data, error } = await consentClient().rpc("consent_withdraw_view", { p_withdraw_secret: secret });
        if (alive) setView(!error && data && (data as any).ok ? (data as View) : { ok: false });
      } catch { if (alive) setView({ ok: false }); }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [secret]);

  async function stop() {
    if (!secret || busy) return;
    setBusy(true); setErr("");
    try {
      const { data, error } = await consentClient().rpc("consent_withdraw", { p_withdraw_secret: secret });
      if (error) setErr(error.message);
      else if (!(data as any)?.ok) setView({ ok: false });
      else setStopped(true);
    } catch { setErr("Could not send your request. Check the internet and try again."); }
    setBusy(false);
  }

  const wrap = "min-h-screen flex items-start justify-center p-4 bg-[var(--bg)]";
  const card = "w-full max-w-md bg-white rounded-xl border border-black/10 p-5 space-y-4 min-w-0";
  if (loading) return <main className={wrap}><div className={card}>Loading…</div></main>;
  if (!secret || !view?.ok) return <main className={wrap}><div className={card}><h1 className="text-lg font-semibold">This address cannot be used</h1><p>{GENERIC_PROBLEM}</p></div></main>;

  const already = stopped || view.state !== "agreed";
  return (
    <main className={wrap}><div className={card}>
      <p className="text-sm opacity-70">{view.society}</p>
      <h1 className="text-lg font-semibold">{view.person}</h1>
      {already ? (
        <p>{stopped ? "Done. Your details are no longer shown to other members." : "Sharing is already stopped. Your details are not shown to other members."}</p>
      ) : (
        <>
          <p>You agreed to show: {itemsText(view.items)}. If you stop, nothing is shown to other members from now on.</p>
          {err && <p role="alert" className="text-red-700">{err}</p>}
          <button disabled={busy} onClick={stop} className="w-full min-h-[48px] rounded-lg font-semibold bg-[var(--navy)] text-[var(--on-navy)] disabled:opacity-50">STOP SHARING MY DETAILS</button>
        </>
      )}
      {view.contact && <p className="text-sm">Questions or complaints: {view.contact}</p>}
    </div></main>
  );
}

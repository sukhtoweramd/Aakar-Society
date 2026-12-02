"use client";
// The adult answers a consent link (LG_06). Public page, no login. The database decides everything; this page only shows and sends.
import { useEffect, useState } from "react";
import { consentClient, deviceHash } from "@/lib/consentClient";
import { CONSENT_ITEMS, normaliseItems, describeDevice, withdrawUrl } from "@/lib/consentRules";
import { ITEM_SHOWS, NOTICE_POINTS, GENERIC_PROBLEM, CONFIRM_TEXT } from "@/lib/consentCopy";

type View = { ok: boolean; society?: string; flat_id?: string; asked_by?: string; person?: string; items?: string[]; preview?: Record<string, any>; contact?: string | null; expires_at?: string };
type Done = { state: "agreed" | "declined"; items: string[]; withdraw_secret?: string | null };

function previewText(k: string, v: any): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  return [v.occupation, v.business_name, v.business_category, v.office_address, v.office_phone].filter(Boolean).join(", ");
}

export default function ConsentAnswer({ secret }: { secret: string | null }) {
  const [view, setView] = useState<View | null>(null);
  const [loading, setLoading] = useState(!!secret);
  const [picked, setPicked] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    if (!secret) return;
    let alive = true;
    (async () => {
      try {
        const { data, error } = await consentClient().rpc("consent_request_view", { p_secret: secret });
        if (!alive) return;
        const v = (!error && data && (data as any).ok ? data : { ok: false }) as View;
        setView(v);
        setPicked(normaliseItems(v.items || []));
      } catch { if (alive) setView({ ok: false }); }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [secret]);

  const toggle = (k: string) => {
    setErr("");
    setPicked((cur) => {
      const has = cur.includes(k);
      const next = has ? cur.filter((x) => x !== k) : [...cur, k];
      // mobile, birthday and business need the name: turning the name off turns them off too
      return normaliseItems(k === "name" && has ? [] : next);
    });
  };

  async function answer(agree: boolean) {
    if (!secret || busy) return;
    setErr("");
    if (agree && !confirmed) { setErr(`Please tick the box to confirm that you are ${view?.person}, answering for yourself.`); return; }
    setBusy(true);
    try {
      const { data, error } = await consentClient().rpc("consent_request_answer", {
        p_secret: secret, p_items: agree ? picked : [], p_confirmed: agree ? true : false,
        p_device: describeDevice(navigator.userAgent), p_device_hash: await deviceHash(), p_language: "en",
      });
      if (error) { setErr(error.message); setBusy(false); return; }
      const d = data as any;
      if (!d?.ok) { setView({ ok: false }); setBusy(false); return; }
      setDone({ state: d.state, items: d.items || [], withdraw_secret: d.withdraw_secret });
    } catch { setErr("Could not send your answer. Check the internet and try again."); }
    setBusy(false);
  }

  const wrap = "min-h-screen flex items-start justify-center p-4 bg-[var(--bg)]";
  const card = "w-full max-w-md bg-white rounded-xl border border-black/10 p-5 space-y-4 min-w-0";

  if (loading) return <main className={wrap}><div className={card}>Loading…</div></main>;
  if (!secret || !view?.ok) return <main className={wrap}><div className={card}><h1 className="text-lg font-semibold">This link cannot be used</h1><p>{GENERIC_PROBLEM}</p></div></main>;

  if (done) {
    const link = done.withdraw_secret ? withdrawUrl(window.location.origin, done.withdraw_secret) : null;
    return (
      <main className={wrap}><div className={card}>
        <h1 className="text-lg font-semibold">{done.state === "agreed" ? "Thank you. Your choice is saved." : "Thank you. Nothing will be shown."}</h1>
        {done.state === "agreed" ? <p>Other logged-in members of {view.society} can now see: {normaliseItems(done.items).map((k) => CONSENT_ITEMS.find((i) => i.key === k)?.label.toLowerCase()).join(", ")}.</p>
          : <p>Your details stay private. You can be asked again later, and you can always say no.</p>}
        {link && (
          <div className="space-y-2">
            <p className="font-medium">To stop sharing later, keep this address. It works only for you:</p>
            <input className="field w-full" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <button className="min-h-[44px] px-4 rounded-lg border border-black/20" onClick={() => { try { navigator.clipboard.writeText(link); } catch { /* the box above can be copied by hand */ } }}>COPY ADDRESS</button>
            <p className="text-sm opacity-70">This address is shown only once. You can also ask the committee to stop sharing at any time.</p>
          </div>
        )}
      </div></main>
    );
  }

  const asked = normaliseItems(view.items || []);
  return (
    <main className={wrap}><div className={card}>
      <div>
        <p className="text-sm opacity-70">{view.society}{view.flat_id ? `, flat ${view.flat_id}` : ""}</p>
        <h1 className="text-lg font-semibold">{view.person}, do you agree to show your details?</h1>
        {view.asked_by && <p className="text-sm opacity-70">Asked by {view.asked_by}, head of family.</p>}
      </div>
      <p>Choose what other logged-in members of this society may see. Only you can decide this for yourself.</p>
      <div className="space-y-2">
        {asked.map((k) => (
          <label key={k} className="flex gap-3 items-start border border-black/10 rounded-lg p-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={picked.includes(k)} onChange={() => toggle(k)} />
            <span className="min-w-0">
              <span className="font-medium">{CONSENT_ITEMS.find((i) => i.key === k)?.label}</span>
              {previewText(k, view.preview?.[k]) && <span className="block text-sm break-words">{previewText(k, view.preview?.[k])}</span>}
              <span className="block text-sm opacity-70">{ITEM_SHOWS[k]}</span>
            </span>
          </label>
        ))}
      </div>
      <ul className="list-disc pl-5 text-sm space-y-1">{NOTICE_POINTS.map((t) => <li key={t}>{t}</li>)}</ul>
      {view.contact && <p className="text-sm">Questions or complaints: {view.contact}</p>}
      <label className="flex gap-3 items-start min-h-[44px] cursor-pointer">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setErr(""); }} />
        <span>{CONFIRM_TEXT(view.person || "the person named above")}</span>
      </label>
      {err && <p role="alert" className="text-red-700">{err}</p>}
      <div className="grid gap-2">
        <button disabled={busy || picked.length === 0} onClick={() => answer(true)} className="min-h-[48px] rounded-lg font-semibold bg-[var(--navy)] text-[var(--on-navy)] disabled:opacity-50">YES, SHOW WHAT I TICKED</button>
        <button disabled={busy} onClick={() => answer(false)} className="min-h-[48px] rounded-lg border border-black/30 font-semibold disabled:opacity-50">NO, KEEP EVERYTHING PRIVATE</button>
      </div>
    </div></main>
  );
}

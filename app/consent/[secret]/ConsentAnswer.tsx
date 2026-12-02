"use client";
// The adult answers a consent link (LG_06). Public page, no login. Two ticks (personal / business), then YES or NO. The database decides everything.
import { useEffect, useState } from "react";
import { consentClient, deviceHash } from "@/lib/consentClient";
import { GROUPS, describeDevice, groupsOfItems, groupsText, itemsForGroups, normaliseItems, type ConsentItem } from "@/lib/consentRules";
import { ITEM_SHOWS, NOTICE_POINTS, GENERIC_PROBLEM, STOP_LATER, WHAT_IT_MEANS } from "@/lib/consentCopy";

type View = { ok: boolean; society?: string; flat_id?: string; asked_by?: string; person?: string; items?: string[]; preview?: Record<string, any>; contact?: string | null; expires_at?: string };
type Done = { state: "agreed" | "declined"; items: string[] };

function previewText(v: any): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  return [v.occupation, v.business_name, v.business_category, v.office_address, v.office_phone].filter(Boolean).join(", ");
}

export default function ConsentAnswer({ secret }: { secret: string | null }) {
  const [view, setView] = useState<View | null>(null);
  const [loading, setLoading] = useState(!!secret);
  const [picked, setPicked] = useState<string[]>([]);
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
        setPicked(groupsOfItems(v.items || []));   // everything asked is ticked; the person unticks what they do not want
      } catch { if (alive) setView({ ok: false }); }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [secret]);

  const asked = normaliseItems(view?.items || []) as ConsentItem[];
  const groups = groupsOfItems(asked);
  const toggle = (g: string) => { setErr(""); setPicked((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g])); };
  const chosen = itemsForGroups(picked, asked);

  async function answer(agree: boolean) {
    if (!secret || busy) return;
    setErr(""); setBusy(true);
    try {
      const { data, error } = await consentClient().rpc("consent_request_answer", {
        p_secret: secret, p_items: agree ? chosen : [], p_confirmed: agree,   // pressing the YES button, which names the person, is the confirmation
        p_device: describeDevice(navigator.userAgent), p_device_hash: await deviceHash(), p_language: "en",
      });
      if (error) { setErr(error.message); setBusy(false); return; }
      const d = data as any;
      if (!d?.ok) { setView({ ok: false }); setBusy(false); return; }
      setDone({ state: d.state, items: d.items || [] });
    } catch { setErr("Could not send your answer. Check the internet and try again."); }
    setBusy(false);
  }

  const wrap = "min-h-screen flex items-start justify-center p-4 bg-[var(--bg)]";
  const card = "w-full max-w-md bg-white rounded-xl border border-black/10 p-5 space-y-4 min-w-0";

  if (loading) return <main className={wrap}><div className={card}>Loading…</div></main>;
  if (!secret || !view?.ok) return <main className={wrap}><div className={card}><h1 className="text-lg font-semibold">This link cannot be used</h1><p>{GENERIC_PROBLEM}</p></div></main>;

  if (done) {
    return (
      <main className={wrap}><div className={card}>
        <h1 className="text-lg font-semibold">{done.state === "agreed" ? "Thank you. Your choice is saved." : "Thank you. Nothing will be shown."}</h1>
        {done.state === "agreed"
          ? <p>Other logged-in members of {view.society} can now see your {groupsText(groupsOfItems(done.items))}.</p>
          : <p>Your details stay private. You can say no every time.</p>}
        {done.state === "agreed" && <p>{view.contact ? `${STOP_LATER} ${view.contact}` : STOP_LATER}</p>}
      </div></main>
    );
  }

  const name = view.person || "the person named above";
  return (
    <main className={wrap}><div className={card}>
      <div>
        <p className="text-sm opacity-70">{view.society}{view.flat_id ? `, flat ${view.flat_id}` : ""}</p>
        <h1 className="text-lg font-semibold">{name}, may we show your details to other members?</h1>
        {view.asked_by && <p className="text-sm opacity-70">Asked by {view.asked_by}, head of family. Only you can decide this for yourself.</p>}
      </div>
      <div className="space-y-2">
        {GROUPS.filter((g) => groups.includes(g.key)).map((g) => {
          const keys = asked.filter((k) => (g.key === "business" ? k === "business" : k !== "business"));
          return (
            <label key={g.key} className="flex gap-3 items-start border border-black/10 rounded-lg p-3 min-h-[44px] cursor-pointer">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={picked.includes(g.key)} onChange={() => toggle(g.key)} />
              <span className="min-w-0">
                <span className="font-medium">{g.label}</span>
                {keys.map((k) => previewText(view.preview?.[k]) ? <span key={k} className="block text-sm break-words">{previewText(view.preview?.[k])}</span> : null)}
                <span className="block text-sm opacity-70">{g.detail}</span>
              </span>
            </label>
          );
        })}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer min-h-[44px] flex items-center underline">{WHAT_IT_MEANS}</summary>
        <ul className="list-disc pl-5 space-y-1 mt-1">
          {NOTICE_POINTS.map((t) => <li key={t}>{t}</li>)}
          {asked.map((k) => <li key={k}>{ITEM_SHOWS[k]}</li>)}
        </ul>
        {view.contact && <p className="mt-2">Questions or complaints: {view.contact}</p>}
      </details>
      {err && <p role="alert" className="text-red-700">{err}</p>}
      <div className="grid gap-2">
        <button disabled={busy || chosen.length === 0} onClick={() => answer(true)} className="min-h-[52px] px-3 rounded-lg font-semibold bg-[var(--navy)] text-[var(--on-navy)] disabled:opacity-50 break-words">YES, I AM {name.toUpperCase()}. SHOW WHAT I TICKED.</button>
        <button disabled={busy} onClick={() => answer(false)} className="min-h-[48px] rounded-lg border border-black/30 font-semibold disabled:opacity-50">NO, KEEP EVERYTHING PRIVATE</button>
      </div>
      <p className="text-sm opacity-70">{STOP_LATER}</p>
    </div></main>
  );
}

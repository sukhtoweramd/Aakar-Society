"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabaseClient";
import { societyShort } from "@/lib/society";
import { deviceHash } from "@/lib/consentClient";
import { CONSENT_ITEMS, askError, askMessage, consentUrl, itemsOnFile, requestState, requestText, whatsappUrl, type AskMember, type ConsentRequestRow } from "@/lib/consentRules";

const COLS = "id, member_id, kind, status, items_asked, items_agreed, created_at, expires_at, decided_at, withdrawn_at, same_device, paper_ref, paper_date, recorded_by_label, created_by_label";

// The head of family asks ANOTHER ADULT of the flat to agree (LG_06): a single-use link, shown once, as text, QR and WhatsApp.
// The database makes the link and decides; the adult answers on their own phone. Nothing here switches anything on.
export default function ConsentAsk({ member, onChanged }: { member: AskMember & { id: string; name: string | null }; onChanged: () => void }) {
  const [last, setLast] = useState<ConsentRequestRow | null>(null);
  const [open, setOpen] = useState(false);
  const available = itemsOnFile(member);
  const [items, setItems] = useState<string[]>(["name"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ url: string; qr: string } | null>(null);

  async function loadLast() {
    const { data } = await supabase.from("member_consent_requests").select(COLS).eq("member_id", member.id).order("created_at", { ascending: false }).limit(1);
    setLast(((data as any[]) || [])[0] || null);
  }
  useEffect(() => { loadLast(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [member.id]);

  const toggle = (k: string) => setItems((cur) => {
    if (k === "name") return cur.includes("name") ? [] : ["name"];
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    return next.includes("name") ? next : ["name", ...next];
  });

  async function make() {
    const err = askError(member, items);
    if (err) { setError(err); return; }
    setBusy(true); setError("");
    const { data, error: e } = await supabase.rpc("create_consent_request", { p_member: member.id, p_items: items, p_language: "en", p_device_hash: await deviceHash() });
    setBusy(false);
    if (e) { setError(e.message); return; }
    const secret = (data as any)?.secret as string | undefined;
    if (!secret) { setError("The link could not be made. Try again."); return; }
    const url = consentUrl(window.location.origin, secret);
    let qr = ""; try { qr = await QRCode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: "M" }); } catch { /* the link text still works */ }
    setLink({ url, qr });
    loadLast(); onChanged();
  }
  const close = () => { setOpen(false); setLink(null); setError(""); };
  const state = last ? requestState(last) : null;
  const msg = link ? askMessage(member.name, societyShort(), link.url) : "";

  return (
    <div className="mt-1">
      {last && <div className="opacity-70">{requestText(last)}{last.kind === "link" && last.same_device && state === "agreed" ? " (answered on the same phone that made the link)" : ""}</div>}
      {!open && <button onClick={() => setOpen(true)} className="underline min-h-[44px] px-2">{state === "agreed" ? "ASK AGAIN" : "ASK TO AGREE"}</button>}
      {open && (
        <div className="mt-2 space-y-2 bg-[var(--tint)] p-3">
          {!link ? (
            <>
              <div className="opacity-80">{member.name || "This person"} decides for themselves. You make a link and send it; they answer on their own phone. Nothing is shown until they say yes.</div>
              {CONSENT_ITEMS.filter((i) => available.includes(i.key)).map((i) => (
                <label key={i.key} className="flex items-start gap-2 min-h-[44px]">
                  <input type="checkbox" className="mt-1" checked={items.includes(i.key)} onChange={() => toggle(i.key)} />
                  <span><b>{i.label}</b>{i.hint && <span className="block opacity-70">{i.hint}</span>}</span>
                </label>
              ))}
              {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2">{error}</div>}
              <div className="flex gap-2">
                <button disabled={busy} onClick={make} className="btn-navy px-4 py-2 min-h-[44px]">{busy ? "MAKING…" : "MAKE LINK"}</button>
                <button onClick={close} className="btn-line px-4 py-2 min-h-[44px]">CANCEL</button>
              </div>
            </>
          ) : (
            <>
              <div className="font-semibold">Link made. It is shown only now, works once, and stops after 7 days.</div>
              {link.qr && <img src={link.qr} alt="QR code of the link" width={200} height={200} className="bg-white p-1" />}
              <input className="field w-full" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
              <div className="flex flex-wrap gap-2">
                <button onClick={() => { try { navigator.clipboard.writeText(link.url); } catch { /* copy by hand from the box */ } }} className="btn-line px-4 py-2 min-h-[44px]">COPY LINK</button>
                <a href={whatsappUrl(msg)} target="_blank" rel="noopener noreferrer" className="btn-line px-4 py-2 min-h-[44px] inline-flex items-center">SEND ON WHATSAPP</a>
                <button onClick={close} className="btn-navy px-4 py-2 min-h-[44px]">DONE</button>
              </div>
              <div className="opacity-70">If you make a new link, this one stops working.</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

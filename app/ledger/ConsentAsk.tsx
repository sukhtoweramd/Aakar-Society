"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabaseClient";
import { societyShort } from "@/lib/society";
import { deviceHash } from "@/lib/consentClient";
import { askError, askMessage, consentUrl, itemsOnFile, requestState, requestText, whatsappUrl, type AskMember, type ConsentRequestRow } from "@/lib/consentRules";

const COLS = "id, member_id, kind, status, items_asked, items_agreed, created_at, expires_at, decided_at, withdrawn_at, same_device, paper_ref, paper_date, recorded_by_label, created_by_label";

// The head of family asks ANOTHER ADULT of the flat to agree (LG_06). One tap: the link is made for everything on file (the person ticks or unticks it on their own phone),
// WhatsApp is the main way to send it; copy and QR are under "other ways". The database makes the link and decides; nothing here switches anything on.
export default function ConsentAsk({ member, onChanged }: { member: AskMember & { id: string; name: string | null }; onChanged: () => void }) {
  const [last, setLast] = useState<ConsentRequestRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ url: string; qr: string } | null>(null);

  async function loadLast() {
    const { data } = await supabase.from("member_consent_requests").select(COLS).eq("member_id", member.id).order("created_at", { ascending: false }).limit(1);
    setLast(((data as any[]) || [])[0] || null);
  }
  useEffect(() => { loadLast(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [member.id]);

  async function make() {
    const items = itemsOnFile(member);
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
  const state = last ? requestState(last) : null;
  const msg = link ? askMessage(member.name, societyShort(), link.url) : "";

  return (
    <div className="mt-1">
      {last && <div className="opacity-70">{requestText(last)}</div>}
      {!link && <button disabled={busy} onClick={make} className="underline min-h-[44px] px-2">{busy ? "MAKING LINK…" : state === "agreed" ? "ASK AGAIN" : "ASK TO AGREE"}</button>}
      {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2">{error}</div>}
      {link && (
        <div className="mt-2 space-y-2 bg-[var(--tint)] p-3">
          <div className="font-semibold">Link ready for {member.name || "this person"}. It works once, for 7 days, and is shown only now.</div>
          <a href={whatsappUrl(msg)} target="_blank" rel="noopener noreferrer" className="btn-navy px-4 py-3 min-h-[48px] inline-flex items-center">SEND ON WHATSAPP</a>
          <details>
            <summary className="cursor-pointer min-h-[44px] flex items-center underline">Other ways to send</summary>
            <div className="space-y-2 mt-1">
              <input className="field w-full" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
              <button onClick={() => { try { navigator.clipboard.writeText(link.url); } catch { /* copy by hand from the box */ } }} className="btn-line px-4 py-2 min-h-[44px]">COPY LINK</button>
              {link.qr && <div><img src={link.qr} alt="QR code of the link" width={180} height={180} className="bg-white p-1" /><div className="opacity-70">For another phone to scan with its camera.</div></div>}
            </div>
          </details>
          <button onClick={() => setLink(null)} className="btn-line px-4 py-2 min-h-[44px]">DONE</button>
          <div className="opacity-70">{member.name || "The person"} chooses on their own phone. Nothing is shown until they say yes.</div>
        </div>
      )}
    </div>
  );
}

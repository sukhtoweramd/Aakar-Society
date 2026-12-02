"use client";
// Who to contact about personal details (society_profile.privacy_contact, LG_06). Shown on the public consent pages. Society owner saves; the database checks who may.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export const PRIVACY_CONTACT_MAX = 300;

export default function PrivacyContactBox({ main, email }: { main: boolean | null; email: string }) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data, error } = await supabase.from("society_profile").select("privacy_contact").eq("id", 1).maybeSingle();
      if (off) return;
      if (error) { setMsg({ ok: false, text: /privacy_contact/.test(error.message) ? "Needs LG_06 (adult consent) in Supabase first." : error.message }); return; }
      const v = ((data as any)?.privacy_contact as string | null) || "";
      setValue(v); setSaved(v);
    })();
    return () => { off = true; };
  }, []);

  async function save() {
    const v = value.trim();
    if (v.length > PRIVACY_CONTACT_MAX) { setMsg({ ok: false, text: `Keep it within ${PRIVACY_CONTACT_MAX} characters.` }); return; }
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.from("society_profile").update({ privacy_contact: v || null, updated_by: email, updated_at: new Date().toISOString() }).eq("id", 1).select("privacy_contact").maybeSingle();
    setBusy(false);
    if (error || !data) { setMsg({ ok: false, text: `Not saved: ${error?.message || "only the main admin login can change this."}` }); return; }
    setSaved(v); setValue(v); setMsg({ ok: true, text: "Saved." });
  }

  return (
    <div className="mt-3 border border-[var(--border)] bg-[var(--bg)] rounded-[3px] p-4 min-w-0">
      <div className="mono text-[10px] tracking-[0.1em] opacity-60">PRIVACY CONTACT</div>
      <div className="text-[13px] opacity-80">Who a member can ask about their personal details, for example "Secretary, phone 90000 00000". Shown on the consent page a family member opens.</div>
      <textarea className="field mt-2 w-full" rows={2} maxLength={PRIVACY_CONTACT_MAX} disabled={main !== true || busy} value={value} onChange={(e) => { setValue(e.target.value); setMsg(null); }} />
      {msg && <div className={`mono text-[11px] mt-1 ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</div>}
      {main === true && <button disabled={busy || value.trim() === saved} onClick={save} className="btn-navy mono text-[11px] px-4 min-h-[44px] mt-2 disabled:opacity-50">{busy ? "SAVING…" : "SAVE CONTACT"}</button>}
      {main !== true && <div className="mono text-[10px] opacity-60 mt-2">Only the society owner can change this.</div>}
    </div>
  );
}

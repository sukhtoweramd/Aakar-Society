"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { BASIS_LABEL, SWITCHES, anyShared, basisChoices, canTickDirectly, defaultBasis, describeSharing, isMinor, sharingError, switchesOf, withCascade, type Basis, type SharingMember, type Switches } from "@/lib/memberSharing";
import ConsentAsk from "./ConsentAsk";

// Per-person sharing (LG_03). The database trigger decides who may change what; this box only asks the same questions early.
// LG_06: the head ticks only own details (self); a parent / guardian ticks a person KNOWN to be under 18 (name only); any other adult is asked with a link (ConsentAsk).
// Flat's own login (owner or tenant): can switch OFF always. A committee login of another flat: can only switch OFF ("HIDE").
export default function MemberSharing({ member, canConsent, isCommittee, onSaved }:
  { member: SharingMember & { id: string; name: string | null }; canConsent: boolean; isCommittee: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [sw, setSw] = useState<Switches>(switchesOf(member));
  const [basis, setBasis] = useState<Basis>(defaultBasis(member));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const choices = basisChoices(member);
  const shared = anyShared(switchesOf(member));
  const direct = canTickDirectly(member);
  const minor = isMinor(member) === true;
  const unknownAge = !member.is_head && isMinor(member) == null;

  const toggle = (k: keyof Switches, v: boolean) => setSw((s) => withCascade({ ...s, [k]: v }));
  async function save(next: Switches, b: Basis) {
    const n = withCascade(next);
    const err = sharingError(member, n, b);
    if (err) { setError(err); return; }
    setBusy(true); setError("");
    const upd: Record<string, unknown> = { ...n };
    if (anyShared(n)) upd.sharing_basis = b;
    const { error: e } = await supabase.from("members").update(upd).eq("id", member.id);
    setBusy(false);
    if (e) { setError(e.message); return; }
    setOpen(false); onSaved();
  }
  const off: Switches = { share_name: false, share_mobile: false, share_birthday: false, share_business: false };

  return (
    <div className="mt-2 border-t border-[var(--border)] pt-2 mono text-[10px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={shared ? "font-semibold" : "opacity-70"}>SHARING: {describeSharing(member)}{shared && member.sharing_basis ? ` • ${BASIS_LABEL[member.sharing_basis as Basis]?.toLowerCase() || ""}` : ""}</span>
        {canConsent && !direct && shared && <button disabled={busy} onClick={() => save(off, defaultBasis(member) as Basis)} className="underline text-red-600 min-h-[44px] px-2">SWITCH OFF</button>}
        {canConsent && direct && !open && <button onClick={() => { setSw(switchesOf(member)); setBasis(defaultBasis(member)); setOpen(true); }} className="underline min-h-[44px] px-2">CHANGE</button>}
        {!canConsent && isCommittee && shared && <button disabled={busy} onClick={() => save(off, defaultBasis(member))} className="underline text-red-600 min-h-[44px] px-2">HIDE</button>}
      </div>
      {canConsent && !direct && !unknownAge && <ConsentAsk member={member} onChanged={onSaved} />}
      {canConsent && unknownAge && <div className="mt-1 opacity-70">Add a date of birth or age (Edit) so the society knows whether {member.name || "this person"} is an adult, then ask them to agree.</div>}
      {open && canConsent && direct && (
        <div className="mt-2 space-y-2 bg-[var(--tint)] p-3">
          <div className="opacity-80">Choose what other logged-in members of the society may see about {member.name || "this person"}. Everything is private until you switch it on.</div>
          {minor && <div className="opacity-80">Under 18: only the name can be shown, and only a parent or guardian can decide.</div>}
          {SWITCHES.filter((s) => !minor || s.key === "share_name").map((s) => {
            const locked = !!s.needsName && !sw.share_name;
            return (
              <label key={s.key} className={`flex items-start gap-2 min-h-[44px] ${locked ? "opacity-50" : ""}`}>
                <input type="checkbox" className="mt-1" disabled={locked} checked={sw[s.key]} onChange={(e) => toggle(s.key, e.target.checked)} />
                <span><b>{s.label}</b><span className="block opacity-70">{s.shows}{locked ? " (switch on the name first)" : ""}</span></span>
              </label>
            );
          })}
          {anyShared(withCascade(sw)) && (
            <label className="block"><span className="opacity-70">WHO AGREED</span>
              <select className="field mt-0.5" value={basis} onChange={(e) => setBasis(e.target.value as Basis)}>
                {choices.map((c) => <option key={c} value={c}>{BASIS_LABEL[c]}</option>)}
              </select>
              <span className="block opacity-70 mt-0.5">By choosing this you confirm it is true. The choice, who made it and when are recorded. You can switch it off at any time.</span>
            </label>
          )}
          {error && <div className="border border-red-200 bg-red-50 text-red-700 p-2">{error}</div>}
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => save(sw, basis)} className="btn-navy px-4 py-2 min-h-[44px]">{busy ? "SAVING…" : "SAVE SHARING"}</button>
            <button onClick={() => { setOpen(false); setError(""); }} className="btn-line px-4 py-2 min-h-[44px]">CANCEL</button>
          </div>
        </div>
      )}
      {!open && error && <div className="mt-1 border border-red-200 bg-red-50 text-red-700 p-2">{error}</div>}
    </div>
  );
}

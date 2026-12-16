"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import PasswordInput from "./PasswordInput";
import { supabase } from "@/lib/supabaseClient";
import { nameLines, nameSuffix, SOCIETY, titleCase } from "@/lib/society";
import { flatEmail, parseLogin, rulesFor, tenantEmail } from "@/lib/residents";
import { InstallApp } from "./PwaRegister";
import { cleanWord, FIRST_SOCIETY_WORD, usesLegacyAddress, wordFromPath } from "@/lib/societyWord";
import SocietyLogo from "./SocietyLogo";
import { FIRST_SOCIETY_MARK, markOf } from "@/lib/societyLogo";
import GlassBackdrop from "./GlassBackdrop";

const WORD_KEY = "society-word";
// The app swaps this screen for the ledger the moment a login succeeds, so a refusal made after that is kept here and shown when the login screen comes back.
const NOTICE_KEY = "login-notice";

export default function Login({ foreignLogin = false }: { foreignLogin?: boolean }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Resident / Committee tabs change only the label and placeholder of the first box; signing in works the same from either.
  const [committeeTab, setCommitteeTab] = useState(false);
  // Society word (multi-tenant): from the web address (/sample-gardens) or typed in the box; empty = the first society, exactly as before.
  const pathWord = wordFromPath(usePathname());
  const [typedWord, setTypedWord] = useState("");
  const word = pathWord || cleanWord(typedWord);
  const [society, setSociety] = useState<{ slug: string; name: string; logo?: string } | null>(null);
  const [lookedUp, setLookedUp] = useState(false);
  useEffect(() => { try { const n = window.sessionStorage.getItem(NOTICE_KEY); if (n) { window.sessionStorage.removeItem(NOTICE_KEY); setError(n); } } catch {} }, []);
  useEffect(() => { try { const w = window.localStorage.getItem(WORD_KEY); if (w && !pathWord) setTypedWord(w); } catch {} }, [pathWord]);
  useEffect(() => {
    let alive = true;
    setSociety(null); setLookedUp(false);
    if (!word) return;
    supabase.rpc("society_public", { p_word: word }).then(({ data, error }) => {
      if (!alive) return;
      if (!error && data) setSociety(data as { slug: string; name: string; logo?: string });
      setLookedUp(!error);           // an error = the database function is not installed yet: act as if no word check exists
    });
    return () => { alive = false; };
  }, [word]);
  const unknownWord = !!word && lookedUp && !society;
  const otherSociety = society && society.slug !== FIRST_SOCIETY_WORD ? society : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    // Residents type their flat number (A-101); committee members type their email.
    const who = email.includes("@") ? null : parseLogin(email, rulesFor(word));   // the flat-number rule of the society being logged into
    const flat = who?.flat || null;
    if (!email.includes("@") && !flat) { setBusy(false); setError("Enter your email, or your flat number like A-101"); return; }
    if (unknownWord) { setBusy(false); setError("No society found with this word. Check the address or the word you were given."); return; }
    const { error } = await supabase.auth.signInWithPassword({ email: who ? (who.tenant ? tenantEmail(who.flat, word) : flatEmail(who.flat, word)) : email.trim(), password: pass });
    if (error) { setBusy(false); setError(error.message === "Invalid login credentials" ? "Wrong flat number / email or password" : error.message); return; }
    try { if (!pathWord) { if (word) window.localStorage.setItem(WORD_KEY, word); else window.localStorage.removeItem(WORD_KEY); } } catch {}
    // A login of another society than the address says: tell the member where to go (needs MT_16; without it nothing is checked).
    if (word) {
      const { data: mine, error: me } = await supabase.rpc("my_society");
      const slug = (mine as { slug?: string } | null)?.slug;
      if (!me && slug && slug !== word && !(usesLegacyAddress(word) && usesLegacyAddress(slug))) {
        const msg = `This login is not for this address. It belongs to ${(mine as { name?: string }).name || slug}. Open that society's own address (/${slug}) and log in there.`;
        try { window.sessionStorage.setItem(NOTICE_KEY, msg); } catch {}
        await supabase.auth.signOut();
        setBusy(false);
        setError(msg);
        return;
      }
    }
    setBusy(false);
  }

  const lines = nameLines(otherSociety?.name || SOCIETY.name);
  const mark = markOf({ logo: otherSociety ? otherSociety.logo : SOCIETY.logo, name: otherSociety?.name || SOCIETY.name, first: usesLegacyAddress(word) });
  const label = "text-[12px] font-medium tracking-normal opacity-95";

  return (
    <div className="glass-scene glass-login min-h-screen flex flex-col items-center justify-center gap-2.5 px-4 py-3" style={{ paddingTop: "calc(var(--safe-area-inset-top) + 0.75rem)" }}>
      <GlassBackdrop mark={!otherSociety && usesLegacyAddress(word) ? FIRST_SOCIETY_MARK : undefined} />
      <div className="glass-card relative w-full max-w-[400px] md:max-w-[896px] flex flex-col md:flex-row">
        <header className="glass-panel md:w-[44%] px-5 py-4 md:p-7 flex md:flex-col items-center md:justify-center gap-3 md:gap-3.5 md:text-center">
          <SocietyLogo className="h-14 w-14 md:h-24 md:w-24 shrink-0 rounded-full bg-[var(--navy)] border-[3px] border-[var(--gold)] grid place-items-center text-[28px] md:text-[48px] serif text-[var(--gold)]" mark={mark} />
          <div className="min-w-0">
            <h1 className="serif text-[22px] md:text-[36px] leading-none tracking-[0.02em] font-[800] break-words">{lines[0]}{lines[1] && <> {lines[1]}</>}</h1>
            {!otherSociety && <>
              <div className="md:hidden text-[11px] mt-1 opacity-90">{[titleCase(SOCIETY.building), SOCIETY.reg && `Reg No ${SOCIETY.reg}`].filter(Boolean).join(" • ")}</div>
              <div className="hidden md:block">
                <div className="mono text-[11px] tracking-[0.24em] mt-3">{nameSuffix()}</div>
                <div className="mono text-[12px] mt-3 opacity-90 leading-relaxed">
                  {SOCIETY.building} • REG NO {SOCIETY.reg}<br />
                  DATE {SOCIETY.regDate}<br />
                  {SOCIETY.addressLines.map((l) => <span key={l} className="block">{l}</span>)}
                </div>
              </div>
            </>}
          </div>
        </header>
        <form onSubmit={submit} className="glass-form flex-1 min-w-0 px-5 py-5 md:px-9 space-y-3">
          <h2 className="serif text-[22px] font-bold text-center">Member Login</h2>
          {foreignLogin && <div className="mono text-[11px] border border-amber-300 bg-amber-50 text-amber-900 rounded-lg px-3 py-2">This browser is already logged in to another society. Logging in here replaces that login.</div>}
          <div role="group" aria-label="Who is logging in" className="grid grid-cols-2 gap-1 p-[3px] rounded-xl bg-white/15 border border-white/30 text-[13px]">
            <button type="button" aria-pressed={!committeeTab} onClick={() => setCommitteeTab(false)} className="glass-tab">Resident</button>
            <button type="button" aria-pressed={committeeTab} onClick={() => setCommitteeTab(true)} className="glass-tab">Committee</button>
          </div>
          <label className="block">
            <div className={label}>{committeeTab ? "Committee email" : "Flat number or email"}</div>
            <input type="text" autoComplete="username" autoCapitalize={committeeTab ? "none" : "characters"} required value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-0.5" placeholder={committeeTab ? "you@example.com" : "A-101  or  you@example.com"} />
          </label>
          {!pathWord && (
            <label className="block">
              <div className={label}>Society word (only if your society gave you one)</div>
              <input type="text" autoCapitalize="none" autoCorrect="off" value={typedWord} onChange={(e) => setTypedWord(e.target.value)} className="field mt-0.5" placeholder="e.g. sample-gardens" />
              {society && <div className="inline-block text-[11px] mt-1 rounded bg-green-50 text-green-800 px-2 py-0.5">{society.name}</div>}
              {unknownWord && <div className="inline-block text-[11px] mt-1 rounded bg-red-50 text-red-700 px-2 py-0.5">No society with this word.</div>}
            </label>
          )}
          {pathWord && unknownWord && <div className="mono text-[12px] text-red-700 border border-red-200 bg-red-50 rounded-lg px-3 py-2">No society found at this address.</div>}
          <div className="block">
            <div className={label}>Password</div>
            <PasswordInput autoComplete="current-password" required value={pass} onChange={setPass} />
          </div>
          {error && <div role="alert" className="mono text-[12px] text-red-700 border border-red-200 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
          <button disabled={busy} className="glass-submit w-full text-[14px]">{busy ? "Checking…" : "Login"}</button>
          <div className="text-[11px] text-center opacity-90">No password yet, or forgot it? Ask the society committee.</div>
          <div className="glass-install"><InstallApp variant="card" /></div>
        </form>
      </div>
      <div className="relative mono text-[11px] tracking-[0.06em] uppercase text-center opacity-90">
        SOCIETY LEDGER
        {/* Before login the profile is not loaded yet, so SOCIETY still holds Aakar's city and registration number: another society's login page must not show them. */}
        {!otherSociety && <> • {SOCIETY.city.toUpperCase()} • {SOCIETY.reg}</>}
      </div>
    </div>
  );
}

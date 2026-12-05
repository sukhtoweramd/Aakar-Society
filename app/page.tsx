"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import { roleOf } from "@/lib/roles";
import { buildCategories, sortFlats, SOCIETY, societyAppName, type Flat } from "@/lib/society";
import { applySocietyProfile, joinParts, profileFromRow, readCachedProfile, terraceCodes, towersFromRows, writeCachedProfile } from "@/lib/societySetup";
import { TABS, type Ctx, type Tab } from "./ledger/ctx";
import { residentTabs, tenantTabs } from "@/lib/memberTabs";
import ChangePassword from "./ledger/ChangePassword";
import HelpChat from "./ledger/HelpChat";
import { InstallApp } from "./ledger/PwaRegister";
import BillingTab from "./ledger/billing/BillingTab";
import CommitteeTab from "./ledger/CommitteeTab";
import LoginBanner, { clearBannerDismissal } from "./ledger/LoginBanner";
import { label } from "@/lib/society";
import Login from "./ledger/Login";
import { wordFromPath, wrongAddressRedirect } from "@/lib/societyWord";
import Sidebar from "./ledger/Sidebar";
import CoverTab from "./ledger/CoverTab";
import IndexTab from "./ledger/IndexTab";
import FloorTab from "./ledger/FloorTab";
import DetailTab from "./ledger/DetailTab";
import BusinessTab from "./ledger/BusinessTab";
import VaultTab from "./ledger/VaultTab";
import NoticesTab from "./ledger/NoticesTab";
import EventsTab from "./ledger/EventsTab";
import PollsTab from "./ledger/PollsTab";
import ContactsTab from "./ledger/ContactsTab";
import TenantHome from "./ledger/TenantHome";
import DirectoryTab from "./ledger/DirectoryTab";
import AdminTab from "./ledger/AdminTab";
import ReportsTab from "./ledger/ReportsTab";
import PollsPanel from "./ledger/PollsPanel";
import PhoneHome, { PhoneBar, useIsPhone } from "./ledger/PhoneHome";
import { usePending } from "./ledger/usePending";
import { pendingTotals } from "@/lib/pendingTotals";
import { SECTION_TITLE, TAB_TITLE, type Section, type Tile } from "@/lib/phoneMenu";
import SocietyLogo from "./ledger/SocietyLogo";
import TestModeBanner from "./ledger/TestModeBanner";
import { LegalFullGate, LegalGate } from "./ledger/LegalAccept";

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>("COVER");
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loadError, setLoadError] = useState("");
  const [towerFilter, setTowerFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const meta = (session?.user.app_metadata || {}) as Record<string, any>;
  // committee = role "committee"; flat login = role "resident"; no role = no access (see lib/roles.ts)
  const role = roleOf(meta);
  const isCommittee = role === "committee";
  const myFlat: string | null = role === "resident" ? String(meta.flat_id || "") || null : null;
  // tenant of a rented flat (TENANT_LOGINS.sql): own screen in MY FLAT; never treated as the flat (owner) login
  const isTenant = role === "tenant";
  const tenantFlat: string | null = isTenant ? String(meta.tenant_flat || "") || null : null;
  const [refreshed, setRefreshed] = useState(false);
  const homeFlat: string | null = isTenant ? null : String(meta.flat_id || "") || null; // committee logins may be linked to their own flat
  // Phones (30 Oct 2026): a home screen of buttons; each opens one function with a HOME bar. Desktop keeps the tabs.
  const isPhone = useIsPhone();
  const [phoneHome, setPhoneHome] = useState(true);
  const [deskHome, setDeskHome] = useState(true); // computers (4 Dec 2026): the same tile home as the phone, then a slim tab strip
  const [section, setSection] = useState<Section | null>(null);
  const atHome = useRef(true);
  atHome.current = phoneHome;
  // The phone's back button returns to the home screen instead of leaving the app.
  useEffect(() => {
    const back = () => { setPhoneHome(true); setSection(null); };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function leaveHome() {
    if (!isPhone) { setDeskHome(false); return; }
    if (atHome.current) { try { window.history.pushState({ aakarPhone: 1 }, ""); } catch {} }
    setPhoneHome(false);
  }
  function goHome() {
    if (!isPhone) { setDeskHome(true); setSection(null); window.scrollTo({ top: 0 }); return; }
    let pushed = false;
    try { pushed = !!(window.history.state as any)?.aakarPhone; } catch {}
    if (pushed) window.history.back(); // popstate brings the home screen back
    else { setPhoneHome(true); setSection(null); }
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    // the login screen (before login the profile table cannot be read) shows the last profile seen on this device
    try { const c = readCachedProfile(window.localStorage, wordFromPath(window.location.pathname)); if (c) applySocietyProfile(c); } catch {}
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setChecking(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // The browser keeps one login per web address: a tab on another society's address (/sample-gardens) is told about the login made in a /aakar tab.
  // That tab does NOT show the other society's app and does not move: it shows its own society's login screen with a short note (no sign-out, the other tab keeps working).
  // null = not checked yet. Needs MT_16 (my_society); without it nothing is checked (shown as before).
  const [foreignLogin, setForeignLogin] = useState<boolean | null>(null);
  useEffect(() => {
    setForeignLogin(null);
    if (!session) return;
    let off = false;
    (async () => {
      try {
        const { data, error } = await supabase.rpc("my_society");
        if (off) return;
        if (error) { setForeignLogin(false); return; }
        setForeignLogin(wrongAddressRedirect(wordFromPath(window.location.pathname), (data as { slug?: string } | null)?.slug) !== null);
      } catch { if (!off) setForeignLogin(false); }   // the check is a convenience: never block the app
    })();
    return () => { off = true; };
  }, [session?.user?.id]);

  async function reloadFlats() {
    // Committee sees every flat. Residents get the directory (names only) plus full details of their own flat.
    const { data, error } = await supabase.from("flats").select("*");
    if (error) { setLoadError(`Could not load flats: ${error.message}`); return; }
    let list = (data || []) as Flat[];
    if (!isCommittee) {
      const dir = await supabase.from("flat_directory").select("*");
      if (dir.error) { setLoadError(`Could not load directory: ${dir.error.message}`); return; }
      const own = new Map(list.map((f) => [f.id, f]));
      list = ((dir.data || []) as Flat[]).map((d) => own.get(d.id) || ({ ...d, bhk: null, maintenance: null, email: null } as Flat));
      // who of the family is on the committee (COMMITTEE_PERSON.sql; ignored until it is run)
      const cp = await supabase.rpc("committee_people");
      if (!cp.error) { const m = new Map(((cp.data as any[]) || []).map((r) => [r.flat_id, r])); list = list.map((f) => { const r: any = m.get(f.id); return r ? { ...f, committee_person: r.person, committee_members: Array.isArray(r.people) ? r.people : f.committee_members } : f; }); }
    }
    setLoadError("");
    list.sort(sortFlats);
    setFlats(list);
    setSelectedId((cur) => (isCommittee ? cur ?? list[0]?.id ?? null : myFlat));
  }
  useEffect(() => { if (session && role) reloadFlats(); }, [session?.user.id, role]);
  // A login whose role was set after it logged in still has the old session: fetch a fresh one once.
  useEffect(() => {
    if (!session || role || refreshed) return;
    supabase.auth.refreshSession().then(({ data }) => { if (data.session) setSession(data.session); }).finally(() => setRefreshed(true));
  }, [session?.user.id, role, refreshed]);
  // Members (flat logins) start on MY FLAT; committee logins start on the cover page.
  // A different login in the same browser tab (log out, log in again, no page reload) starts fresh on the home, never on the
  // previous login's screen (5 Dec 2026: a committee login opened on the flat login's DETAIL page).
  useEffect(() => {
    if (!session) return;
    setDeskHome(true); setPhoneHome(true); setSection(null);
    setTab(["resident", "tenant"].includes((session.user.app_metadata as any)?.role) ? "DETAIL" : "COVER");
  }, [session?.user.id]);

  // Society profile + towers (FLAT_SETUP_TABLES.sql). Read once after login; a missing / empty / slow table keeps today's values.
  const [towerRows, setTowerRows] = useState<any[] | null>(null);
  const [setupReady, setSetupReady] = useState(false);
  const towers = useMemo(() => towersFromRows(towerRows, flats), [towerRows, flats]);
  const categories = useMemo(() => buildCategories(flats, terraceCodes(towers)), [flats, towers]);
  const [, setSetupVersion] = useState(0); // bumped after a save so every screen shows the new society details
  // Reads the profile and towers; the screens that edit them call this after a save (ctx.reloadSetup).
  async function loadSetup(isCurrent: () => boolean = () => true) {
    try {
      const slow = new Promise<null>((r) => setTimeout(() => r(null), 5000)); // never keep the app waiting on the setup tables
      const got = await Promise.race([
        Promise.all([supabase.from("society_profile").select("*").eq("id", 1).maybeSingle(), supabase.from("towers").select("*")]),
        slow,
      ]);
      if (!isCurrent() || !got) return;
      const [p, t] = got;
      if (!p.error && p.data) { const prof = profileFromRow(p.data); applySocietyProfile(prof); try { document.title = [societyAppName(), SOCIETY.building].filter(Boolean).join(" • "); } catch {} try { const ms = await supabase.rpc("my_society"); const slug = (ms.data as { slug?: string } | null)?.slug; /* never cached without the society's name: that lands in the first society's slot */ if (!ms.error && slug) writeCachedProfile(window.localStorage, prof, slug); } catch {} }
      setTowerRows(!t.error && Array.isArray(t.data) ? t.data : null);
      setSetupVersion((n) => n + 1);
    } catch { /* keep today's values */ }
  }
  useEffect(() => {
    if (!session || !role) return;
    let off = false;
    loadSetup(() => !off).finally(() => { if (!off) setSetupReady(true); });
    return () => { off = true; };
  }, [session?.user.id, role]);

  // Which tabs flat logins may open (ADMIN → MEMBER SCREENS). null = not set up yet: all member tabs, as before.
  const [memberTabs, setMemberTabs] = useState<string[] | null>(null);
  useEffect(() => {
    if (!session || (role !== "resident" && role !== "tenant")) return;
    supabase.from("app_settings").select("member_tabs").eq("id", 1).maybeSingle()
      .then(({ data, error }) => setMemberTabs(!error && Array.isArray((data as any)?.member_tabs) ? (data as any).member_tabs : null));
  }, [session?.user.id, role]);
  const residentAllowed = useMemo(() => (isTenant ? tenantTabs(memberTabs) : residentTabs(memberTabs)), [memberTabs, isTenant]);
  useEffect(() => { if ((role === "resident" || role === "tenant") && !residentAllowed.includes(tab)) setTab("DETAIL"); }, [role, residentAllowed, tab]);

  // red numbers on the committee buttons (main page and phone home): what waits for this committee login
  const pendingParts = usePending(isCommittee, tab + (section || "") + ((isPhone ? phoneHome : deskHome) ? "~home" : ""));
  const pend = pendingTotals(pendingParts);
  const pendingFor = (m: string) => (m === "COMMITTEE" ? pend.committee : m === "BILLING" ? pend.billing : 0);

  function go(t: Tab) {
    if (!isCommittee && !residentAllowed.includes(t)) { alert("This screen is not open for members. Please ask the committee."); return; }
    setTab(t);
    setSection(null);
    leaveHome();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openTile(x: Tile) {
    if (x.section) {
      if (isCommittee && homeFlat) setSelectedId(homeFlat);
      setTab("DETAIL"); setSection(x.section); leaveHome(); window.scrollTo({ top: 0 }); return;
    }
    if (x.key === "MYFLAT" && homeFlat) { setSelectedId(homeFlat); setTab("DETAIL"); setSection(null); leaveHome(); window.scrollTo({ top: 0 }); return; }
    if (x.tab) go(x.tab);
  }

  if (checking) return <div className="min-h-screen grid place-items-center mono text-[12px] opacity-60">Loading ledger…</div>;
  if (!session) return <Login />;
  if (foreignLogin === null) return <div className="min-h-screen grid place-items-center mono text-[12px] opacity-60">Loading ledger…</div>;
  if (foreignLogin) return <Login foreignLogin />;
  if (!role) return refreshed ? (
    <div className="min-h-screen grid place-items-center p-6 bg-[var(--bg)]">
      <div className="max-w-[420px] w-full border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3 text-center">
        <div className="serif text-[20px] font-bold">This login has no access</div>
        <div className="text-[13px] opacity-75">{session.user.email} is not set up as a committee login or a flat login. Please ask the society's main admin.</div>
        <button onClick={() => supabase.auth.signOut()} className="btn-navy px-5 py-2.5 mono text-[12px] tracking-[0.1em]">LOG OUT</button>
      </div>
    </div>
  ) : <div className="min-h-screen grid place-items-center mono text-[12px] opacity-60">Loading ledger…</div>;
  if (!setupReady) return <div className="min-h-screen grid place-items-center mono text-[12px] opacity-60">Loading ledger…</div>;
  // Flat / tenant logins: must change the first password. Committee logins: only when ADD / RESET marked it
  // (password_changed === false, from 31 Oct 2026); older committee logins without the mark are not forced.
  const pwChanged = (session.user.user_metadata as any)?.password_changed;
  const mustChange = isCommittee ? pwChanged === false : !pwChanged;
  if (mustChange || showPassword) return <ChangePassword forced={mustChange} who={myFlat ? `Flat ${myFlat}` : session.user.email || ""} onDone={() => setShowPassword(false)} />;
  const visibleTabs = isCommittee ? [...TABS] : residentAllowed;
  const who = myFlat ? `FLAT ${label({ id: myFlat, flat_no: myFlat } as any)}` : tenantFlat ? `TENANT • FLAT ${label({ id: tenantFlat, flat_no: tenantFlat } as any)}` : session.user.email;

  const ctx: Ctx = {
    email: session.user.email || "",
    isCommittee, myFlat, homeFlat, isTenant, tenantFlat,
    flats, categories, towers, reloadSetup: () => loadSetup(), towerFilter, setTowerFilter, search, setSearch, selectedId,
    selectFlat: setSelectedId, go, reloadFlats,
  };
  const towerCount = (t: string) => flats.filter((f) => f.tower === t).length;

  return (
    <LegalFullGate onLogout={() => { clearBannerDismissal(session.user.id); supabase.auth.signOut(); }}>
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-[var(--bg)] text-[var(--ink)] antialiased" style={{ paddingTop: "var(--safe-area-inset-top)" }}>
      <LoginBanner userId={session.user.id} tower={(myFlat || homeFlat || tenantFlat || "")[0] || null} isCommittee={isCommittee} onRead={() => go("NOTICES")} isTenant={isTenant} tenantFlat={tenantFlat} flatLabel={(id) => label(flats.find((x) => x.id === id) || ({ id, flat_no: id } as any))} />
      {isPhone && phoneHome && (
        <div className="w-full bg-[var(--navy)] text-white px-4 py-2.5 flex items-center gap-3">
          <SocietyLogo className="h-9 w-9 rounded-full bg-[var(--navy)] border border-[var(--gold)] text-[var(--gold)] grid place-items-center serif text-[18px] font-bold shrink-0" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="mono text-[11px] font-bold tracking-[0.12em] text-[var(--gold)] truncate">{joinParts([SOCIETY.name, SOCIETY.building])}</div>
            <div className="mono text-[11px] opacity-80 truncate normal-case">{who}</div>
          </div>
          <InstallApp variant="bar" />
          <button onClick={() => setShowPassword(true)} className="border border-white/30 px-2 min-h-[36px] mono text-[10px] font-semibold">PASSWORD</button>
          <button onClick={() => { clearBannerDismissal(session.user.id); supabase.auth.signOut(); }} className="bg-[var(--gold)] text-black px-2.5 min-h-[36px] mono text-[10px] font-bold">LOG OUT</button>
        </div>
      )}
      {isPhone && !phoneHome && (
        <PhoneBar onHome={goHome}
          sub={isCommittee ? (tab === "DETAIL" && selectedId ? `FLAT ${label({ id: selectedId, flat_no: selectedId } as any)}` : "COMMITTEE") : (myFlat || tenantFlat) ? `FLAT ${label({ id: (myFlat || tenantFlat)!, flat_no: (myFlat || tenantFlat)! } as any)}` : ""}
          title={section ? SECTION_TITLE[section] : tab === "DETAIL" ? (isCommittee ? "Flat detail" : "My flat") : TAB_TITLE[tab] || tab} />
      )}
      <TestModeBanner isCommittee={isCommittee} onOpenAdmin={() => go("ADMIN")} />
      {/* Top strip */}
      {!isPhone && <div className="w-full bg-[var(--navy)] text-[var(--on-navy)] mono text-[12px] tracking-[0.06em] uppercase">
        <div className="mx-auto max-w-[1600px] px-4 md:px-6 min-h-[38px] py-1.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--gold)]" />
              SOCIETY LEDGER
            </span>
            <span className="opacity-40">•</span>
            <span>{SOCIETY.city}</span>
            <span className="opacity-40">•</span>
            <span className="text-[var(--gold)] font-semibold">{flats.length} FLATS {SOCIETY.reg}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-4 opacity-80 mr-2 text-[11px]">
              <span>{joinParts([SOCIETY.building, SOCIETY.addressLines[0]])}</span>
              <span className="h-3 w-px bg-white/20" />
              <span className={myFlat || tenantFlat ? "" : "normal-case"}>{who}</span>
            </div>
            {isCommittee && homeFlat && <button onClick={() => { setSelectedId(homeFlat); setTab("DETAIL"); setSection(null); setDeskHome(false); window.scrollTo({ top: 0 }); }} className="border px-3 py-1.5 text-[11px] tracking-[0.06em] font-semibold rounded-[3px] bg-white/10 text-white border-white/20">MY FLAT {label({ id: homeFlat, flat_no: homeFlat } as any)}</button>}
            <InstallApp variant="bar" />
            <button onClick={() => setShowPassword(true)} className="border px-3 py-1.5 text-[11px] tracking-[0.06em] font-semibold rounded-[3px] bg-white/10 text-white border-white/20">PASSWORD</button>
            <button onClick={() => { clearBannerDismissal(session.user.id); supabase.auth.signOut(); }} className="border px-3 py-1.5 text-[11px] tracking-[0.06em] font-semibold rounded-[3px] bg-[var(--gold)] text-black border-[var(--gold)]">
              LOGOUT
            </button>
          </div>
        </div>
      </div>}

      {/* Header + nav */}
      {!isPhone && <header className="sticky top-0 z-30 w-full max-w-[100vw] border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-4 md:px-6 min-h-[60px] py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SocietyLogo className="h-9 w-9 rounded-[4px] bg-[var(--navy)] text-[var(--gold)] grid place-items-center serif text-[20px] font-bold" />
            <div className="leading-none">
              <div className="serif font-bold tracking-[0.06em] text-[15px]">{SOCIETY.name}</div>
              <div className="mono text-[11px] tracking-[0.06em] opacity-60 mt-0.5">{SOCIETY.reg} • HOUSING SOCIETY LEDGER</div>
            </div>
          </div>
          {!deskHome && <nav className="flex flex-wrap items-center gap-1 max-w-full min-w-0">
            <button onClick={goHome} className="mono text-[11px] tracking-[0.06em] px-2.5 py-1.5 rounded-[4px] border shrink-0 font-bold bg-[var(--gold)] text-[var(--navy)] border-[var(--gold)]">⌂ HOME</button>
            {visibleTabs.map((m) => (
              <button key={m} onClick={() => go(m)}
                className={`mono text-[11px] tracking-[0.06em] px-2.5 py-1.5 rounded-[4px] border transition-all shrink-0 font-semibold ${tab === m ? "bg-[var(--navy)] text-white border-[var(--navy)] shadow-sm" : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--gold)] hover:bg-[var(--bg-soft)]"}`}>
                {m === "VAULT" ? "VAULT 🔒" : m === "DETAIL" && !isCommittee ? "MY FLAT" : m === "POLLS" && isCommittee ? "POLL RESULT" : m === "NEWPOLL" ? "NEW POLL" : m}
                {isCommittee && pendingFor(m) > 0 && <span className="ml-1.5 inline-block min-w-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] leading-[16px] align-middle" aria-label={`${pendingFor(m)} waiting`}>{pendingFor(m)}</span>}
              </button>
            ))}
          </nav>}
        </div>
      </header>}

      <div className={`mx-auto max-w-[1600px] w-full px-4 md:px-6 ${isPhone ? "py-4" : "py-6 md:py-8"} grid grid-cols-1 ${tab === "BILLING" || tab === "COMMITTEE" || (!isPhone && deskHome) ? "" : "lg:grid-cols-[320px_minmax(0,1fr)]"} gap-6 items-start overflow-x-hidden`}>
        {!isPhone && !deskHome && tab !== "BILLING" && tab !== "COMMITTEE" && <Sidebar ctx={ctx} />}
        <main className="order-1 lg:order-2 min-w-0 max-w-full overflow-x-hidden">
          {!isPhone && !deskHome && <div className="mono text-[11px] opacity-40 mb-3 tracking-[0.04em]">
            SOCIETY LEDGER • TAB {tab}{section ? ` • ${SECTION_TITLE[section].toUpperCase()}` : ""} • {flats.length} FLATS {towers.map((t) => ` • ${t.code} ${towerCount(t.code)}`).join("")}
          </div>}
          {loadError && <div className="mb-4 border border-red-200 bg-red-50 text-red-700 p-3 mono text-[12px]">{loadError}</div>}
          {(isPhone ? phoneHome : deskHome)
            ? <div className={isPhone ? "" : "max-w-[760px] mx-auto"}><PhoneHome ctx={ctx} allowed={residentAllowed} onOpen={openTile} badges={{ COMMITTEE: pend.committee, BILLING: pend.billing }} needs={pendingParts} /></div>
            : <>
          {tab === "COVER" && <CoverTab ctx={ctx} />}
          {tab === "INDEX" && <IndexTab ctx={ctx} />}
          {tab === "FLOOR" && <FloorTab ctx={ctx} />}
          {tab === "DETAIL" && (isTenant ? <TenantHome ctx={ctx} only={section} /> : <DetailTab ctx={ctx} only={section} />)}
          {tab === "BUSINESS" && <LegalGate><BusinessTab ctx={ctx} /></LegalGate>}
          {tab === "VAULT" && <VaultTab ctx={ctx} />}
          {tab === "NOTICES" && <NoticesTab ctx={ctx} />}
          {tab === "EVENTS" && <EventsTab ctx={ctx} />}
          {tab === "POLLS" && !isTenant && <PollsTab ctx={ctx} />}
          {tab === "NEWPOLL" && isCommittee && <PollsPanel ctx={ctx} />}
          {tab === "CONTACTS" && <ContactsTab ctx={ctx} />}
          {tab === "DIRECTORY" && <LegalGate><DirectoryTab ctx={ctx} /></LegalGate>}
          {tab === "ADMIN" && isCommittee && <AdminTab ctx={ctx} />}
          {tab === "REPORTS" && isCommittee && <ReportsTab ctx={ctx} />}
          {tab === "BILLING" && isCommittee && <BillingTab ctx={ctx} />}
          {tab === "COMMITTEE" && isCommittee && <CommitteeTab ctx={ctx} />}
          </>}
        </main>
      </div>

      <HelpChat flats={flats} isCommittee={isCommittee} />
      <footer className="border-t border-[var(--border)] mt-8 mono text-[10px] px-6 py-4 opacity-60 flex flex-wrap gap-4 justify-between max-w-[1600px] mx-auto">
        <span>{joinParts([`${SOCIETY.name} HOUSING SOCIETY ${SOCIETY.reg}`, SOCIETY.building, SOCIETY.addressLines[0], SOCIETY.city, SOCIETY.regDate ? `EST ${SOCIETY.regDate.slice(-4)}` : ""])}</span>
        <span>Logged in: {who}{isCommittee ? " • Committee" : isTenant ? " • Tenant" : " • Resident"}</span>
      </footer>
    </div>
    </LegalFullGate>
  );
}

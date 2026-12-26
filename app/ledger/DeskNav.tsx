"use client";
// Desktop left menu (5 Dec 2026): always visible next to the page, grouped like the phone tiles; the red numbers are the same as on the home.
// Entries come from lib/deskMenu.ts (pure). Phones do not use this: they keep the tile home.
import type { DeskGroup } from "@/lib/deskMenu";
import type { Tile } from "@/lib/phoneMenu";
import { Icon } from "./PhoneHome";

export default function DeskNav({ groups, activeKey, homeActive, onHome, onOpen, badges }: {
  groups: DeskGroup[]; activeKey: string | null; homeActive: boolean; onHome: () => void; onOpen: (t: Tile) => void; badges?: Record<string, number>;
}) {
  const row = (on: boolean) => `w-full min-h-[40px] flex items-center gap-3 px-3 text-left text-[13px] font-semibold border-l-[3px] ${on ? "bg-[var(--navy)] text-white border-[var(--gold)]" : "border-transparent hover:bg-[var(--bg-soft)] text-[var(--navy)]"}`;
  return (
    <nav aria-label="Main menu" className="glass-nav md:sticky md:top-[76px] self-start min-w-0 bg-[var(--surface)] border border-[var(--border)] md:max-h-[calc(100vh-92px)] overflow-y-auto">
      <button type="button" onClick={onHome} aria-current={homeActive ? "page" : undefined} className={row(homeActive)}>
        <Icon name="home" className="h-[18px] w-[18px] shrink-0" /><span className="min-w-0 truncate">Home overview</span>
      </button>
      {groups.map((g) => (
        <div key={g.title} className="pt-3">
          <div className="px-3 pb-1 mono text-[10px] font-bold tracking-[0.16em] text-[var(--gold-ink)] uppercase">{g.title}</div>
          {g.items.map((t) => { const on = activeKey === t.key; const n = badges?.[t.key] || 0; return (
            <button key={t.key} type="button" onClick={() => onOpen(t)} aria-current={on ? "page" : undefined} className={row(on)}>
              <Icon name={t.icon} className="h-[18px] w-[18px] shrink-0" />
              <span className="min-w-0 flex-1 truncate">{t.label}</span>
              {n > 0 && <span className="shrink-0 min-w-[20px] h-[20px] px-1 rounded-full bg-red-600 text-white text-[11px] leading-[20px] text-center font-bold" aria-label={`${n} waiting`}>{n}</span>}
            </button>); })}
        </div>
      ))}
      <div className="h-3" />
    </nav>
  );
}

"use client";
// The tower filter row at the top (5 Dec 2026: computers too, because the towers panel now shows only on the Society cover).
// On phones the panel sits at the bottom of the page; this row puts the filter at the top of the screens that use the filter (Flat Index, Reports, Directory).
import { filterName } from "@/lib/society";
import type { Ctx } from "./ctx";

export default function ScopeChips({ ctx, count }: { ctx: Ctx; count?: number }) {
  const { flats, categories, towerFilter, setTowerFilter, setSearch } = ctx;
  const towers = Array.from(new Set(flats.map((f) => f.tower).filter(Boolean))).sort() as string[];
  return (
    <div className="space-y-1.5" data-testid="scope-chips">
      <div className="flex flex-wrap gap-2">
        {["ALL", ...towers, "COMMITTEE"].map((t) => {
          const on = towerFilter === t;
          return (
            <button key={t} onClick={() => { setTowerFilter(t); setSearch(""); }}
              className={`mono text-[12px] font-bold px-3.5 py-2.5 rounded-[3px] border ${on ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-[var(--surface)] border-[var(--border)]"}`}>
              {t === "ALL" ? "ALL" : t === "COMMITTEE" ? "★ COMMITTEE" : `TOWER ${t}`}
            </button>
          );
        })}
      </div>
      {count !== undefined && (
        <div className="mono text-[11px] opacity-70 px-1">Showing: <b>{filterName(towerFilter, categories)}</b> • {count} flat{count === 1 ? "" : "s"}</div>
      )}
    </div>
  );
}

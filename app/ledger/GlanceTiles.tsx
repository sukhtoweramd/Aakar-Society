"use client";
// Committee home on computers: four plain numbers (flats, rented, people, upcoming events). Each tile only OPENS a screen. A failed read shows a dash.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { flatGlance, isUpcoming } from "@/lib/glance";
import type { Tile } from "@/lib/phoneMenu";
import type { Ctx } from "./ctx";

const indiaToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export default function GlanceTiles({ ctx, onOpen }: { ctx: Ctx; onOpen: (t: Tile) => void }) {
  const [people, setPeople] = useState<number | null | "x">(null);
  const [events, setEvents] = useState<number | null | "x">(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const m = await supabase.from("members").select("id", { count: "exact", head: true });
        if (live) setPeople(m.error || m.count == null ? "x" : m.count);
        const e = await supabase.from("events").select("event_date,end_date").limit(1000);
        if (live) setEvents(e.error ? "x" : (e.data || []).filter((x: any) => isUpcoming(x, indiaToday())).length);
      } catch { if (live) { setPeople((p) => (p === null ? "x" : p)); setEvents((p) => (p === null ? "x" : p)); } }
    })();
    return () => { live = false; };
  }, []);
  const g = flatGlance(ctx.flats);
  const show = (v: number | null | "x") => (v === null ? "…" : v === "x" ? "–" : String(v));
  const tiles: { k: string; n: string; label: string; tab: Tile["tab"]; icon: Tile["icon"] }[] = [
    { k: "flats", n: String(g.total), label: g.ownerMissing ? `Flats • ${g.ownerMissing} without owner name` : "Flats", tab: "INDEX", icon: "grid" },
    { k: "rented", n: String(g.rented), label: "Rented flats", tab: "INDEX", icon: "grid" },
    { k: "people", n: show(people), label: "People in family lists", tab: "DIRECTORY", icon: "people" },
    { k: "events", n: show(events), label: "Upcoming events", tab: "EVENTS", icon: "calendar" },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {tiles.map((t) => (
        <button key={t.k} type="button" onClick={() => onOpen({ key: "glance-" + t.k, label: t.label, icon: t.icon, tab: t.tab })}
          className="min-w-0 text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold)] p-3 min-h-[44px]">
          <div className="serif text-[28px] font-[800] leading-none text-[var(--navy)]">{t.n}</div>
          <div className="mono text-[10px] tracking-[0.08em] opacity-70 mt-1 leading-snug">{t.label.toUpperCase()}</div>
        </button>
      ))}
    </div>
  );
}

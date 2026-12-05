// Desktop left menu (5 Dec 2026): the same screens as the phone tiles, grouped like a sidebar. Pure lists (no database or browser code), so tests can load it.
// Which screens a login may open is still decided by the database rules and by ADMIN -> MEMBER SCREENS (`allowed`); this only decides which entries are drawn.
import { committeeMenu, memberMenu, tenantMenu, type Tile } from "./phoneMenu";
import type { Tab } from "../app/ledger/ctx";

export type DeskGroup = { title: string; items: Tile[] };

/** "POLL RESULT" -> "Poll result". */
export const niceLabel = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);
const nice = (t: Tile): Tile => ({ ...t, label: niceLabel(t.label) });

export function deskGroups(o: { kind: "committee" | "member" | "tenant"; homeFlat: boolean; allowed: Tab[] }): DeskGroup[] {
  if (o.kind === "committee") {
    const m = committeeMenu({ homeFlat: o.homeFlat });
    const mine = m.work.filter((t) => t.key === "MYFLAT");
    const work = m.work.filter((t) => t.key !== "MYFLAT");
    return [
      ...(mine.length ? [{ title: "Personal flat", items: mine.map(nice) }] : []),
      { title: "Committee workspace", items: work.map(nice) },
      { title: "Society & community", items: m.society.map(nice) },
    ];
  }
  const m = o.kind === "tenant" ? tenantMenu({ allowed: o.allowed }) : memberMenu({ rented: false, allowed: o.allowed, openActions: 0 });
  const flat: Tile = { key: "DETAIL", label: "My flat", icon: "home", tab: "DETAIL" };
  return [
    { title: "Personal flat", items: [flat] },
    ...(m.society.length ? [{ title: "Society & community", items: m.society.map(nice) }] : []),
  ];
}

// Acceptance audit (PR 6, 29 Nov 2026). Pure helpers, no supabaseClient: who has accepted which version of which document, and who still has to.
// Input comes from the server route /api/legal-audit (society owner only); nothing here reads a database.
export type AuditDoc = { doc_key: string; version: number; title: string; status: string; required_at: string; audience: string[] };
export type AuditLogin = { id: string; email: string; role: string; flat_id: string | null; isOwner: boolean };
export type AuditAcceptance = { user_id: string; doc_key: string; version: number; accepted_at: string };

export type PendingItem = { doc_key: string; title: string; version: number; hadOlder: boolean };
export type AuditRow = { id: string; login: string; role: string; flat_id: string | null; due: number; accepted: number; pending: PendingItem[]; last_at: string | null; done: { doc_key: string; title: string; version: number; accepted_at: string }[] };
export type AuditDocSummary = { doc_key: string; title: string; version: number; required_at: string; due: number; accepted: number };
export type Audit = { docs: AuditDocSummary[]; rows: AuditRow[]; totals: { logins: number; complete: number; pending: number } };

/** The newest PUBLISHED version of each document (older versions only matter for "accepted an older one"). */
export function latestPublished(docs: AuditDoc[]): AuditDoc[] {
  const best = new Map<string, AuditDoc>();
  for (const d of docs) if (d.status === "published" && (!best.get(d.doc_key) || d.version > best.get(d.doc_key)!.version)) best.set(d.doc_key, d);
  return Array.from(best.values()).sort((a, b) => a.doc_key.localeCompare(b.doc_key));
}

/** The audiences a login counts as: its own role, plus society_admin for the society owner (same rule as the database function my_legal_status()). */
export const audiencesOf = (l: Pick<AuditLogin, "role" | "isOwner">): string[] => [l.role, ...(l.isOwner ? ["society_admin"] : [])];

export const dueFor = (l: Pick<AuditLogin, "role" | "isOwner">, latest: AuditDoc[]): AuditDoc[] => {
  const aud = audiencesOf(l);
  return latest.filter((d) => d.audience.some((a) => aud.includes(a)));
};

export function buildAudit(docs: AuditDoc[], logins: AuditLogin[], acceptances: AuditAcceptance[]): Audit {
  const latest = latestPublished(docs);
  const byUser = new Map<string, AuditAcceptance[]>();
  for (const a of acceptances) { const l = byUser.get(a.user_id) || []; l.push(a); byUser.set(a.user_id, l); }
  const counts = new Map<string, { due: number; accepted: number }>(latest.map((d) => [d.doc_key, { due: 0, accepted: 0 }]));
  const rows: AuditRow[] = logins.map((l) => {
    const mine = byUser.get(l.id) || [];
    const due = dueFor(l, latest);
    const pending: PendingItem[] = [], done: AuditRow["done"] = [];
    for (const d of due) {
      const c = counts.get(d.doc_key)!; c.due++;
      const hit = mine.find((a) => a.doc_key === d.doc_key && a.version === d.version);
      if (hit) { c.accepted++; done.push({ doc_key: d.doc_key, title: d.title, version: d.version, accepted_at: hit.accepted_at }); }
      else pending.push({ doc_key: d.doc_key, title: d.title, version: d.version, hadOlder: mine.some((a) => a.doc_key === d.doc_key && a.version < d.version) });
    }
    const dates = done.map((x) => x.accepted_at).sort();
    return { id: l.id, login: l.email, role: l.isOwner ? "owner" : l.role, flat_id: l.flat_id, due: due.length, accepted: done.length, pending, done, last_at: dates.length ? dates[dates.length - 1] : null };
  }).sort((a, b) => (b.pending.length - a.pending.length) || (a.flat_id || a.login).localeCompare(b.flat_id || b.login, undefined, { numeric: true }));
  return {
    docs: latest.map((d) => ({ doc_key: d.doc_key, title: d.title, version: d.version, required_at: d.required_at, ...counts.get(d.doc_key)! })),
    rows,
    totals: { logins: rows.length, complete: rows.filter((r) => r.due > 0 && !r.pending.length).length, pending: rows.filter((r) => r.pending.length).length },
  };
}

/** A spreadsheet opens "=..." / "+..." / "-..." / "@..." text as a formula: such cells get a leading apostrophe. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One line per login and document due: login, role, flat, document, version, status, accepted_at (UTC). Records only; no names or phone numbers exist in this data. */
export function auditCsv(audit: Audit): string {
  const head = ["login", "role", "flat", "document", "version", "status", "accepted_at_utc"];
  const lines = [head.join(",")];
  for (const r of audit.rows) {
    for (const d of r.done) lines.push([r.login, r.role, r.flat_id || "", d.title, d.version, "accepted", d.accepted_at].map(csvCell).join(","));
    for (const p of r.pending) lines.push([r.login, r.role, r.flat_id || "", p.title, p.version, p.hadOlder ? "older version accepted, new one pending" : "pending", ""].map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/** The flats (flat and tenant logins) that still have something to accept, sorted. Committee / owner logins are not listed here. */
export function pendingFlats(audit: Audit): string[] {
  const out = new Set<string>();
  for (const r of audit.rows) if (r.pending.length && (r.role === "flat" || r.role === "tenant") && r.flat_id) out.add(r.flat_id);
  return Array.from(out).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** A message the owner can paste into the society's WhatsApp group. Says what to do, never names a person; lists flat numbers only. */
export function reminderText(societyShort: string, url: string, flats: string[]): string {
  const list = flats.length ? `\n\nFlats still to do: ${flats.join(", ")}.` : "";
  return `${societyShort}: please log in to the society app${url ? ` (${url})` : ""} and read and accept the Application Terms and the Society Privacy Notice. It takes a minute and is asked once, and again only if a document changes.${list}`;
}

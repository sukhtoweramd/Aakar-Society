// Society onboarding agreement (PR 4, 29 Nov 2026). Pure helpers over rows of legal_documents and legal_acceptances (no supabaseClient, so tests can import this file).
// A society is "onboarded" when its owner has accepted the latest PUBLISHED version of every document that is due at onboarding.
// No published onboarding document (or the legal tables not installed) = nothing is due, nothing is blocked.
export type OnboardingDoc = { doc_key: string; version: number; title: string };
export type AcceptanceRow = { doc_key: string; version: number; accepted_at?: string | null };

/** The latest published version of each document that is due at onboarding. Anything that is not a valid row is ignored. */
export function dueOnboardingDocs(rows: unknown): OnboardingDoc[] {
  if (!Array.isArray(rows)) return [];
  const latest = new Map<string, OnboardingDoc>();
  for (const r of rows as any[]) {
    if (!r || typeof r.doc_key !== "string" || typeof r.version !== "number" || r.status !== "published" || r.required_at !== "onboarding") continue;
    const cur = latest.get(r.doc_key);
    if (!cur || r.version > cur.version) latest.set(r.doc_key, { doc_key: r.doc_key, version: r.version, title: String(r.title || r.doc_key) });
  }
  return Array.from(latest.values()).sort((a, b) => a.doc_key.localeCompare(b.doc_key));
}

/** The due documents that this society has not accepted yet (an acceptance of an older version does not count). */
export function pendingOnboarding(docs: OnboardingDoc[], accepted: AcceptanceRow[] | null | undefined): OnboardingDoc[] {
  const have = new Set((accepted || []).map((a) => `${a.doc_key}@${a.version}`));
  return docs.filter((d) => !have.has(`${d.doc_key}@${d.version}`));
}

export type OnboardingState = { state: "none" | "pending" | "accepted"; due: number; accepted: number; latest_at: string | null; versions: { doc_key: string; version: number; title: string }[] };

/** One society's state for the product owner page: counts, versions and the latest date only, never who accepted. */
export function onboardingState(docs: OnboardingDoc[], accepted: AcceptanceRow[] | null | undefined): OnboardingState {
  if (!docs.length) return { state: "none", due: 0, accepted: 0, latest_at: null, versions: [] };
  const pending = pendingOnboarding(docs, accepted);
  const done = docs.filter((d) => !pending.includes(d));
  const dates = (accepted || []).filter((a) => done.some((d) => d.doc_key === a.doc_key && d.version === a.version)).map((a) => a.accepted_at || "").filter(Boolean).sort();
  return { state: pending.length ? "pending" : "accepted", due: docs.length, accepted: done.length, latest_at: dates.length ? dates[dates.length - 1] : null, versions: docs.map((d) => ({ doc_key: d.doc_key, version: d.version, title: d.title })) };
}

/** What a committee login is told when the server refuses (it says who must act, and what is blocked until then). */
export function onboardingMessage(pending: OnboardingDoc[]): string {
  const names = pending.map((d) => d.title).join(" and the ");
  return `The society owner must first read and accept the ${names}. The owner sees it right after logging in. Until then logins cannot be created and GO LIVE is blocked.`;
}

// What a login still has to accept (PR 3, 29 Nov 2026). Pure helpers over the answer of the database function my_legal_status() (no supabaseClient).
export type LegalStatusItem = { doc_key: string; version: number; title: string; required_at?: string; accepted: boolean; accepted_at?: string | null };

/** The documents due now that this login has not accepted yet: first-login documents for every login, and (PR 4) the onboarding agreement for the society owner, whom the database lists it for.
 *  Anything unreadable counts as "nothing to ask" (the database gate is the real lock). */
export function pendingDocs(items: unknown): LegalStatusItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter((i): i is LegalStatusItem => !!i && typeof i === "object" && typeof (i as any).doc_key === "string" && typeof (i as any).version === "number"
    && (i as any).accepted === false && ["first_login", "onboarding"].includes((i as any).required_at ?? "first_login"));
}
export const needsAcceptance = (items: unknown) => pendingDocs(items).length > 0;

/** Is any of the pending documents the onboarding agreement (accepted by the owner on behalf of the society)? */
export const hasOnboarding = (items: LegalStatusItem[]) => items.some((i) => i.required_at === "onboarding");

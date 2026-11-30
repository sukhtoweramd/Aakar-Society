// Server side of the acceptance audit (PR 6). Society owner only (the route checks). The server key skips the database wall, so every society table
// query names the society; logins come from societyUsers / memberships (never all logins of the project). Reads ids, emails, roles, flat ids and
// acceptance records only: no names, phone numbers or family details.
import type { SupabaseClient } from "@supabase/supabase-js";
import { membershipsOf, societyUsers, societyCommittee } from "./mainAdmin";
import { buildAudit, type Audit, type AuditAcceptance, type AuditDoc, type AuditLogin } from "./legalAudit";

export type AuditResult = { audit: Audit | null; installed: boolean };

export async function readAudit(admin: SupabaseClient, society: string): Promise<AuditResult> {
  const docs = await admin.from("legal_documents").select("doc_key, version, title, status, required_at, audience");
  if (docs.error) return { audit: null, installed: false };   // LG_01 not run on this database
  const [users, memberships, committee] = await Promise.all([societyUsers(admin, society), membershipsOf(admin), societyCommittee(admin, society)]);
  const role = new Map(memberships.filter((m) => m.society_id.toLowerCase() === society.toLowerCase()).map((m) => [m.user_id, String(m.role)]));
  const logins: AuditLogin[] = users.map((u) => {
    const meta: any = u.app_metadata || {};
    return { id: u.id, email: u.email || "", role: role.get(u.id) || "", flat_id: meta.flat_id || meta.tenant_flat || null, isOwner: u.id === committee.ownerId };
  }).filter((l) => l.role);
  const acceptances: AuditAcceptance[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("legal_acceptances").select("user_id, doc_key, version, accepted_at").eq("society_id", society).range(from, from + 999);
    if (error) throw new Error("Could not read the acceptances: " + error.message);
    acceptances.push(...((data || []) as AuditAcceptance[]));
    if (!data || data.length < 1000) break;
  }
  return { audit: buildAudit((docs.data || []) as AuditDoc[], logins, acceptances), installed: true };
}

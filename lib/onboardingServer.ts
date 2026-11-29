// Server side of the society onboarding agreement (PR 4). Reads with the server key, so every query names the society.
// Used by the routes that create logins (/api/committee add, /api/residents create and tenant_create) and by GO LIVE (/api/docs).
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dueOnboardingDocs, onboardingMessage, pendingOnboarding, type OnboardingDoc } from "./onboarding";
import { logAccess } from "./backup";

/** The agreements this society still has to accept. [] = none due, or the legal tables are not installed on this database. A failure to read the acceptances throws (a gate fails closed). */
export async function onboardingPending(admin: SupabaseClient, society: string): Promise<OnboardingDoc[]> {
  const docs = await admin.from("legal_documents").select("doc_key, version, title, status, required_at").eq("status", "published").eq("required_at", "onboarding");
  if (docs.error) return [];   // LG_01 not run on this database: nothing to ask
  const due = dueOnboardingDocs(docs.data);
  if (!due.length) return [];
  const acc = await admin.from("legal_acceptances").select("doc_key, version, accepted_at").eq("society_id", society).in("doc_key", due.map((d) => d.doc_key));
  if (acc.error) throw new Error("Could not check the onboarding agreement: " + acc.error.message);
  return pendingOnboarding(due, acc.data as any[]);
}

/** null = go ahead. Otherwise the refusal to return from the route (403) after writing it to the access log. */
export async function requireOnboarding(admin: SupabaseClient, society: string, actor: string, action: string, target = ""): Promise<NextResponse | null> {
  const pending = await onboardingPending(admin, society);
  if (!pending.length) return null;
  await logAccess(admin, actor, "refused_onboarding_" + action, target, pending.map((d) => `${d.doc_key} v${d.version}`).join(", "), society);
  return NextResponse.json({ error: onboardingMessage(pending), onboarding: true }, { status: 403 });
}

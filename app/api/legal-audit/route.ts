// Acceptance audit: who accepted which version of which legal document, and who still has to (PR 6).
// GET → the society's audit. GET ?export=1 → the same, and the export is written to the access log (the screen then builds the CSV).
// SOCIETY OWNER ONLY, checked here (not just a hidden tile): the list holds every login's email and flat id.
import { NextRequest, NextResponse } from "next/server";
import { getAdminClient, getAuthedClient } from "@/lib/serverAuth";
import { societyOfCaller } from "@/lib/memberships";
import { isMainAdminUser } from "@/lib/mainAdmin";
import { logAccess } from "@/lib/backup";
import { readAudit } from "@/lib/legalAuditServer";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const me = await getAuthedClient(req);
  if (!me) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  if (!me.isCommittee) return NextResponse.json({ error: "Committee only." }, { status: 403 });
  const admin = getAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SECRET_KEY is not set in Vercel environment variables." }, { status: 500 });
  try {
    const society = await societyOfCaller(admin, me.userId);
    if (!(await isMainAdminUser(admin, me.userId))) return NextResponse.json({ error: "Only the main admin login can see who accepted the documents." }, { status: 403 });
    const r = await readAudit(admin, society);
    if (req.nextUrl.searchParams.get("export") && r.audit) await logAccess(admin, me.email, "legal_audit_exported", `${r.audit.rows.length} logins`, "", society);
    return NextResponse.json(r);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

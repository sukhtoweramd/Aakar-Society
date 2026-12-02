import ConsentAnswer from "./ConsentAnswer";
import { secretFromParam } from "@/lib/consentRules";

// Public page opened from a link the head of family sent (adult consent, LG_06). No login. The secret is checked by the database only.
export const metadata = { title: "Your choice", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  return <ConsentAnswer secret={secretFromParam(secret)} />;
}

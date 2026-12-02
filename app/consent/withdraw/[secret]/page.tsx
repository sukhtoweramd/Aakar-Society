import WithdrawConsent from "./WithdrawConsent";
import { secretFromParam } from "@/lib/consentRules";

// Public page: the adult stops sharing with the address they got after agreeing (LG_06). No login.
export const metadata = { title: "Stop sharing", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  return <WithdrawConsent secret={secretFromParam(secret)} />;
}

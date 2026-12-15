import { PhaseNotice } from "@/components/phase-notice";
import { NAV } from "@/lib/nav";

export const metadata = { title: NAV.find((n) => n.href === "/briefings")!.label };

export default function Page() {
  return <PhaseNotice href="/briefings" />;
}

import { PhaseNotice } from "@/components/phase-notice";
import { NAV } from "@/lib/nav";

export const metadata = { title: NAV.find((n) => n.href === "/alerts")!.label };

export default function Page() {
  return <PhaseNotice href="/alerts" />;
}

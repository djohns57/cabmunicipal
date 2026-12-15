import { PhaseNotice } from "@/components/phase-notice";
import { NAV } from "@/lib/nav";

export const metadata = { title: NAV.find((n) => n.href === "/development")!.label };

export default function Page() {
  return <PhaseNotice href="/development" />;
}

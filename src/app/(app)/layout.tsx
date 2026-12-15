import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/auth/session";
import { CURRENT_PHASE } from "@/lib/phases";
import { logout } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <Sidebar email={user.email} currentPhase={CURRENT_PHASE} logout={logout} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">{children}</div>
      </main>
    </div>
  );
}

import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-950 px-4">
      <div className="w-full max-w-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#e9c46a]">Harrisburg · Cabarrus County</p>
        <h1 className="mt-2 font-serif text-3xl text-paper">Municipal Intelligence</h1>
        <p className="mt-2 text-sm text-ink-300">Private analyst workspace. Authorized access only.</p>
        <div className="mt-8 rounded-xl border border-ink-800 bg-ink-900/60 p-6">
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}

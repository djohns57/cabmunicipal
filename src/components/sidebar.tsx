"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bell, CalendarDays, Construction, Database, GitBranch, Landmark, LayoutDashboard,
  LogOut, Megaphone, Menu, Newspaper, Radar, Search, Settings, X, type LucideIcon,
} from "lucide-react";
import { NAV } from "@/lib/nav";

const ICONS: Record<string, LucideIcon> = {
  Bell, CalendarDays, Construction, Database, GitBranch, Landmark, LayoutDashboard,
  Megaphone, Newspaper, Radar, Search, Settings,
};

export function Sidebar({ email, currentPhase, logout }: { email: string; currentPhase: number; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV.map((item) => {
        const Icon = ICONS[item.icon];
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const pending = item.phase > currentPhase;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
              active ? "bg-ink-800 text-paper" : "text-ink-300 hover:bg-ink-900 hover:text-paper"
            }`}
          >
            <Icon className={`size-4 shrink-0 ${active ? "text-[#e9c46a]" : ""}`} aria-hidden />
            <span className="flex-1">{item.label}</span>
            {pending ? (
              <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold text-ink-400" title={`Operational in Phase ${item.phase}`}>
                P{item.phase}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-800 bg-ink-950 px-4 py-3 lg:hidden">
        <span className="font-serif text-lg text-paper">Municipal Intelligence</span>
        <button onClick={() => setOpen((v) => !v)} aria-label="Toggle navigation" className="text-paper">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </header>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-ink-950 py-5 transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 pb-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#e9c46a]">Harrisburg · Cabarrus</p>
          <p className="mt-1 font-serif text-xl leading-tight text-paper">Municipal Intelligence</p>
        </div>
        {nav}
        <div className="mt-4 border-t border-ink-800 px-6 pt-4">
          <p className="truncate text-xs text-ink-400">{email}</p>
          <form action={logout}>
            <button className="mt-2 flex items-center gap-2 text-xs text-ink-300 hover:text-paper">
              <LogOut className="size-3.5" /> Sign out
            </button>
          </form>
        </div>
      </aside>
      {open ? <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} /> : null}
    </>
  );
}

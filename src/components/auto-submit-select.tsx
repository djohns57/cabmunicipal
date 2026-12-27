"use client";
import type { ReactNode } from "react";

/** A <select> that submits its GET form when changed (filters without a button). */
export function AutoSubmitSelect({ name, defaultValue, label, children }: { name: string; defaultValue: string; label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-700">
      <span>{label}</span>
      <select
        name={name}
        defaultValue={defaultValue}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="rounded-lg border border-rule bg-white px-2 py-1.5 text-sm text-ink-950"
      >
        {children}
      </select>
    </label>
  );
}

"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Email</span>
        <input
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
          className="mt-1 w-full rounded-md border border-ink-700 bg-ink-900 px-3 py-2 text-paper outline-none focus:border-ink-300"
        />
      </label>
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-md border border-ink-700 bg-ink-900 px-3 py-2 text-paper outline-none focus:border-ink-300"
        />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-red-300">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-[#e9c46a] px-3 py-2 font-semibold text-ink-950 transition hover:bg-[#f0d28a] disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

import Link from "next/link";

export const metadata = { title: "About" };

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-ink-950">
      <h1 className="font-serif text-3xl">Cabarrus Municipal Intelligence</h1>
      <p className="mt-4 text-sm leading-relaxed">
        A private, single-user tool that follows public notices, meetings and announcements from the Town of Harrisburg and Cabarrus
        County, North Carolina, and emails its owner a daily briefing. It is not a public service and has no sign-up.
      </p>
      <p className="mt-6 flex gap-4 text-sm">
        <Link className="underline" href="/privacy">Privacy policy</Link>
        <Link className="underline" href="/login">Owner sign-in</Link>
      </p>
    </main>
  );
}

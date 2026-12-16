import { notFound } from "next/navigation";
import { label } from "@/components/source-status";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export default async function BriefingPage({ params }: { params: Promise<{ date: string }> }) {
  await requireUser();
  const { date } = await params;
  const b = await db.briefing.findUnique({ where: { briefingDate: date } });
  if (!b) notFound();
  const errors = (b.validationErrors as string[] | null) ?? [];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`Briefing · ${label(b.status)}`} title={b.subject ?? date} />
      {errors.length ? (
        <ul className="rounded bg-critical/10 px-4 py-3 text-sm text-critical">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
      ) : null}
      {/* Text version shown; the HTML email body is generated from the same data. */}
      <pre className="whitespace-pre-wrap rounded-xl border border-rule bg-white p-5 font-sans text-sm leading-relaxed">{b.text}</pre>
    </div>
  );
}

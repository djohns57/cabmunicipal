import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { formatEastern } from "@/lib/time/eastern";
import { label } from "./source-status";
import { EmptyState } from "./ui";

export const ISSUE_LIST_INCLUDE = {
  area: { select: { name: true } },
  _count: { select: { links: { where: { matchStatus: "CONFIRMED" } } } },
} satisfies Prisma.IssueInclude;

type Row = Prisma.IssueGetPayload<{ include: typeof ISSUE_LIST_INCLUDE }>;

export function IssueList({ issues, empty }: { issues: Row[]; empty: string }) {
  if (issues.length === 0) return <EmptyState title={empty}>Issues are opened automatically when analyzed documents describe an ongoing matter.</EmptyState>;
  return (
    <div className="overflow-x-auto rounded-xl border border-rule bg-white">
      <table className="min-w-full text-sm">
        <thead className="border-b border-rule bg-paper/60 text-left text-xs uppercase tracking-wider text-ink-400">
          <tr>
            <th className="px-4 py-3">Issue</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Next milestone</th>
            <th className="px-4 py-3">Updated</th>
            <th className="px-4 py-3">Sources</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {issues.map((i) => (
            <tr key={i.id}>
              <td className="px-4 py-3">
                <Link href={`/issues/${i.reference}`} className="font-medium hover:underline">{i.title}</Link>
                <p className="text-xs text-ink-400">{i.reference} · {label(i.category)} · {i.area?.name ?? "—"}{i.locationText ? ` · ${i.locationText}` : ""}</p>
              </td>
              <td className="px-4 py-3 capitalize">{label(i.status)}</td>
              <td className="px-4 py-3 text-xs">{i.nextMilestone ? `${i.nextMilestone}${i.nextMilestoneAt ? ` (${formatEastern(i.nextMilestoneAt)})` : ""}` : "—"}</td>
              <td className="px-4 py-3 text-xs">{formatEastern(i.lastUpdatedAt)}</td>
              <td className="px-4 py-3 tabular-nums">{i._count.links}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

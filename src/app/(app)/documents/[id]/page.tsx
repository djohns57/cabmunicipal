import Link from "next/link";
import { notFound } from "next/navigation";
import { label } from "@/components/source-status";
import { PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const doc = await db.document.findUnique({
    where: { id },
    include: {
      source: true,
      duplicateOf: { select: { id: true, title: true } },
      versions: { orderBy: { retrievedAt: "desc" }, select: { id: true, retrievedAt: true, contentHash: true, mimeType: true, byteSize: true, blobUrl: true, extractionStatus: true, extractionError: true } },
      latestVersion: true,
    },
  });
  if (!doc) notFound();
  const v = doc.latestVersion;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${label(doc.kind)} · ${doc.source.name}`}
        title={doc.title}
        description="Source document as retrieved. This is the official text, not analysis; any AI analysis of it is listed separately in the Intelligence Feed."
      />
      {v?.extractorVersion?.startsWith("ocr") ? (
        <p className="rounded bg-unverified-bg px-3 py-2 text-sm text-unverified">
          This file is a scanned image. Its text below was read by OCR ({v.extractorVersion.split(" ")[1] ?? "AI model"}) and may contain misread words. Check the original file before quoting it.
        </p>
      ) : null}
      {doc.isTest ? <p className="rounded bg-unverified-bg px-3 py-2 text-sm text-unverified">Test record: not part of production intelligence.</p> : null}
      {doc.duplicateOf ? (
        <p className="text-sm text-ink-700">
          Same content as <Link className="underline" href={`/documents/${doc.duplicateOf.id}`}>{doc.duplicateOf.title}</Link>.
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="Extracted text">
            {v?.extractedText ? (
              <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-950">{v.extractedText}</pre>
            ) : (
              <p className="text-sm text-ink-700">No text: {v?.extractionError ?? "extraction pending"}</p>
            )}
          </Panel>
        </div>
        <Panel title="Provenance">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-ink-400">Official URL</dt><dd className="break-all"><a className="underline" href={doc.canonicalUrl} target="_blank" rel="noreferrer">{doc.canonicalUrl}</a></dd></div>
            <div><dt className="text-xs text-ink-400">Published</dt><dd>{doc.publishedAt ? formatEastern(doc.publishedAt) : "Not stated by source"}</dd></div>
            <div><dt className="text-xs text-ink-400">First seen</dt><dd>{formatEastern(doc.firstSeenAt)}</dd></div>
            <div><dt className="text-xs text-ink-400">Last seen at source</dt><dd>{formatEastern(doc.lastSeenAt)}</dd></div>
          </dl>
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-ink-400">Versions</h3>
          <ul className="mt-2 space-y-2 text-xs">
            {doc.versions.map((ver) => (
              <li key={ver.id}>
                {formatEastern(ver.retrievedAt)} · {ver.mimeType} · {ver.byteSize ? `${Math.round(ver.byteSize / 1024)} KB` : "—"}
                <span className="block font-mono text-ink-400">sha256 {ver.contentHash.slice(0, 16)}…</span>
                {ver.blobUrl ? <a className="underline" href={`/api/documents/${ver.id}/original`}>Archived original</a> : <span className="text-ink-400">Original not archived</span>}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

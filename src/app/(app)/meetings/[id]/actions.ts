"use server";

import { createHash } from "node:crypto";
import { head } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { blobPathname, recordingPrefix } from "@/lib/storage/recordings";
import { importRef, IMPORT_EXT, MAX_IMPORT_BYTES, parseTranscriptFile } from "@/lib/transcripts/import";
import { transcriptionModel } from "@/lib/transcripts/run";

/** Called by the browser after a recording finished uploading: queues it for transcription. */
export async function registerRecording(meetingId: string, blobUrl: string): Promise<{ ok: boolean; error?: string }> {
  const session = await requireUser();
  const pathname = blobPathname(blobUrl);
  if (!pathname.startsWith(recordingPrefix(meetingId))) return { ok: false, error: "That upload does not belong to this meeting." };
  try {
    await head(blobUrl);
  } catch {
    return { ok: false, error: "The upload could not be found in storage. Please try again." };
  }
  const model = transcriptionModel();
  await db.transcript.upsert({
    where: { meetingId_recordingUrl_model: { meetingId, recordingUrl: blobUrl, model } },
    update: {},
    create: { meetingId, recordingUrl: blobUrl, model, provider: "vercel-ai-gateway", origin: "upload", status: "PENDING" },
  });
  await audit({ actor: session.email, userId: session.sub, action: "recording.uploaded", entityType: "Meeting", entityId: meetingId, details: { pathname } });
  revalidatePath(`/meetings/${meetingId}`);
  return { ok: true };
}

/** Stores a transcript file the owner made elsewhere (.srt, .vtt, .sbv or .txt). */
export async function importTranscript(formData: FormData): Promise<void> {
  const session = await requireUser();
  const meetingId = String(formData.get("meetingId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File) || !IMPORT_EXT.test(file.name) || file.size === 0 || file.size > MAX_IMPORT_BYTES) return;
  if (!(await db.meeting.findUnique({ where: { id: meetingId }, select: { id: true } }))) return;
  const text = await file.text();
  const { segments, timed } = parseTranscriptFile(file.name, text);
  if (!segments.length) return;
  const hash = createHash("sha256").update(text).digest("hex");
  const name = file.name.replace(/[^\w .()-]+/g, "_").slice(0, 120);
  await db.transcript.upsert({
    where: { meetingId_recordingUrl_model: { meetingId, recordingUrl: importRef(name, hash), model: timed ? "imported-captions" : "imported-text" } },
    update: {},
    create: {
      meetingId, recordingUrl: importRef(name, hash), model: timed ? "imported-captions" : "imported-text", provider: "owner import",
      origin: "import", status: "COMPLETE", segments, durationSec: timed ? Math.round(segments.at(-1)?.end ?? 0) || null : null,
    },
  });
  await audit({ actor: session.email, userId: session.sub, action: "transcript.imported", entityType: "Meeting", entityId: meetingId, details: { file: name, segments: segments.length } });
  revalidatePath(`/meetings/${meetingId}`);
}

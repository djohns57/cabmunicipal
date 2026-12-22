"use client";

import { uploadPresigned } from "@vercel/blob/client";
import { useState } from "react";
import { registerRecording } from "./actions";

const ACCEPT = ".mp4,.m4a,.mp3,.wav,.mov,video/mp4,audio/*";

export function UploadRecording({ meetingId }: { meetingId: string }) {
  const [state, setState] = useState<{ phase: "idle" | "uploading" | "done" | "error"; pct?: number; msg?: string }>({ phase: "idle" });

  async function onFile(file: File | undefined) {
    if (!file) return;
    setState({ phase: "uploading", pct: 0 });
    try {
      const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-100);
      const blob = await uploadPresigned(`recordings/${meetingId}/${safe}`, file, {
        access: "private",
        handleUploadUrl: "/api/recordings/upload",
        clientPayload: meetingId,
        contentType: file.type || undefined,
        multipart: file.size > 50 * 1024 * 1024,
        onUploadProgress: (e) => setState({ phase: "uploading", pct: Math.round(e.percentage) }),
      });
      const res = await registerRecording(meetingId, blob.url);
      setState(res.ok ? { phase: "done" } : { phase: "error", msg: res.error });
    } catch (err) {
      setState({ phase: "error", msg: (err as Error).message });
    }
  }

  return (
    <div className="space-y-1 text-sm">
      <label className="font-medium">Upload a recording to transcribe (MP4, M4A, MP3 or WAV)</label>
      <input type="file" accept={ACCEPT} disabled={state.phase === "uploading"} onChange={(e) => onFile(e.target.files?.[0])} className="block text-sm" />
      {state.phase === "uploading" ? <p className="text-ink-700">Uploading… {state.pct ?? 0}%</p> : null}
      {state.phase === "done" ? <p className="text-fact">Uploaded. Transcription runs in the background, about 20 minutes of audio per few minutes; reload this page later.</p> : null}
      {state.phase === "error" ? <p className="text-critical">Upload failed: {state.msg}</p> : null}
    </div>
  );
}

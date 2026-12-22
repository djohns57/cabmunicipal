// Recordings the owner uploads for transcription live in the private Blob store
// under recordings/<meetingId>/. The browser uploads straight to Blob with a
// short-lived presigned URL (OIDC, no read-write token), and ffmpeg reads the
// file back through a short-lived signed GET URL.
import "server-only";
import { issueSignedToken, presignUrl } from "@vercel/blob";

export const RECORDING_TYPES = ["video/mp4", "audio/mp4", "audio/x-m4a", "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "video/quicktime"];
export const MAX_RECORDING_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

export function recordingPrefix(meetingId: string) {
  return `recordings/${meetingId}/`;
}

/** Pathname inside the store for a Blob URL. */
export function blobPathname(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

export async function putToken(pathname: string) {
  return issueSignedToken({
    pathname,
    operations: ["put"],
    validUntil: Date.now() + 2 * 3600_000,
    allowedContentTypes: RECORDING_TYPES,
    maximumSizeInBytes: MAX_RECORDING_BYTES,
  });
}

/** A signed URL that reads a private recording for the next two hours. */
export async function signedReadUrl(blobUrl: string): Promise<string> {
  const pathname = blobPathname(blobUrl);
  const validUntil = Date.now() + 2 * 3600_000;
  const token = await issueSignedToken({ pathname, operations: ["get", "head"], validUntil });
  return (await presignUrl(token, { operation: "get", pathname, validUntil, access: "private" })).presignedUrl;
}

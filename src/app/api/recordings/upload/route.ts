// Issues a presigned upload URL for a meeting recording (signed-in owner only).
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/lib/auth/token";
import { SESSION_COOKIE } from "@/lib/auth/token";
import { db } from "@/lib/db";
import { MAX_RECORDING_BYTES, putToken, RECORDING_TYPES, recordingPrefix } from "@/lib/storage/recordings";

export async function POST(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await req.json()) as HandleUploadPresignedBody;
  if (body.type !== "blob.generate-presigned-url") return NextResponse.json({ error: "Unsupported" }, { status: 400 });
  try {
    const res = await handleUploadPresigned({
      body,
      request: req,
      // Completion is reported by the browser (registerRecording), not by a webhook.
      webhookPublicKey: "unused",
      async getSignedToken(pathname, clientPayload) {
        const meetingId = clientPayload ?? "";
        const meeting = await db.meeting.findUnique({ where: { id: meetingId }, select: { id: true } });
        if (!meeting || !pathname.startsWith(recordingPrefix(meetingId))) throw new Error("Upload is not for a known meeting");
        return {
          token: await putToken(pathname),
          urlOptions: { allowedContentTypes: RECORDING_TYPES, maximumSizeInBytes: MAX_RECORDING_BYTES, addRandomSuffix: true },
        };
      },
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

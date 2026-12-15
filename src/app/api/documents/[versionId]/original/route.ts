import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { verifySession, SESSION_COOKIE } from "@/lib/auth/token";
import { db } from "@/lib/db";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

// Streams an archived original from the private Blob store to the signed-in owner.
export async function GET(_req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !(await verifySession(token).catch(() => null))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { versionId } = await params;
  const version = await db.documentVersion.findUnique({ where: { id: versionId }, select: { blobUrl: true, mimeType: true } });
  if (!version?.blobUrl) return NextResponse.json({ error: "not found" }, { status: 404 });
  const blob = await get(version.blobUrl, { access: "private" });
  if (!blob) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new Response(blob.stream, {
    headers: {
      "content-type": version.mimeType ?? "application/octet-stream",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cache-control": "private, no-store",
    },
  });
}

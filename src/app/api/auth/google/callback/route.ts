import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/session";
import { exchangeCode } from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await requireUser();
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const expected = req.cookies.get("cmi_oauth_state")?.value ?? "";
  const done = (status: string) => {
    const res = NextResponse.redirect(new URL(`/settings?gmail=${status}`, req.url));
    res.cookies.delete({ name: "cmi_oauth_state", path: "/api/auth/google" });
    return res;
  };
  if (!expected || state.length !== expected.length || !timingSafeEqual(Buffer.from(state), Buffer.from(expected))) return done("bad-state");
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return done(req.nextUrl.searchParams.get("error") === "access_denied" ? "denied" : "error");
  try {
    const email = await exchangeCode(code, req.nextUrl.origin);
    await audit({ actor: session.email, userId: session.sub, action: "gmail.connected", details: { account: email } });
    return done("connected");
  } catch (err) {
    await audit({ actor: session.email, userId: session.sub, action: "gmail.connect_failed", details: { error: (err as Error).message.slice(0, 300) } });
    return done("error");
  }
}

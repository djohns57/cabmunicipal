"use server";

import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { createSession, destroySession } from "@/lib/auth/session";
import { db } from "@/lib/db";

const LoginInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

// `email` is echoed back so the form keeps it after React resets the form.
export type LoginState = { error?: string; email?: string };

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter your email and password." };
  const { email, password, next } = parsed.data;

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const allowedIp = await consumeRateLimit(`login:ip:${ip}`, 5, 15 * 60);
  const allowedGlobal = await consumeRateLimit("login:global", 30, 15 * 60);
  if (!allowedIp || !allowedGlobal) {
    await audit({ actor: email, action: "login.throttled", ip });
    return { error: "Too many attempts. Try again in 15 minutes.", email };
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || !(process.env.ADMIN_PASSWORD_HASH || process.env.ADMIN_PASSWORD)) {
    return { error: "Sign-in is not configured on this deployment.", email };
  }

  // Check the password before the email so timing does not reveal the email.
  const passwordOk = await checkPassword(password);
  if (!passwordOk || email !== adminEmail) {
    await audit({ actor: email, action: "login.failed", ip });
    return { error: "Email or password is incorrect.", email };
  }

  const user = await db.user.upsert({ where: { email }, update: {}, create: { email } });
  await createSession({ sub: user.id, email });
  await audit({ actor: email, userId: user.id, action: "login.succeeded", ip });
  redirect(safeNext(next));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/**
 * ADMIN_PASSWORD_HASH (bcrypt) wins when set. Otherwise ADMIN_PASSWORD, a
 * Vercel "sensitive" env var the owner sets in the dashboard, is compared in
 * constant time.
 */
async function checkPassword(password: string) {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (hash) return bcrypt.compare(password, hash);
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(password), digest(process.env.ADMIN_PASSWORD ?? ""));
}

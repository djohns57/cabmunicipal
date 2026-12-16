// Audio extraction for county-hosted meeting video. The static ffmpeg build
// crashes on its own HTTPS/DNS, so it reads through a loopback proxy where Node
// does TLS and forwards Range requests: ffmpeg seeks into the MP4 and reads only
// the bytes for the window it needs.
import "server-only";
import { spawn } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";
import { USER_AGENT } from "@/lib/sources/fetcher";
import { parseFfmpegDuration } from "./segments";

export type RangeProxy = { url: string; close: () => Promise<void> };

export async function startRangeProxy(target: string): Promise<RangeProxy> {
  const server = http.createServer(async (req, res) => {
    const headers: Record<string, string> = { "user-agent": USER_AGENT };
    if (req.headers.range) headers.range = String(req.headers.range);
    const controller = new AbortController();
    req.on("close", () => controller.abort());
    try {
      const up = await fetch(target, { headers, method: req.method === "HEAD" ? "HEAD" : "GET", signal: controller.signal });
      const out: Record<string, string> = {};
      for (const k of ["content-length", "content-range", "accept-ranges", "content-type"]) {
        const v = up.headers.get(k);
        if (v) out[k] = v;
      }
      res.writeHead(up.status, out);
      if (req.method === "HEAD" || !up.body) return void res.end();
      for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
        if (!res.write(chunk)) await new Promise((r) => res.once("drain", r));
      }
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/recording.mp4`,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

function run(args: string[], timeoutMs: number): Promise<{ code: number | null; stderr: string }> {
  if (!ffmpegPath) throw new Error("ffmpeg binary not available");
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath as unknown as string, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => { stderr = (stderr + d).slice(-8000); });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, stderr }); });
  });
}

export async function probeDuration(url: string): Promise<number> {
  const { stderr } = await run(["-hide_banner", "-i", url], 60_000);
  const d = parseFfmpegDuration(stderr);
  if (!d) throw new Error(`Could not read recording duration: ${stderr.slice(-300)}`);
  return d;
}

/** Mono 16 kHz MP3 at 32 kb/s for [start, start+len) seconds. */
export async function extractWindow(url: string, start: number, len: number): Promise<Uint8Array> {
  const out = path.join(tmpdir(), `win-${process.pid}-${start}-${Date.now()}.mp3`);
  try {
    const { code, stderr } = await run(
      ["-hide_banner", "-loglevel", "error", "-ss", String(start), "-t", String(len), "-i", url, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k", "-y", out],
      240_000,
    );
    if (code !== 0) throw new Error(`ffmpeg exited ${code}: ${stderr.slice(-300)}`);
    return new Uint8Array(await readFile(out));
  } finally {
    await rm(out, { force: true });
  }
}

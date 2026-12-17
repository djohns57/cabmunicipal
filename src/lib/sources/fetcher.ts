// Polite HTTP client for official sources: identifies itself, honors
// robots.txt, spaces requests per host, caps size and time, and reports
// bot-protection blocks as access failures instead of working around them.
import type { CheckOutcome } from "@/generated/prisma/client";
import { ALLOW_ALL, DISALLOW_ALL, isAllowed, parseRobots, type RobotsRules } from "./robots";

export const USER_AGENT =
  "CabarrusMunicipalIntelligence/0.2 (+monitoring of public government notices; single-user civic research)";
const PRODUCT_TOKEN = "CabarrusMunicipalIntelligence";
const TIMEOUT_MS = 25_000;
const MAX_BYTES = 40 * 1024 * 1024;

export class SourceAccessError extends Error {
  constructor(
    public outcome: Extract<CheckOutcome, "FAILED" | "BLOCKED_BY_ROBOTS" | "INACCESSIBLE">,
    message: string,
    public httpStatus?: number,
  ) {
    super(message);
  }
}

export type FetchedResource = {
  url: string;
  status: number;
  contentType: string;
  bytes: Uint8Array;
  text(): string;
};

type RawFetch = (url: string, init: RequestInit) => Promise<Response>;

export class PoliteFetcher {
  private robots = new Map<string, Promise<RobotsRules>>();
  private lastRequest = new Map<string, number>();

  constructor(
    private opts: { minDelayMs?: number; fetchImpl?: RawFetch; sleep?: (ms: number) => Promise<void> } = {},
  ) {}

  private async pace(host: string) {
    const delay = this.opts.minDelayMs ?? 2000;
    const last = this.lastRequest.get(host);
    const wait = last === undefined ? 0 : last + delay - Date.now();
    if (wait > 0) await (this.opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(wait);
    this.lastRequest.set(host, Date.now());
  }

  private raw(url: string, accept: string, timeoutMs = TIMEOUT_MS) {
    return (this.opts.fetchImpl ?? fetch)(url, {
      headers: { "user-agent": USER_AGENT, accept },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  }

  /** Whether robots.txt allows fetching this URL (for clients that fetch it themselves). */
  async allowed(url: string): Promise<boolean> {
    const target = new URL(url);
    return isAllowed(await this.rulesFor(target.origin), target.pathname + target.search);
  }

  private rulesFor(origin: string): Promise<RobotsRules> {
    let p = this.robots.get(origin);
    if (!p) {
      p = (async () => {
        await this.pace(new URL(origin).host);
        try {
          const res = await this.raw(`${origin}/robots.txt`, "text/plain");
          // RFC 9309: 4xx means no restrictions; 5xx or unreachable means assume disallow.
          if (res.status >= 400 && res.status < 500) return ALLOW_ALL;
          if (!res.ok) return DISALLOW_ALL;
          return parseRobots(await res.text(), PRODUCT_TOKEN);
        } catch {
          return DISALLOW_ALL;
        }
      })();
      this.robots.set(origin, p);
    }
    return p;
  }

  /** `timeoutMs` covers the whole download (default 25 s; large archive files need longer). */
  async get(url: string, accept = "*/*", opts: { timeoutMs?: number } = {}): Promise<FetchedResource> {
    const target = new URL(url);
    const rules = await this.rulesFor(target.origin);
    if (!isAllowed(rules, target.pathname + target.search)) {
      throw new SourceAccessError("BLOCKED_BY_ROBOTS", `robots.txt disallows ${target.pathname}`);
    }
    await this.pace(target.host);

    let res: Response;
    try {
      res = await this.raw(url, accept, opts.timeoutMs);
    } catch (err) {
      throw new SourceAccessError("FAILED", `Network error: ${(err as Error).message}`);
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const cloudflare =
        res.headers.has("cf-mitigated") ||
        /cloudflare/i.test(res.headers.get("server") ?? "") && /attention required|just a moment|cf-chl/i.test(body);
      if (cloudflare) {
        throw new SourceAccessError(
          "INACCESSIBLE",
          `Blocked by the site's Cloudflare bot protection (HTTP ${res.status}). Not circumvented.`,
          res.status,
        );
      }
      const akamai =
        /akamai/i.test(res.headers.get("server") ?? "") || /access denied[\s\S]*reference\s*#/i.test(body);
      if (akamai) {
        throw new SourceAccessError(
          "INACCESSIBLE",
          `Blocked by the site's Akamai edge protection (HTTP ${res.status}) for this server's network. Not circumvented.`,
          res.status,
        );
      }
      const outcome = [401, 403, 451].includes(res.status) ? "INACCESSIBLE" : "FAILED";
      const hint = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
      throw new SourceAccessError(
        outcome,
        `HTTP ${res.status} from ${target.host} (server: ${res.headers.get("server") ?? "unknown"})${hint ? `: ${hint}` : ""}`,
        res.status,
      );
    }

    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES) throw new SourceAccessError("FAILED", `Response too large (${declared} bytes)`, res.status);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      throw new SourceAccessError("FAILED", `Download interrupted: ${(err as Error).message}`, res.status);
    }
    if (bytes.byteLength > MAX_BYTES) throw new SourceAccessError("FAILED", `Response too large (${bytes.byteLength} bytes)`, res.status);

    return {
      url: res.url || url,
      status: res.status,
      contentType: (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(),
      bytes,
      text: () => new TextDecoder().decode(bytes),
    };
  }
}

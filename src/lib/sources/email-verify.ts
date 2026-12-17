// Pure checks for official email notices (tested without network).
// A notice is accepted only when Gmail's own Authentication-Results show the
// message really came from an allowed domain (DMARC pass for that From domain,
// or a DKIM signature from it), and, for shared mail services, the text names
// the expected government. Anything else is skipped, never stored.

export type SenderRule = { domain: string; requireText?: string };

export function fromAddress(fromHeader: string): string | null {
  const m = /<([^<>\s]+@[^<>\s]+)>/.exec(fromHeader) ?? /([^\s<>"]+@[^\s<>"]+)/.exec(fromHeader);
  return m ? m[1].toLowerCase() : null;
}

function under(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

export function verifySender(
  fromHeader: string,
  authResults: string[],
  rules: SenderRule[],
  text: string,
): { ok: true; domain: string } | { ok: false; reason: string } {
  const addr = fromAddress(fromHeader);
  if (!addr) return { ok: false, reason: "no From address" };
  const host = addr.split("@")[1];
  const rule = rules.find((r) => under(host, r.domain));
  if (!rule) return { ok: false, reason: `sender ${host} is not an allowed official sender` };
  // Only trust results written by Google's own receiving servers.
  const google = authResults.filter((h) => /^\s*mx\.google\.com\s*;/i.test(h)).join(" ").toLowerCase();
  const dmarc = new RegExp(`dmarc=pass[^;]*header\\.from=([\\w.-]+)`).exec(google);
  const dkim = [...google.matchAll(/dkim=pass[^;]*header\.(?:i|d)=@?([\w.-]+)/g)].map((m) => m[1]);
  const authed = (dmarc && under(dmarc[1], rule.domain)) || dkim.some((d) => under(d, rule.domain));
  if (!authed) return { ok: false, reason: `message from ${host} failed sender authentication` };
  if (rule.requireText && !text.toLowerCase().includes(rule.requireText.toLowerCase())) {
    return { ok: false, reason: `message from ${host} does not mention ${rule.requireText}` };
  }
  return { ok: true, domain: rule.domain };
}

/** Decode Gmail's base64url body data. */
export function decodeBody(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

/** The HTML body if present, else plain text wrapped as HTML. */
export function messageBody(payload: Part): { html: string } | null {
  const find = (p: Part, type: string): string | null => {
    if (p.mimeType === type && p.body?.data) return decodeBody(p.body.data);
    for (const c of p.parts ?? []) {
      const r = find(c, type);
      if (r) return r;
    }
    return null;
  };
  const html = find(payload, "text/html");
  if (html) return { html };
  const text = find(payload, "text/plain");
  if (text) return { html: `<pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` };
  return null;
}

// Subscription housekeeping (sign-up confirmations, welcome and unsubscribe
// notices) is not municipal information and must not become a document.
const HOUSEKEEPING = [
  /\bconfirm (your )?(email|subscription|sign[- ]?up)\b/i,
  /\b(you are|you're|you have been) (now )?(subscribed|unsubscribed)\b/i,
  /\bsubscription (confirmed|confirmation|updated|preferences)\b/i,
  /\bverify (your )?(email|account|address)\b/i,
  /\bwelcome to\b/i,
  /\b(complete|activate|finish) your (subscription|sign[- ]?up|registration|account)\b/i,
  /\bverification code\b/i,
  /\b(your )?subscription (request|is pending|has been)\b/i,
  /\bmanage your (subscriptions?|preferences)\b/i,
  /\b(account|profile) (created|activated|registration)\b/i,
];

export function isSubscriptionHousekeeping(subject: string) {
  return HOUSEKEEPING.some((re) => re.test(subject));
}

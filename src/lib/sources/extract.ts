import { createHash } from "node:crypto";
import * as cheerio from "cheerio";
import { inflateRawSync } from "node:zlib";

export const EXTRACTOR_VERSION = "p2-1";

export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function normalizeText(text: string): string {
  return text
    // Postgres text cannot hold NUL; some archive files contain them.
    .replace(/\u0000/g, "")
    .replace(/ /g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Readable text of an HTML page or fragment, without scripts and site chrome. */
export function htmlToText(html: string, selector?: string): string {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe, form, nav, header, footer").remove();
  const pick = (sel: string) => ($(sel).first().length ? $(sel).first() : null);
  const root = (selector ? pick(selector) : null) ?? pick("main") ?? pick("body") ?? $.root();
  root.find("br").replaceWith("\n");
  root.find("p, div, li, tr, h1, h2, h3, h4, h5, h6, section, article").each((_, el) => {
    $(el).append("\n");
  });
  return normalizeText(root.text());
}

export type Extraction = {
  status: "EXTRACTED" | "PARTIAL" | "FAILED" | "UNSUPPORTED";
  text: string | null;
  error: string | null;
};

export async function pdfToText(bytes: Uint8Array): Promise<Extraction> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    const clean = normalizeText(text);
    if (!clean) {
      return { status: "UNSUPPORTED", text: null, error: `No text layer in ${totalPages}-page PDF (scanned image).` };
    }
    return { status: "EXTRACTED", text: clean, error: null };
  } catch (err) {
    return { status: "FAILED", text: null, error: `PDF extraction failed: ${(err as Error).message}` };
  }
}

export function isPdf(contentType: string, url: string): boolean {
  return contentType === "application/pdf" || /\.pdf($|\?)/i.test(url);
}

export function isPdfBytes(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
}

/** Files of a ZIP archive (stored or deflated), read from its central directory. */
export function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a ZIP archive");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Corrupt ZIP directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, inflateRawSync(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

export function isDocxBytes(bytes: Uint8Array): boolean {
  if (!(bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) return false;
  try {
    return unzip(bytes).has("word/document.xml");
  } catch {
    return false;
  }
}

/** Text of a Word (.docx) document: one line per paragraph, tabs and breaks kept. */
export function docxToText(bytes: Uint8Array): Extraction {
  try {
    const xml = Buffer.from(unzip(bytes).get("word/document.xml") ?? new Uint8Array()).toString("utf8");
    if (!xml) return { status: "FAILED", text: null, error: "Word file has no document body" };
    const text = xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    const clean = normalizeText(text);
    return clean ? { status: "EXTRACTED", text: clean, error: null } : { status: "FAILED", text: null, error: "No readable text" };
  } catch (err) {
    return { status: "FAILED", text: null, error: `Word extraction failed: ${(err as Error).message}` };
  }
}

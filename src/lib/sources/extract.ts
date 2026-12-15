import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

export const EXTRACTOR_VERSION = "p2-1";

export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function normalizeText(text: string): string {
  return text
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
      return { status: "UNSUPPORTED", text: null, error: `No text layer in ${totalPages}-page PDF (scanned image). OCR is not implemented yet.` };
    }
    return { status: "EXTRACTED", text: clean, error: null };
  } catch (err) {
    return { status: "FAILED", text: null, error: `PDF extraction failed: ${(err as Error).message}` };
  }
}

export function isPdf(contentType: string, url: string): boolean {
  return contentType === "application/pdf" || /\.pdf($|\?)/i.test(url);
}

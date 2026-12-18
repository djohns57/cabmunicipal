import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { laserficheMeetingDate, parseLaserficheFeed, toItems, yearFolders } from "@/lib/sources/adapters/laserfiche";
import { docxToText, isDocxBytes, isPdfBytes } from "@/lib/sources/extract";
import { validateAgendaItems } from "@/lib/meetings/agenda-schema";

// Shape of docs.cabarruscounty.us WebLink folder feeds (checked 2026-12-17).
const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>Contents of 2026</title>
<item><title>2027</title><link>/WebLink/browse.aspx?startid=999&amp;dbid=1</link><description>folder</description></item>
<item><title>2026</title><link>/WebLink/browse.aspx?startid=4182972&amp;dbid=1</link><description>folder</description></item>
<item><title>BC 2026 11 02 Work Session</title><link>/WebLink/docview.aspx?id=4416650&amp;dbid=1</link>
<description>&lt;a href="/WebLink/docview.aspx?id=4416650&amp;amp;dbid=1"&gt;BC 2026 11 02 Work Session&lt;/a&gt; &lt;br /&gt;
&lt;div&gt;Doc Type: Minutes, Meeting Minutes - Date: 11/2/2026, Board: Board of Commissioners, Meeting Type: Work Session&lt;/div&gt;</description>
<pubDate>Mon, 30 Nov 2026 16:50:40 GMT</pubDate></item>
<item><title>September-8-2026-Minutes</title><link>/WebLink/docview.aspx?id=55&amp;dbid=1</link>
<description>&lt;div&gt;Doc Type: Minutes, Board: Planning, Meeting Type: Regular&lt;/div&gt;</description></item>
</channel></rss>`;

describe("Laserfiche folder feed", () => {
  const entries = parseLaserficheFeed(FEED);
  it("separates year folders from documents and reads the archive metadata", () => {
    expect(yearFolders(entries).map((e) => e.id)).toEqual(["999", "4182972"]);
    const doc = entries.find((e) => e.id === "4416650")!;
    expect(doc.isFolder).toBe(false);
    expect(doc.meta.date).toBe("11/2/2026");
    expect(doc.meta["meeting type"]).toBe("Work Session");
    expect(laserficheMeetingDate(doc)).toBe("2026-11-02");
  });
  it("falls back to a date in the title", () => {
    expect(laserficheMeetingDate(entries.find((e) => e.id === "55")!)).toBe("2026-09-08");
  });
  it("links documents to meetings and points at the file", () => {
    const items = toItems(entries, { base: "https://docs.cabarruscounty.us/WebLink", dbid: "1", kind: "MINUTES", meetingBody: "COUNTY_COMMISSION", meetingLabel: "Board of Commissioners" });
    expect(items).toHaveLength(2);
    expect(items[0].url).toBe("https://docs.cabarruscounty.us/WebLink/ElectronicFile.aspx?docid=4416650&dbid=1");
    expect(items[0].meeting).toEqual({ body: "COUNTY_COMMISSION", date: "2026-11-02", title: "Board of Commissioners Work Session" });
  });
});

function zip(files: Record<string, string>): Uint8Array {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(content));
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(content.length, 22); local.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(content.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    central.push(cen, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

describe("Word and PDF detection", () => {
  it("reads paragraphs from a .docx", () => {
    const bytes = zip({ "[Content_Types].xml": "<x/>", "word/document.xml": "<w:document><w:body><w:p><w:r><w:t>(C-1) Changes to the Agenda</w:t></w:r></w:p><w:p><w:r><w:t>Smith &amp; Jones</w:t></w:r></w:p></w:body></w:document>" });
    expect(isDocxBytes(bytes)).toBe(true);
    expect(isPdfBytes(bytes)).toBe(false);
    expect(docxToText(bytes)).toEqual({ status: "EXTRACTED", text: "(C-1) Changes to the Agenda\nSmith & Jones", error: null });
  });
  it("recognises a PDF by its header", () => {
    expect(isPdfBytes(new TextEncoder().encode("%PDF-1.7\n"))).toBe(true);
  });
});

describe("agenda item validation", () => {
  const minutes = "(B-1) Approval or Correction of Meeting Minutes\nUPON MOTION of Commissioner Jones, seconded by Commissioner Wortman and unanimously carried, the Board approved the minutes as presented.";
  const base = { itemNumber: "B-1", title: "Approval or Correction of Meeting Minutes", excerpt: "Approval or Correction of Meeting Minutes", isPublicHearing: false, proposedAction: null };
  it("keeps an outcome only with a verbatim quote from the minutes", () => {
    const [ok] = validateAgendaItems([{ ...base, outcome: "APPROVED", outcomeEvidence: "UPON MOTION of Commissioner Jones, seconded by Commissioner Wortman and unanimously carried", voteSummary: "unanimously carried" }], minutes, true);
    expect(ok.outcome).toBe("APPROVED");
    expect(ok.voteSummary).toBe("unanimously carried");
    const [made] = validateAgendaItems([{ ...base, outcome: "APPROVED", outcomeEvidence: "The board voted 5-0 to approve", voteSummary: "5-0" }], minutes, true);
    expect(made.outcome).toBe("UNKNOWN");
    expect(made.outcomeEvidence).toBeNull();
    expect(made.voteSummary).toBeNull();
  });
  it("drops items whose excerpt is not in the source, and never sets outcomes from an agenda", () => {
    expect(validateAgendaItems([{ ...base, excerpt: "A rezoning request that does not appear here", outcome: "UNKNOWN", outcomeEvidence: null, voteSummary: null }], minutes, true)).toHaveLength(0);
    const [agenda] = validateAgendaItems([{ ...base, outcome: "APPROVED", outcomeEvidence: "UPON MOTION of Commissioner Jones, seconded by Commissioner Wortman", voteSummary: null }], minutes, false);
    expect(agenda.outcome).toBe("PENDING");
  });
});

describe("text normalisation", () => {
  it("removes NUL characters that Postgres cannot store", async () => {
    const { normalizeText } = await import("@/lib/sources/extract");
    expect(normalizeText("Minutes\u0000 of the meeting")).toBe("Minutes of the meeting");
  });
});

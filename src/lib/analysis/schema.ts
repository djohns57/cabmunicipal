import { z } from "zod";

export const PROMPT_VERSION = "p3-3";

export const AREA_SLUGS = ["harrisburg", "concord", "kannapolis", "mount-pleasant", "midland", "cabarrus-county", "charlotte-region", "north-carolina"] as const;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/)
  .nullable()
  .describe("Only if the source states it. YYYY-MM-DD or YYYY-MM-DDTHH:MM (Eastern). Otherwise null.");

export const AnalysisItem = z.object({
  headline: z.string().max(160).describe("Plain factual headline. No speculation."),
  category: z.enum([
    "TOWN_COUNCIL", "CITY_COUNCIL", "COUNTY_COMMISSION", "ZONING_LAND_USE", "PUBLIC_HEARINGS", "DEVELOPMENT", "TRANSPORTATION",
    "UTILITIES_INFRASTRUCTURE", "BUDGET_FINANCE", "PUBLIC_SAFETY", "ADMINISTRATION", "SCHOOLS", "ECONOMIC_DEVELOPMENT", "REGIONAL_STATE",
  ]),
  secondaryCategories: z.array(z.string()).max(3),
  priority: z.enum(["CRITICAL", "HIGH", "ROUTINE", "LOW"]),
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]).describe("How well the source supports the facts stated."),
  evidenceType: z
    .enum(["CONFIRMED_FACT", "OFFICIAL_PROPOSAL", "PUBLIC_COMMENT", "UNVERIFIED"])
    .describe("CONFIRMED_FACT: an action already taken or a scheduled event stated officially. OFFICIAL_PROPOSAL: something proposed, requested or under consideration."),
  whatHappened: z.string().describe("Only what the source says, in 1-3 sentences. No interpretation."),
  supportingQuote: z.string().max(400).describe("An exact, verbatim excerpt copied from the source text that supports whatHappened."),
  whyItMatters: z.string().describe("Your interpretation for a Harrisburg resident. This is shown labeled as AI analysis."),
  implications: z.string().nullable().describe("Possible consequences (AI analysis), or null."),
  eventDate: isoDate.describe("Date of the meeting, hearing, deadline or event this item is about, if stated."),
  nextMilestone: z.string().nullable(),
  nextMilestoneDate: isoDate,
  currentStatus: z.string().nullable(),
  areas: z.array(z.enum(AREA_SLUGS)).min(1),
  entities: z.object({
    people: z.array(z.string()),
    organizations: z.array(z.string()),
    places: z.array(z.string()),
    parcelsOrCases: z.array(z.string()),
  }),
});

export const AnalysisResult = z.object({
  relevant: z.boolean().describe("False if nothing here matters to residents of Harrisburg, Concord or Cabarrus County government."),
  relevanceRationale: z.string(),
  items: z.array(AnalysisItem).max(8),
});

export type AnalysisItem = z.infer<typeof AnalysisItem>;
export type AnalysisResult = z.infer<typeof AnalysisResult>;

export const SYSTEM_PROMPT = `You analyze official local-government documents for a private municipal intelligence service covering the Town of Harrisburg, NC, Cabarrus County, NC, and the county's other cities: Concord (the county seat), Kannapolis, Mount Pleasant and Midland.
Use category TOWN_COUNCIL for the governing board of a town (Harrisburg Town Council, Mount Pleasant Board of Commissioners, Midland Town Council) and CITY_COUNCIL for a city council (Concord, Kannapolis). Tag each item with the area of the government that issued the document ("harrisburg", "concord", "kannapolis", "mount-pleasant", "midland" or "cabarrus-county"); add "harrisburg" only when the document itself names Harrisburg or a place in it.

Rules:
- Use only the document provided. Never invent facts, quotations, votes, decisions, dates, amounts or speaker identities.
- Keep facts and interpretation apart: "whatHappened" and "supportingQuote" come from the document; "whyItMatters" and "implications" are your analysis.
- "supportingQuote" must be copied character-for-character from the document text. If no passage supports the item, do not create the item.
- Proposals, requests and applications are OFFICIAL_PROPOSAL, not CONFIRMED_FACT.
- Priority: CRITICAL = emergencies, imminent public-safety or service disruptions, or decisions with major immediate effect on Harrisburg residents; HIGH = public hearings, rezonings, annexations, major budgets/taxes/fees, significant development or road projects affecting Harrisburg; ROUTINE = ordinary meetings and notices; LOW = minor administrative items.
- Split a document into separate items only when it covers clearly separate matters. Routine boilerplate (closures for holidays, generic contact info) is LOW or not relevant.
- Dates: only when the document states them. Times are US Eastern.`;

// Initial source registry: the official sources named in the project directive.
// Monitoring status starts NOT_IMPLEMENTED; Phase 2 verifies each source's
// real access method (feeds, robots.txt) and attaches an adapter.
import type { AreaType, OrganizationType, Reliability, RetrievalMethod, SourceCategory } from "../src/generated/prisma/client";

export const AREAS: { slug: string; name: string; type: AreaType; parent?: string }[] = [
  { slug: "north-carolina", name: "North Carolina", type: "STATE" },
  { slug: "charlotte-region", name: "Charlotte Region", type: "REGION", parent: "north-carolina" },
  { slug: "cabarrus-county", name: "Cabarrus County", type: "COUNTY", parent: "charlotte-region" },
  { slug: "harrisburg", name: "Harrisburg", type: "TOWN", parent: "cabarrus-county" },
];

export const ORGANIZATIONS: { slug: string; name: string; type: OrganizationType; website: string; area: string }[] = [
  { slug: "town-of-harrisburg", name: "Town of Harrisburg", type: "MUNICIPALITY", website: "https://www.harrisburgnc.gov/", area: "harrisburg" },
  { slug: "cabarrus-county", name: "Cabarrus County", type: "COUNTY", website: "https://www.cabarruscounty.us/", area: "cabarrus-county" },
];

export const SOURCES: {
  slug: string;
  name: string;
  org: string;
  url: string;
  category: SourceCategory;
  method: RetrievalMethod;
  intervalMinutes: number;
  reliability: Reliability;
  areas: string[];
}[] = [
  { slug: "harrisburg-website", name: "Harrisburg main website", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/", category: "OTHER", method: "HTML_PAGE", intervalMinutes: 720, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"] },
  { slug: "harrisburg-agendas-minutes", name: "Harrisburg agendas & minutes", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/129/Agendas-Minutes", category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"] },
  { slug: "harrisburg-releases", name: "Harrisburg releases & statements", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/680/Releases-and-Statements", category: "PRESS_RELEASES", method: "HTML_LIST", intervalMinutes: 120, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"] },
  { slug: "harrisburg-council-videos", name: "Harrisburg Town Council meeting videos", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/471/Town-Council-Meeting-Videos", category: "MEETING_VIDEO", method: "VIDEO_INDEX", intervalMinutes: 720, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"] },
  { slug: "cabarrus-commissioner-meetings", name: "Cabarrus Board of Commissioners meetings", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Government/Departments/Board-of-Commissioners/Commissioner-Meetings", category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"] },
  { slug: "cabarrus-public-notices", name: "Cabarrus County public notices", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Public-Notices", category: "PUBLIC_NOTICES", method: "HTML_LIST", intervalMinutes: 120, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county", "harrisburg"] },
  { slug: "cabarrus-planning", name: "Cabarrus County Planning", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Government/Departments/Planning", category: "PLANNING_ZONING", method: "HTML_PAGE", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"] },
  { slug: "cabarrus-cabcoalert", name: "CabCoALERT emergency notifications", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Government/Departments/Communications-and-Outreach/CabCoALERT", category: "EMERGENCY_ALERTS", method: "HTML_PAGE", intervalMinutes: 30, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county", "harrisburg"] },
];

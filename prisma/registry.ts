// Source registry: the official sources named in the project directive plus the
// feeds found while verifying access. The seed owns the fields below; monitoring
// state (status, last checks) is written only by the monitor.
// Access was verified 2026-12-15 from Vercel iad1 (see accessNotes).
import type { AreaType, OrganizationType, Reliability, RetrievalMethod, SourceCategory } from "../src/generated/prisma/client";

export const AREAS: { slug: string; name: string; type: AreaType; parent?: string }[] = [
  { slug: "north-carolina", name: "North Carolina", type: "STATE" },
  { slug: "charlotte-region", name: "Charlotte Region", type: "REGION", parent: "north-carolina" },
  { slug: "cabarrus-county", name: "Cabarrus County", type: "COUNTY", parent: "charlotte-region" },
  { slug: "harrisburg", name: "Harrisburg", type: "TOWN", parent: "cabarrus-county" },
  { slug: "concord", name: "Concord", type: "TOWN", parent: "cabarrus-county" },
  { slug: "kannapolis", name: "Kannapolis", type: "TOWN", parent: "cabarrus-county" },
  { slug: "mount-pleasant", name: "Mount Pleasant", type: "TOWN", parent: "cabarrus-county" },
  { slug: "midland", name: "Midland", type: "TOWN", parent: "cabarrus-county" },
];

export const ORGANIZATIONS: { slug: string; name: string; type: OrganizationType; website: string; area: string }[] = [
  { slug: "town-of-harrisburg", name: "Town of Harrisburg", type: "MUNICIPALITY", website: "https://www.harrisburgnc.gov/", area: "harrisburg" },
  { slug: "cabarrus-county", name: "Cabarrus County", type: "COUNTY", website: "https://www.cabarruscounty.us/", area: "cabarrus-county" },
  { slug: "city-of-concord", name: "City of Concord", type: "MUNICIPALITY", website: "https://concordnc.gov/", area: "concord" },
  { slug: "city-of-kannapolis", name: "City of Kannapolis", type: "MUNICIPALITY", website: "https://www.kannapolisnc.gov/", area: "kannapolis" },
  { slug: "town-of-mount-pleasant", name: "Town of Mount Pleasant", type: "MUNICIPALITY", website: "https://mtpleasantnc.gov/", area: "mount-pleasant" },
  { slug: "town-of-midland", name: "Town of Midland", type: "MUNICIPALITY", website: "https://www.midlandnc.us/", area: "midland" },
];

const VERIFIED = "2026-12-15";
const HBG_BLOCKED =
  "Verified 2026-12-15: every harrisburgnc.gov page (including robots.txt) returns HTTP 403 from Cloudflare bot protection to automated clients. We do not circumvent it. Checked once a day so the block stays visible; the News Flash RSS feed is the working Harrisburg source.";

export type RegistrySource = {
  slug: string;
  name: string;
  org: string;
  url: string;
  category: SourceCategory;
  method: RetrievalMethod;
  intervalMinutes: number;
  reliability: Reliability;
  areas: string[];
  adapterKey: string | null;
  adapterConfig?: Record<string, unknown>;
  accessNotes: string;
  accessVerifiedAt: string;
  /** false: retired (not checked); the reason is in accessNotes. */
  active?: boolean;
};

export const SOURCES: RegistrySource[] = [
  {
    slug: "harrisburg-news-flash", name: "Harrisburg News Flash (RSS)", org: "town-of-harrisburg",
    url: "https://www.harrisburgnc.gov/RSSFeed.aspx?ModID=1&CID=All-newsflash.xml",
    category: "PRESS_RELEASES", method: "RSS", intervalMinutes: 60, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "rss", adapterConfig: { kind: "PRESS_RELEASE" },
    accessNotes: "Official CivicPlus RSS feed; returns HTTP 200 with items. Linked pages and DocumentCenter files are behind the Cloudflare block, so the item text in the feed is what is stored. The Agenda Center (per board), Alert Center and Town Meetings calendar feeds are registered as their own sources (2026-12-18).",
    accessVerifiedAt: VERIFIED,
  },
  {
    slug: "harrisburg-town-meetings-calendar", name: "Harrisburg Town Meetings calendar (RSS)", org: "town-of-harrisburg",
    url: "https://www.harrisburgnc.gov/RSSFeed.aspx?ModID=58&CID=27",
    category: "AGENDAS_MINUTES", method: "RSS", intervalMinutes: 60, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "rss", adapterConfig: { kind: "PUBLIC_NOTICE", meetingBody: "TOWN_COUNCIL", meetingPattern: "council" },
    accessNotes: "Town IT (2026-12-18) said an allowlist is not possible (CivicPlus runs the site behind Cloudflare) and pointed to the town's RSS feeds. The calendar page itself is blocked; its official feed (Calendar CID 27, Town Meetings) returns HTTP 200. Council meeting entries are linked to the meeting by date.",
    accessVerifiedAt: "2026-12-18",
  },
  {
    slug: "harrisburg-civicclerk", name: "Harrisburg agendas & minutes (CivicClerk portal)", org: "town-of-harrisburg",
    url: "https://harrisburgnc.portal.civicclerk.com/",
    category: "AGENDAS_MINUTES", method: "API", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "civicclerk", adapterConfig: { apiBase: "https://harrisburgnc.api.civicclerk.com/v1", maxAgeDays: 120, aheadDays: 45, maxNewPerRun: 6 },
    accessNotes: "The town's Agendas & Minutes page embeds this CivicClerk portal (per Harrisburg IT, 2026-12-18). Its public read-only API answers 200; robots.txt allows all agents except named AI-training crawlers (content signals: ai-train=no, use=reference). Only Agenda and Minutes files are stored; agenda packets are skipped. As of 2026-12-18 the portal publishes agendas but no minutes.",
    accessVerifiedAt: "2026-12-18",
  },
  {
    slug: "harrisburg-planning-agendas", name: "Harrisburg Planning & Zoning Advisory Board agendas (RSS)", org: "town-of-harrisburg",
    url: "https://www.harrisburgnc.gov/RSSFeed.aspx?ModID=65&CID=6",
    category: "PLANNING_ZONING", method: "RSS", intervalMinutes: 120, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "rss", adapterConfig: { kind: "AGENDA", meetingBody: "PLANNING_BOARD" },
    accessNotes: "Official Agenda Center feed for this board (HTTP 200). The agenda files it links to are behind the Cloudflare block, so the feed text (title, date, description) is what is stored.",
    accessVerifiedAt: "2026-12-18",
  },
  {
    slug: "harrisburg-adjustment-agendas", name: "Harrisburg Board of Adjustment agendas (RSS)", org: "town-of-harrisburg",
    url: "https://www.harrisburgnc.gov/RSSFeed.aspx?ModID=65&CID=5",
    category: "PLANNING_ZONING", method: "RSS", intervalMinutes: 120, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "rss", adapterConfig: { kind: "AGENDA", meetingBody: "BOARD_OF_ADJUSTMENT" },
    accessNotes: "Official Agenda Center feed for this board (HTTP 200). Linked agenda files are behind the Cloudflare block; the feed text is stored.",
    accessVerifiedAt: "2026-12-18",
  },
  {
    slug: "harrisburg-alert-center", name: "Harrisburg Alert Center (RSS)", org: "town-of-harrisburg",
    url: "https://www.harrisburgnc.gov/RSSFeed.aspx?ModID=63&CID=All-0",
    category: "EMERGENCY_ALERTS", method: "RSS", intervalMinutes: 30, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "rss", adapterConfig: { kind: "EMERGENCY_ALERT" },
    accessNotes: "Official Alert Center feed (HTTP 200). Empty when no alert is posted.",
    accessVerifiedAt: "2026-12-18",
  },
  { slug: "harrisburg-website", name: "Harrisburg main website", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/", category: "OTHER", method: "HTML_PAGE", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"], adapterKey: "html-page", accessNotes: HBG_BLOCKED + " Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (News Flash, Alert Center and Town Meetings calendar feeds, official email notices).", active: false, accessVerifiedAt: VERIFIED },
  { slug: "harrisburg-agendas-minutes", name: "Harrisburg agendas & minutes", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/129/Agendas-Minutes", category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"], adapterKey: "link-list", adapterConfig: { linkPattern: "/AgendaCenter/ViewFile/", kind: "AGENDA", kindRules: [{ pattern: "minutes", kind: "MINUTES" }] }, accessNotes: HBG_BLOCKED + " Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (CivicClerk portal and the P&Z and Board of Adjustment agenda feeds).", active: false, accessVerifiedAt: VERIFIED },
  { slug: "harrisburg-releases", name: "Harrisburg releases & statements", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/680/Releases-and-Statements", category: "PRESS_RELEASES", method: "HTML_LIST", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"], adapterKey: "link-list", adapterConfig: { linkPattern: "/(DocumentCenter/View|CivicAlerts\\.aspx\\?AID=)", kind: "PRESS_RELEASE" }, accessNotes: HBG_BLOCKED + " Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (News Flash feed and official email notices).", active: false, accessVerifiedAt: VERIFIED },
  { slug: "harrisburg-council-videos", name: "Harrisburg Town Council meeting videos", org: "town-of-harrisburg", url: "https://www.harrisburgnc.gov/471/Town-Council-Meeting-Videos", category: "MEETING_VIDEO", method: "VIDEO_INDEX", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"], adapterKey: "html-page", adapterConfig: { kind: "VIDEO" }, accessNotes: HBG_BLOCKED + " Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (Town of Harrisburg YouTube channel).", active: false, accessVerifiedAt: VERIFIED },
  {
    slug: "cabarrus-commissioner-meetings", name: "Cabarrus Board of Commissioners meetings", org: "cabarrus-county",
    url: "https://www.cabarruscounty.us/Government/Departments/Board-of-Commissioners/Commissioner-Meetings",
    category: "AGENDAS_MINUTES", method: "HTML_PAGE", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "html-page",
    accessNotes: "HTTP 200, robots.txt allows. The page itself is watched for changes. Agendas, minutes and video live on linked systems (docs.cabarruscounty.us, Granicus, Cablecast, YouTube) ; Cablecast and YouTube are registered as their own sources (Phase 6). The Laserfiche archive (docs.cabarruscounty.us) is not yet registered.",
    accessVerifiedAt: VERIFIED,
  },
  {
    slug: "cabarrus-open-data-catalog", name: "Cabarrus County Open Data: new datasets (RSS)", org: "cabarrus-county",
    url: "https://data.cabarruscounty.us/api/feed/rss/2.0",
    category: "OTHER", method: "RSS", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "rss", adapterConfig: { kind: "OTHER", maxAgeDays: 30 },
    accessNotes: "Official ArcGIS Hub catalog feed of the county's open data portal (HTTP 200; robots.txt allows /api/ with Crawl-delay 60, and this source makes one request a day). It lists GIS datasets (zoning, parcels, floodplain, permits snapshots) by the date each was first published, not agendas, minutes or news. Only datasets first published in the last 30 days are stored.",
    accessVerifiedAt: "2026-12-18",
  },
  {
    slug: "cabarrus-cablecast-meetings", name: "Cabarrus government channel videos (Cablecast)", org: "cabarrus-county",
    url: "https://frontdoor.cabarrus.cablecast.tv/internetchannel/watch-now",
    category: "MEETING_VIDEO", method: "API", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "cablecast",
    adapterConfig: {
      apiBase: "https://frontdoor.cabarrus.cablecast.tv/CablecastAPI/v1",
      pageSize: 60,
      categories: [
        { id: 20, body: "COUNTY_COMMISSION", label: "Board of Commissioners", exclude: "rowan" },
        { id: 24, body: "SCHOOL_BOARD", label: "Board of Education" },
      ],
    },
    accessNotes: "Linked from the county's Commissioner Meetings page. Public Cablecast JSON API returned HTTP 200 on 2026-12-16; robots.txt is 404 (no restrictions). Category 20 = Commissioners, 24 = Board of Education. Commissioner shows list no video-on-demand file; Board of Education shows do (MP4 on reflect-cabarrus.cablecast.tv, no caption track).",
    accessVerifiedAt: "2026-12-16",
  },
  {
    slug: "cabarrus-youtube", name: "Cabarrus County YouTube channel", org: "cabarrus-county",
    url: "https://www.youtube.com/channel/UC12VKyPPNvwXAFqkMxF2Rgw",
    category: "MEETING_VIDEO", method: "API", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "youtube-api", adapterConfig: { channelId: "UC12VKyPPNvwXAFqkMxF2Rgw", meetingBody: "COUNTY_COMMISSION", meetingPattern: "commission|BOC" },
    accessNotes: "Official channel linked from the county website (youtube.com/cabarruscounty). youtube.com/robots.txt disallows the public /feeds/videos.xml feed (verified 2026-12-16), so uploads are read with the official YouTube Data API v3 (needs YOUTUBE_API_KEY). Videos are linked, never downloaded (YouTube terms).",
    accessVerifiedAt: "2026-12-16",
  },
  {
    slug: "harrisburg-youtube", name: "Town of Harrisburg YouTube channel", org: "town-of-harrisburg",
    url: "https://www.youtube.com/channel/UCllL871fs62DOe46YTXER5A",
    category: "MEETING_VIDEO", method: "API", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "youtube-api", adapterConfig: { channelId: "UCllL871fs62DOe46YTXER5A", meetingBody: "TOWN_COUNCIL", meetingPattern: "council" },
    accessNotes: "Official channel youtube.com/@harrisburgnc (channel UCllL871fs62DOe46YTXER5A). The public feed is disallowed by youtube.com/robots.txt, so uploads are read with the official YouTube Data API v3 (needs YOUTUBE_API_KEY). Videos are linked, never downloaded (YouTube terms).",
    accessVerifiedAt: "2026-12-16",
  },
  {
    slug: "cabarrus-boc-minutes", name: "Cabarrus Board of Commissioners minutes (county archive)", org: "cabarrus-county",
    url: "https://docs.cabarruscounty.us/WebLink/Browse.aspx?startid=1616125&dbid=1",
    category: "AGENDAS_MINUTES", method: "RSS", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "laserfiche-folder",
    adapterConfig: { folderId: "1616125", kind: "MINUTES", meetingBody: "COUNTY_COMMISSION", meetingLabel: "Board of Commissioners", years: 2, maxNewPerRun: 6, fetchTimeoutMs: 120_000, ocr: true },
    accessNotes: "Verified 2026-12-17 from Vercel: docs.cabarruscounty.us (Laserfiche WebLink) is not behind Akamai, has no robots.txt (404, so crawling is allowed) and publishes an official RSS feed per folder. Public Meetings > Meeting Minutes > BOC holds adopted minutes by year (2026 runs to the 2 Nov work session). Files are Word documents or PDFs; scanned PDFs have no text layer and are read by OCR.",
    accessVerifiedAt: "2026-12-17",
  },
  {
    slug: "cabarrus-planning-minutes", name: "Cabarrus Planning and Zoning Commission minutes (county archive)", org: "cabarrus-county",
    url: "https://docs.cabarruscounty.us/WebLink/Browse.aspx?startid=1616126&dbid=1",
    category: "PLANNING_ZONING", method: "RSS", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "laserfiche-folder",
    adapterConfig: { folderId: "1616126", kind: "MINUTES", meetingBody: "PLANNING_BOARD", meetingLabel: "Planning and Zoning Commission", years: 1, maxNewPerRun: 4, fetchTimeoutMs: 120_000, ocr: true },
    accessNotes: "Same county archive and feed as the commissioners' minutes (Public Meetings > Meeting Minutes > Planning, by year).",
    accessVerifiedAt: "2026-12-17",
  },
  {
    slug: "cabarrus-planning-agendas", name: "Cabarrus Planning and Zoning Commission agendas (county archive)", org: "cabarrus-county",
    url: "https://docs.cabarruscounty.us/WebLink/Browse.aspx?startid=1616123&dbid=1",
    category: "PLANNING_ZONING", method: "RSS", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"],
    adapterKey: "laserfiche-folder",
    adapterConfig: { folderId: "1616123", kind: "AGENDA", meetingBody: "PLANNING_BOARD", meetingLabel: "Planning and Zoning Commission", years: 1, maxNewPerRun: 4, fetchTimeoutMs: 120_000, ocr: true },
    accessNotes: "County archive: Public Meetings > Agendas > Planning (a flat folder of agenda packets). The archive's Board of Commissioners agenda folder stops at 2022, so commissioners' agendas are not available here.",
    accessVerifiedAt: "2026-12-17",
  },
  {
    slug: "harrisburg-email-notices", name: "Harrisburg official email notices", org: "town-of-harrisburg",
    url: "https://mail.google.com/",
    category: "PUBLIC_NOTICES", method: "EMAIL_SUBSCRIPTION", intervalMinutes: 15, reliability: "OFFICIAL_PRIMARY", areas: ["harrisburg"],
    adapterKey: "gmail-notices",
    adapterConfig: {
      kind: "PUBLIC_NOTICE", senders: [{ domain: "harrisburgnc.gov" }, { domain: "harrisburgnc.org" }, { domain: "civicplus.com", requireText: "Harrisburg" }],
      // Caption files (.srt/.vtt/.sbv) the town emails for its meetings become the meeting's transcript (requested 2026-12-22).
      captionMeeting: { body: "TOWN_COUNCIL", label: "Town Council Meeting" },
    },
    accessNotes: "Owner chose 2026-12-17: subscribe a dedicated inbox to the town's Notify Me lists (agendas, news, alerts) because the website blocks automated access. Read-only Gmail access to that inbox only. A message is accepted only if Gmail's Authentication-Results show DMARC/DKIM pass for harrisburgnc.gov, or for CivicPlus (the town's Notify Me service) with the town named in the text.",
    accessVerifiedAt: "2026-12-17",
  },
  {
    slug: "cabarrus-email-notices", name: "Cabarrus County official email notices", org: "cabarrus-county",
    url: "https://mail.google.com/",
    category: "PUBLIC_NOTICES", method: "EMAIL_SUBSCRIPTION", intervalMinutes: 15, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county", "harrisburg"],
    adapterKey: "gmail-notices",
    adapterConfig: {
      kind: "PUBLIC_NOTICE",
      senders: [
        { domain: "cabarruscounty.us" },
        { domain: "govdelivery.com", requireText: "Cabarrus" },
        { domain: "granicus.com", requireText: "Cabarrus" },
        { domain: "everbridge.net", requireText: "Cabarrus" },
        { domain: "ccsend.com", requireText: "Cabarrus" },
        { domain: "mcsv.net", requireText: "Cabarrus" },
        { domain: "opencities.com", requireText: "Cabarrus" },
      ],
      // The county Board Meetings page's "Get updates for this search" emails (owner subscribed 2026-12-18).
      meetings: [{ pattern: "Meeting of the Board of (County )?Commissioners|Board of Commissioners (Regular Meeting|Work Session|Special Meeting)", body: "COUNTY_COMMISSION", label: "Board of Commissioners" }],
    },
    accessNotes: "Owner chose 2026-12-17: subscribe the dedicated inbox to county email updates (CabCo UPDATE newsletter, CabCoALERT, notices) because cabarruscounty.us blocks this app's servers. Accepted only with DMARC/DKIM pass for cabarruscounty.us, or for the county's mailing service with the county named in the text.",
    accessVerifiedAt: "2026-12-17",
  },
  {
    slug: "cabarrus-public-notices", name: "Cabarrus County public notices", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Public-Notices",
    category: "PUBLIC_NOTICES", method: "PDF_INDEX", intervalMinutes: 120, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county", "harrisburg"],
    adapterKey: "link-list",
    adapterConfig: { linkPattern: "/files/assets/public/.+\\.pdf$", kind: "PUBLIC_NOTICE", maxNewPerRun: 12 },
    accessNotes: "HTTP 200, robots.txt allows. About 110 notice PDFs under /files/assets/public/; each is downloaded once (the publisher versions the URL) and its text extracted. The first backlog is fetched 12 per run.",
    accessVerifiedAt: VERIFIED,
  },
  { slug: "cabarrus-planning", name: "Cabarrus County Planning", org: "cabarrus-county", url: "https://www.cabarruscounty.us/Government/Departments/Planning", category: "PLANNING_ZONING", method: "HTML_PAGE", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county"], adapterKey: "html-page", accessNotes: "HTTP 200, robots.txt allows. Page text watched for changes. Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (county archive Planning and Zoning agendas and minutes).", active: false, accessVerifiedAt: VERIFIED },
  {
    slug: "cabarrus-cabcoalert", name: "CabCoALERT information page", org: "cabarrus-county",
    url: "https://www.cabarruscounty.us/Government/Departments/Communications-and-Outreach/CabCoALERT",
    category: "EMERGENCY_ALERTS", method: "HTML_PAGE", intervalMinutes: 30, reliability: "OFFICIAL_PRIMARY", areas: ["cabarrus-county", "harrisburg"],
    adapterKey: "html-page", adapterConfig: { kind: "EMERGENCY_ALERT" },
    accessNotes: "HTTP 200. This is the county's information page about CabCoALERT, not the alert stream: actual alerts go to subscribers via cabcoalert.org. Receiving real alerts needs a subscription (Phase 5). Retired 2026-12-23 at Derek's request: blocked, and its content arrives through working sources (CabCoALERT alerts by email to the notices inbox).",
    active: false,
    accessVerifiedAt: VERIFIED,
  },
  // City of Concord (added 2026-12-22 at Derek's request).
  {
    slug: "concord-council-agendas", name: "Concord City Council agendas & minutes", org: "city-of-concord",
    url: "https://concordnc.gov/Government/Documents-Resources/Council-Agenda",
    category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["concord"],
    adapterKey: "concord-council", adapterConfig: { maxAgeDays: 120, maxNewPerRun: 6 },
    accessNotes: "Verified 2026-12-22 from a Vercel Sandbox: concordnc.gov (DNN, Cloudflare) answers 200; robots.txt allows all agents with content signals search=yes, ai-train=no, use=reference (we read and cite, never train). The Council Agenda page is one table of meetings with agenda and minutes PDFs (packets skipped).",
    accessVerifiedAt: "2026-12-22",
  },
  {
    slug: "concord-planning-zoning", name: "Concord Planning & Zoning Commission meetings", org: "city-of-concord",
    url: "https://apps.concordnc.gov/legacy/PlanningWeb/CaseManager/Meetings/PZ/Meetings-PZ.html",
    category: "PLANNING_ZONING", method: "HTML_LIST", intervalMinutes: 720, reliability: "OFFICIAL_PRIMARY", areas: ["concord"],
    adapterKey: "concord-pz", adapterConfig: { maxAgeDays: 90, maxMeetings: 4, maxNewPerRun: 4 },
    accessNotes: "Verified 2026-12-22: apps.concordnc.gov has the same robots.txt (Allow: /). Each meeting page lists its agenda PDF and the cases heard; minutes were not posted on the pages checked.",
    accessVerifiedAt: "2026-12-22",
  },
  {
    slug: "concord-youtube", name: "City of Concord YouTube channel", org: "city-of-concord",
    url: "https://www.youtube.com/channel/UCFQKREXWugU-5Ev5aUj6a7g",
    category: "MEETING_VIDEO", method: "API", intervalMinutes: 180, reliability: "OFFICIAL_PRIMARY", areas: ["concord"],
    adapterKey: "youtube-api", adapterConfig: { channelId: "UCFQKREXWugU-5Ev5aUj6a7g", meetingBody: "CITY_COUNCIL", meetingPattern: "council" },
    accessNotes: "Official channel youtube.com/@ConcordNC1 (named on the city's Council meeting calendar entries as where meetings are live-streamed). Read with the YouTube Data API v3; videos are linked, never downloaded.",
    accessVerifiedAt: "2026-12-22",
  },
  {
    slug: "kannapolis-civicclerk", name: "Kannapolis agenda packets (CivicClerk portal)", org: "city-of-kannapolis",
    url: "https://kannapolisnc.portal.civicclerk.com/",
    category: "AGENDAS_MINUTES", method: "API", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["kannapolis"],
    adapterKey: "civicclerk",
    adapterConfig: {
      apiBase: "https://kannapolisnc.api.civicclerk.com/v1", maxAgeDays: 120, aheadDays: 45, maxNewPerRun: 4, includePackets: true, labelPrefix: "Kannapolis",
      categories: { "city council": "CITY_COUNCIL", "planning & zoning commission": "PLANNING_BOARD", "board of adjustment": "BOARD_OF_ADJUSTMENT" },
    },
    accessNotes: "Verified 2026-12-27 from a Vercel Sandbox: the city's Meetings, Agendas & Minutes page (kannapolisnc.gov/agendas) embeds this CivicClerk portal; its public read-only API answers 200 and robots.txt allows all agents except named AI-training crawlers (we read and cite, never train). Kannapolis publishes only the Agenda Packet for each meeting (City Council, Planning & Zoning Commission, Board of Adjustment), so packets are stored. Older records (before 2023) are on NovusAgenda and are not read.",
    accessVerifiedAt: "2026-12-27",
  },
  {
    slug: "kannapolis-pz-minutes", name: "Kannapolis Planning & Zoning Commission minutes", org: "city-of-kannapolis",
    url: "https://www.kannapolisnc.gov/Government-Departments/Planning/Planning-Zoning-Commission-Board-of-Adjustment",
    category: "PLANNING_ZONING", method: "HTML_LIST", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["kannapolis"],
    adapterKey: "link-list",
    adapterConfig: { linkPattern: "/Planning%20Commission/Minutes/.*\\.pdf", kind: "MINUTES", maxAgeDays: 150, dropParams: ["ver"], maxNewPerRun: 4 },
    accessNotes: "Verified 2026-12-27: kannapolisnc.gov (DNN) answers 200 to the monitor; robots.txt disallows only DNN system paths. The commission page links monthly minutes PDFs (named by month, so they are not tied to a meeting date). Agenda packets come from the CivicClerk source.",
    accessVerifiedAt: "2026-12-27",
  },
  {
    slug: "kannapolis-youtube", name: "Kannapolis City Council meeting videos (YouTube playlist)", org: "city-of-kannapolis",
    url: "https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX",
    category: "MEETING_VIDEO", method: "API", intervalMinutes: 360, reliability: "OFFICIAL_PRIMARY", areas: ["kannapolis"],
    adapterKey: "youtube-api", adapterConfig: { playlistId: "PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX", meetingBody: "CITY_COUNCIL", meetingPattern: "council" },
    accessNotes: "The City Council page (kannapolisnc.gov/citycouncil) links this playlist as \"previous recordings of Council meetings\". Read with the YouTube Data API v3; videos are linked, never downloaded.",
    accessVerifiedAt: "2026-12-27",
  },
  {
    slug: "mount-pleasant-board", name: "Mount Pleasant Board of Commissioners agendas & minutes", org: "town-of-mount-pleasant",
    url: "https://mtpleasantnc.gov/Government/Board-of-Commissioners/Agenda-Minutes",
    category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 720, reliability: "OFFICIAL_PRIMARY", areas: ["mount-pleasant"],
    adapterKey: "link-list",
    adapterConfig: {
      linkPattern: "(LinkClick\\.aspx\\?fileticket=|/Portals/0/.*\\.pdf)", kind: "AGENDA", kindRules: [{ pattern: "minute", kind: "MINUTES" }],
      excludePattern: "packet", meetingBody: "TOWN_COUNCIL", meetingLabel: "Mount Pleasant Board of Commissioners", maxAgeDays: 120, dropParams: ["ver"], maxNewPerRun: 4,
    },
    accessNotes: "Verified 2026-12-27 from a Vercel Sandbox: mtpleasantnc.gov (DNN) answers 200; robots.txt disallows only DNN system paths. The page lists agenda and minutes PDFs named by meeting date. Agenda packets are skipped (large staff material). No town video channel was found.",
    accessVerifiedAt: "2026-12-27",
  },
  {
    slug: "mount-pleasant-planning", name: "Mount Pleasant Planning & Zoning agendas & minutes", org: "town-of-mount-pleasant",
    url: "https://mtpleasantnc.gov/Government/Planning-Economic-Development/Agendas-Minutes",
    category: "PLANNING_ZONING", method: "HTML_LIST", intervalMinutes: 1440, reliability: "OFFICIAL_PRIMARY", areas: ["mount-pleasant"],
    adapterKey: "link-list",
    adapterConfig: {
      linkPattern: "(LinkClick\\.aspx\\?fileticket=|/Portals/0/.*\\.pdf)", kind: "AGENDA", kindRules: [{ pattern: "minute", kind: "MINUTES" }],
      excludePattern: "no p&z meeting", meetingBody: "PLANNING_BOARD", meetingLabel: "Mount Pleasant Planning & Zoning Board", maxAgeDays: 150, dropParams: ["ver"], maxNewPerRun: 4,
    },
    accessNotes: "Verified 2026-12-27: same DNN site as the Board page. Lists P&Z agendas (some only as a packet) and minutes; \"No P&Z Meeting\" notices are skipped.",
    accessVerifiedAt: "2026-12-27",
  },
  {
    slug: "midland-documents", name: "Midland Town Council and Planning & Zoning agendas & minutes", org: "town-of-midland",
    url: "https://www.midlandnc.us/departments/government_documents/town_archives.php",
    category: "AGENDAS_MINUTES", method: "HTML_LIST", intervalMinutes: 720, reliability: "OFFICIAL_PRIMARY", areas: ["midland"],
    adapterKey: "link-list",
    adapterConfig: {
      linkPattern: "\\.pdf", kind: "AGENDA", excludePattern: "agenda book", maxAgeDays: 120, dropParams: ["t"], maxNewPerRun: 4,
      sections: [
        { heading: "^Town Council Agendas", kind: "AGENDA", body: "TOWN_COUNCIL", label: "Midland Town Council" },
        { heading: "^Town Council Minutes", kind: "MINUTES", body: "TOWN_COUNCIL", label: "Midland Town Council" },
        { heading: "^Planning & Zoning Agendas", kind: "AGENDA", body: "PLANNING_BOARD", label: "Midland Planning & Zoning Board" },
        { heading: "^Planning & Zoning Minutes", kind: "MINUTES", body: "PLANNING_BOARD", label: "Midland Planning & Zoning Board" },
        { heading: "^Board of Adjustment Agendas", kind: "AGENDA", body: "BOARD_OF_ADJUSTMENT", label: "Midland Board of Adjustment" },
        { heading: "^Board of Adjustment Minutes", kind: "MINUTES", body: "BOARD_OF_ADJUSTMENT", label: "Midland Board of Adjustment" },
      ],
    },
    accessNotes: "Verified 2026-12-27 from a Vercel Sandbox: midlandnc.us (Revize) answers 200; its robots.txt redirects to a missing file, so nothing is disallowed. One page (about 1 MB) lists every board's agendas and minutes under headings; only files dated in the last 120 days are taken, and agenda books (packets) are skipped. No town video channel was found.",
    accessVerifiedAt: "2026-12-27",
  },
];

import type { MeetingBody } from "@/generated/prisma/client";

/** Default names, used when the meeting's government is not known. */
export const BODY_LABEL: Record<MeetingBody, string> = {
  TOWN_COUNCIL: "Harrisburg Town Council",
  CITY_COUNCIL: "Concord City Council",
  COUNTY_COMMISSION: "Cabarrus Board of Commissioners",
  PLANNING_BOARD: "Planning Board",
  BOARD_OF_ADJUSTMENT: "Board of Adjustment",
  SCHOOL_BOARD: "Cabarrus County Board of Education",
  OTHER: "Other",
};

/** Each government's own names for its boards, where they differ from the defaults. */
const ORG_LABELS: Record<string, Partial<Record<MeetingBody, string>>> = {
  "town-of-harrisburg": { PLANNING_BOARD: "Harrisburg Planning & Zoning Board", BOARD_OF_ADJUSTMENT: "Harrisburg Board of Adjustment" },
  "cabarrus-county": { PLANNING_BOARD: "Cabarrus Planning & Zoning Commission", BOARD_OF_ADJUSTMENT: "Cabarrus Board of Adjustment" },
  "city-of-concord": { PLANNING_BOARD: "Concord Planning & Zoning Commission", BOARD_OF_ADJUSTMENT: "Concord Board of Adjustment" },
  "city-of-kannapolis": { CITY_COUNCIL: "Kannapolis City Council", PLANNING_BOARD: "Kannapolis Planning & Zoning Commission", BOARD_OF_ADJUSTMENT: "Kannapolis Board of Adjustment", OTHER: "Kannapolis meeting" },
  "town-of-mount-pleasant": { TOWN_COUNCIL: "Mount Pleasant Board of Commissioners", PLANNING_BOARD: "Mount Pleasant Planning & Zoning Board", BOARD_OF_ADJUSTMENT: "Mount Pleasant Board of Adjustment", OTHER: "Mount Pleasant meeting" },
  "town-of-midland": { TOWN_COUNCIL: "Midland Town Council", PLANNING_BOARD: "Midland Planning & Zoning Board", BOARD_OF_ADJUSTMENT: "Midland Board of Adjustment", OTHER: "Midland meeting" },
};

/** The board's name as its government uses it, e.g. "Mount Pleasant Board of Commissioners". */
export function bodyLabel(body: MeetingBody | string, orgSlug?: string | null): string {
  const b = body as MeetingBody;
  return (orgSlug ? ORG_LABELS[orgSlug]?.[b] : undefined) ?? BODY_LABEL[b] ?? String(body);
}

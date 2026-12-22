import type { MeetingBody } from "@/generated/prisma/client";

export const BODY_LABEL: Record<MeetingBody, string> = {
  TOWN_COUNCIL: "Harrisburg Town Council",
  CITY_COUNCIL: "Concord City Council",
  COUNTY_COMMISSION: "Cabarrus Board of Commissioners",
  PLANNING_BOARD: "Planning Board",
  BOARD_OF_ADJUSTMENT: "Board of Adjustment",
  SCHOOL_BOARD: "Cabarrus County Board of Education",
  OTHER: "Other",
};

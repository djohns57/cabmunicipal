// Single source of truth for navigation and each section's build phase.
export type NavItem = {
  href: string;
  label: string;
  icon: string;
  phase: number; // phase in which the section becomes operational
  description: string;
};

export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: "LayoutDashboard", phase: 1, description: "Latest developments, active issues and system health." },
  { href: "/briefings", label: "Daily Briefings", icon: "Newspaper", phase: 5, description: "The 8:00 AM Eastern briefing archive and delivery status." },
  { href: "/feed", label: "Intelligence Feed", icon: "Radar", phase: 3, description: "Analyzed developments with sources, priority and confidence." },
  { href: "/issues", label: "Issues & Developments", icon: "GitBranch", phase: 4, description: "Issues tracked from first proposal to final disposition." },
  { href: "/meetings", label: "Meetings & Agendas", icon: "Landmark", phase: 6, description: "Council and Commission agendas, minutes, outcomes and recordings." },
  { href: "/notices", label: "Public Notices", icon: "Megaphone", phase: 2, description: "Public hearing notices and official announcements." },
  { href: "/development", label: "Development Tracker", icon: "Construction", phase: 4, description: "Rezonings, annexations, site plans and subdivisions." },
  { href: "/calendar", label: "Calendar", icon: "CalendarDays", phase: 3, description: "Upcoming meetings, hearings and deadlines." },
  { href: "/sources", label: "Sources", icon: "Database", phase: 1, description: "The source registry and monitoring health." },
  { href: "/alerts", label: "Alerts", icon: "Bell", phase: 5, description: "Critical alerts, thresholds and delivery log." },
  { href: "/search", label: "Search", icon: "Search", phase: 3, description: "Search the full intelligence archive." },
  { href: "/settings", label: "Settings", icon: "Settings", phase: 1, description: "Account, delivery and configuration status." },
];

export const CURRENT_PHASE = 3;

export const PHASES = [
  { number: 1, name: "Foundation", deliverable: "a deployed application foundation." },
  { number: 2, name: "Source Monitoring", deliverable: "automated source collection with traceable records." },
  { number: 3, name: "Intelligence Analysis", deliverable: "verified source material turned into searchable intelligence." },
  { number: 4, name: "Issue Lifecycle Tracking", deliverable: "end-to-end tracking of important municipal issues." },
  { number: 5, name: "Email and Alerts", deliverable: "reliable daily and event-driven email delivery." },
  { number: 6, name: "Meeting Intelligence", deliverable: "meeting intelligence with supporting evidence." },
  { number: 7, name: "Production Hardening", deliverable: "a reliable production-ready platform." },
] as const;

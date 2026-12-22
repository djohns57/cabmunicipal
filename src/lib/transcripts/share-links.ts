// File-sharing links (Google Drive, OneDrive/SharePoint, Dropbox, Box) found in
// the text of official emails, e.g. the town clerk sending meeting recordings.
// They are only shown to the owner to open; the app does not fetch them.
const SHARE = /https:\/\/(?:drive\.google\.com|docs\.google\.com|1drv\.ms|onedrive\.live\.com|[\w-]+\.sharepoint\.com|(?:www\.)?dropbox\.com|[\w-]*\.?box\.com|we\.tl|wetransfer\.com)\/[^\s<>"')\]]+/gi;

export function shareLinks(text: string): string[] {
  return [...new Set((text.match(SHARE) ?? []).map((u) => u.replace(/[.,;:!?]+$/, "")))].slice(0, 10);
}

// Which recordings may be downloaded and transcribed: county-hosted MP4 files only.
// YouTube is excluded by its terms; other hosts need their own review first.
export const TRANSCRIBE_HOSTS = ["frontdoor.cabarrus.cablecast.tv", "reflect-cabarrus.cablecast.tv"];

export function isTranscribable(videoUrl: string | null): boolean {
  if (!videoUrl) return false;
  try {
    const u = new URL(videoUrl);
    return u.protocol === "https:" && TRANSCRIBE_HOSTS.includes(u.host) && u.pathname.endsWith(".mp4");
  } catch {
    return false;
  }
}

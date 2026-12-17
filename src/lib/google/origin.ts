// Google only accepts redirect URIs registered on the OAuth client, and the app
// answers on more than one hostname (cabmunicipal.vercel.app and
// cabmunicipal-jps-enterprise.vercel.app). Production always runs OAuth on the
// hostname registered in Google Cloud Console, so the host the user happens to
// be on can't cause a redirect_uri_mismatch. GOOGLE_REDIRECT_ORIGIN overrides it.
export const PRODUCTION_OAUTH_ORIGIN = "https://cabmunicipal-jps-enterprise.vercel.app";

export function oauthOrigin(requestOrigin: string, env: Record<string, string | undefined> = process.env) {
  const configured = env.GOOGLE_REDIRECT_ORIGIN?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return env.VERCEL_ENV === "production" ? PRODUCTION_OAUTH_ORIGIN : requestOrigin;
}

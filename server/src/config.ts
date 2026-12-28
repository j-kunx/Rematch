export type Config = {
  port: number;
  production: boolean;
  sitePassword: string;
  sessionSecret: string;
  googleMapsKey: string;
  regionKey: string;
  sourceUrl: string;
  /** Render puts Cloudflare in front, which sets a client IP header that visitors cannot forge. */
  behindCloudflare: boolean;
};

const DEFAULT_SOURCE = "https://github.com/j-kunx/Rematch";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const sitePassword = env.SITE_PASSWORD ?? "";
  const sessionSecret = env.SESSION_SECRET ?? "";
  // Fail closed: never start an unprotected site.
  if (sitePassword.length < 8) {
    throw new Error("SITE_PASSWORD must be set and at least 8 characters long");
  }
  if (sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters long");
  }
  const sourceUrl = env.SOURCE_URL || DEFAULT_SOURCE;
  if (!/^https?:\/\//.test(sourceUrl)) throw new Error("SOURCE_URL must be a http(s) link");
  return {
    port: Number(env.PORT) || 3000,
    production: env.NODE_ENV === "production" || Boolean(env.RENDER),
    sitePassword,
    sessionSecret,
    googleMapsKey: env.GOOGLE_MAPS_API_KEY ?? "",
    regionKey: env.BIGDATACLOUD_API_KEY ?? "",
    sourceUrl,
    behindCloudflare: Boolean(env.RENDER),
  };
}

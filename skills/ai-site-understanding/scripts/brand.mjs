/**
 * Company-name parsing aligned with Ranktune.
 * Drop platform suffixes, ignore page titles, and fall back to a title-cased hostname.
 */

const TITLE_SPLIT_RE = /[\/|\-–—:·•]/;
const GENERIC_TITLE_RE =
  /\b(home|welcome|page|official|dashboard|blog|product|service|services|app|platform|custom|solutions|development)\b/i;

const PLATFORM_BRANDS = [
  "linkedin",
  "facebook",
  "instagram",
  "twitter",
  "youtube",
  "tiktok",
  "crunchbase",
  "glassdoor",
  "g2",
  "capterra",
  "producthunt",
  "ycombinator",
  "wikipedia",
  "medium",
  "substack",
];

const normalizeWhitespace = (value) => String(value || "").replace(/\s+/g, " ").trim();

const hostnameFromWebsite = (urlish) => {
  const raw = normalizeWhitespace(urlish);
  if (!raw) return "";
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withProto).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return raw
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split("/")[0]
      .split("?")[0]
      .trim()
      .toLowerCase();
  }
};

export function looksLikePageTitle(value) {
  const s = normalizeWhitespace(value);
  if (!s) return false;
  if (s.length > 40) return true;
  if (hasGluedPlatformSuffix(s)) return true;
  return /[|–—•]/.test(s) || /\s[-:|]\s/.test(s);
}

export function looksLikeDomain(value) {
  const s = normalizeWhitespace(value).toLowerCase();
  if (!s || /\s/.test(s)) return false;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s) || s.includes("://");
}

function normalizeKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function isPlatformBrand(value) {
  const key = normalizeKey(value);
  if (!key) return false;
  return PLATFORM_BRANDS.some((platform) => key === platform || (key.endsWith(platform) && key.length <= platform.length + 2));
}

function hasGluedPlatformSuffix(value) {
  const key = normalizeKey(value);
  if (!key) return false;
  return PLATFORM_BRANDS.some((platform) => key.length > platform.length + 2 && key.endsWith(platform));
}

export function stripPlatformNoise(value) {
  let s = normalizeWhitespace(value);
  if (!s) return "";

  s = s.replace(
    new RegExp(`\\s*(?:[|–—:·•/-]|\\bon\\b)\\s*(?:${PLATFORM_BRANDS.join("|")})\\s*$`, "i"),
    ""
  ).trim();

  for (const platform of PLATFORM_BRANDS) {
    if (normalizeKey(s).endsWith(platform) && normalizeKey(s).length > platform.length + 2) {
      const peeled = s.replace(new RegExp(`${platform}$`, "i"), "").trim();
      if (peeled) return peeled;
    }
  }

  return s;
}

export function brandNameFromDomain(domainOrUrl) {
  const host = hostnameFromWebsite(domainOrUrl);
  if (!host) return "";
  const root = host.split(".")[0] || host;
  return root
    .replace(/[-_]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function scoreTitlePart(part, shortDomain, sld) {
  const cleaned = stripPlatformNoise(part);
  if (!cleaned || isPlatformBrand(cleaned)) return -100;

  const key = normalizeKey(cleaned);
  const domainKey = normalizeKey(shortDomain);
  const sldKey = normalizeKey(sld);
  let score = 0;

  if (domainKey && key === domainKey) score += 100;
  else if (domainKey && (key.includes(domainKey) || domainKey.includes(key))) score += 70;
  else if (sldKey && key.includes(sldKey)) score += 40;

  score += Math.max(0, 24 - cleaned.length);
  if (GENERIC_TITLE_RE.test(cleaned)) score -= 30;
  return score;
}

function extractBrandFromTitle(titleCandidate, domain) {
  const raw = stripPlatformNoise(titleCandidate);
  const parts = String(raw || "")
    .split(TITLE_SPLIT_RE)
    .map((part) => stripPlatformNoise(part).trim())
    .filter(Boolean);
  if (!parts.length) return "";

  const host = hostnameFromWebsite(domain) || String(domain || "");
  const sld = host ? host.split(".").slice(-2).join(".") : "";
  const shortDomain = (host.split(".")[0] || "").toLowerCase();

  let best = "";
  let bestScore = -Infinity;
  for (const part of parts) {
    const score = scoreTitlePart(part, shortDomain, sld);
    if (score > bestScore) {
      bestScore = score;
      best = part;
    }
  }

  if (best && bestScore > 0) {
    const domainBrand = brandNameFromDomain(host);
    if (
      domainBrand
      && normalizeKey(best).includes(normalizeKey(shortDomain))
      && normalizeKey(best) !== normalizeKey(shortDomain)
      && normalizeKey(best).length > normalizeKey(shortDomain).length + 4
    ) {
      return domainBrand;
    }
    return best;
  }

  const candidates = parts.filter((part) => !GENERIC_TITLE_RE.test(part) && !isPlatformBrand(part));
  if (candidates.length) {
    candidates.sort((a, b) => scoreTitlePart(b, shortDomain, sld) - scoreTitlePart(a, shortDomain, sld));
    return candidates[0];
  }

  return brandNameFromDomain(host) || parts[0] || "";
}

function isCleanCompanyName(value) {
  const name = stripPlatformNoise(value);
  if (!name) return false;
  return !looksLikePageTitle(name) && !looksLikeDomain(name) && !isPlatformBrand(name);
}

export function parseCompanyName({
  preferredName = "",
  title = "",
  siteName = "",
  applicationName = "",
  publisher = "",
  organizationName = "",
  domain = "",
} = {}) {
  if (isCleanCompanyName(preferredName)) return stripPlatformNoise(preferredName);

  const candidates = [organizationName, siteName, applicationName, publisher];
  for (const candidate of candidates) {
    if (isCleanCompanyName(candidate)) return stripPlatformNoise(candidate);
  }

  const titleCandidate = stripPlatformNoise(title || siteName || organizationName || "");
  if (titleCandidate) {
    const extracted = extractBrandFromTitle(titleCandidate, domain);
    if (isCleanCompanyName(extracted)) return extracted;
  }

  return brandNameFromDomain(domain) || stripPlatformNoise(preferredName) || hostnameFromWebsite(domain) || "";
}

export function organizationNameFromJsonLd(objects) {
  for (const item of objects || []) {
    const type = item?.["@type"];
    const types = Array.isArray(type) ? type : [type];
    if (types.some((value) => /organization|localbusiness|corporation/i.test(String(value || ""))) && item?.name) {
      return normalizeWhitespace(item.name);
    }
  }
  return "";
}

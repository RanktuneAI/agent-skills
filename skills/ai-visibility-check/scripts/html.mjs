import { organizationNameFromJsonLd, parseCompanyName } from "./brand.mjs";

function decode(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(['"])(.*?)\\1`, "i"));
  return match ? decode(match[2]) : "";
}

function metaContent(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const name = (attr(tag, "name") || attr(tag, "property")).toLowerCase();
    if (name === key) return attr(tag, "content");
  }
  return "";
}

function jsonLdObjects(html) {
  const blocks = [...String(html || "").matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const objects = [];
  blocks.forEach((block) => {
    try {
      const parsed = JSON.parse(block[1]);
      const stack = Array.isArray(parsed) ? parsed : [parsed];
      while (stack.length) {
        const item = stack.pop();
        if (!item || typeof item !== "object") continue;
        objects.push(item);
        if (Array.isArray(item["@graph"])) stack.push(...item["@graph"]);
      }
    } catch {
      // ignore invalid JSON-LD
    }
  });
  return objects;
}

function firstText(...values) {
  return values.map((value) => decode(value)).find(Boolean) || "";
}

function jsonLdTypes(item) {
  const type = item?.["@type"];
  return Array.isArray(type) ? type : [type];
}

function isOrganizationNode(item) {
  return jsonLdTypes(item).some((value) => /organization|corporation|localbusiness/i.test(String(value || "")));
}

function isWebsiteNode(item) {
  return jsonLdTypes(item).some((value) => /website|brand/i.test(String(value || "")));
}

export function extractSiteFacts(html, pageUrl) {
  const source = String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  const title = decode((source.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  const description = firstText(metaContent(html, "description"), metaContent(html, "og:description"));
  const ogTitle = metaContent(html, "og:title");
  const siteName = metaContent(html, "og:site_name");
  const headings = [];
  const headingRe = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let heading;
  while ((heading = headingRe.exec(source)) && headings.length < 20) {
    const text = decode(heading[2]);
    if (text) headings.push({ level: Number(heading[1]), text: text.slice(0, 180) });
  }

  const jsonLd = jsonLdObjects(html);
  const org = jsonLd.find(isOrganizationNode) || jsonLd.find(isWebsiteNode) || {};
  const organizationName = organizationNameFromJsonLd(jsonLd);

  let domain = "";
  try {
    domain = new URL(pageUrl).hostname.replace(/^www\./i, "");
  } catch {
    domain = "";
  }

  const brandName = parseCompanyName({
    title: title || ogTitle,
    siteName,
    applicationName: metaContent(html, "application-name"),
    publisher: metaContent(html, "publisher"),
    organizationName,
    domain,
  });
  const bodyText = decode(source).slice(0, 1200);
  const about = firstText(org.description, description, headings.find((item) => item.level === 1)?.text, bodyText.slice(0, 240));
  const industry = firstText(org.industry, org.knowsAbout, Array.isArray(org.knowsAbout) ? org.knowsAbout.join(", ") : "");
  const clarity = [];
  clarity.push({
    label: "Brand name on page",
    ok: Boolean(brandName && (`${title} ${headings.map((item) => item.text).join(" ")} ${siteName}`).toLowerCase().includes(brandName.toLowerCase().slice(0, 24))),
    detail: brandName || "No brand name found in title, H1, or Open Graph tags.",
  });
  clarity.push({
    label: "What the brand does",
    ok: firstText(org.description, description).length >= 40,
    detail: firstText(org.description, description) || "No description of the offer was found.",
  });
  clarity.push({
    label: "Title",
    ok: title.length >= 8,
    detail: title || "No title tag.",
  });
  clarity.push({
    label: "Organization schema",
    ok: Boolean(organizationName || org.description),
    detail: organizationName ? `JSON-LD names ${organizationName}.` : "No Organization JSON-LD found.",
  });

  const clarityScore = Math.round((clarity.filter((item) => item.ok).length / clarity.length) * 100);

  return {
    url: pageUrl,
    domain,
    brandName,
    title,
    description,
    about,
    industry,
    headings,
    bodyText,
    clarity,
    clarityScore,
  };
}

export function knowledgeProbes(brandName) {
  const name = String(brandName || "this brand").trim() || "this brand";
  return [
    `What is ${name}?`,
    `What does ${name} do?`,
    `What industry is ${name} in?`,
  ];
}

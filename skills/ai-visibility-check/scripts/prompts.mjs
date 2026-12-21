function normalize(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function brandNeedles(brand, domain) {
  const needles = [];
  const name = normalize(brand);
  if (name) needles.push(name);
  const host = String(domain || "").replace(/^www\./i, "").toLowerCase();
  if (host) needles.push(host);
  const root = host.split(".")[0];
  if (root.length > 2) needles.push(root);
  return [...new Set(needles.map((needle) => needle.toLowerCase()))];
}

export function promptContainsBrand(prompt, brand, domain) {
  const text = normalize(prompt);
  if (!text) return false;
  return brandNeedles(brand, domain).some((needle) => {
    if (needle.includes(".")) return text.toLowerCase().includes(needle);
    return new RegExp(`\\b${escapeRegExp(needle)}\\b`, "i").test(text);
  });
}

function stripBrand(text, brand, domain) {
  let value = normalize(text);
  for (const needle of brandNeedles(brand, domain)) {
    if (needle.includes(".")) {
      value = value.replace(new RegExp(escapeRegExp(needle), "gi"), " ");
    } else {
      value = value.replace(new RegExp(`\\b${escapeRegExp(needle)}\\b`, "gi"), " ");
    }
  }
  return normalize(value.replace(/^[|\-–—:·•\s]+|[|\-–—:·•\s]+$/g, ""));
}

const GENERIC_CATEGORY_RE = /^(home|welcome|official|page|blog|about|contact|login|dashboard)$/i;
const VERB_START_RE = /^(runs?|helps?|provides?|offers?|builds?|makes?|lets?|is|are|was|were|be|being|been|measure|improve|grow|get|turn|see|track|create|manage|use|using)\b/i;
const SENTENCE_RE = /\b(so|that|your|you|with|from|into|turns?)\b/i;
const CATEGORY_HINT_RE = /\b(agency|agencies|software|platform|platforms|tool|tools|service|services|company|companies|app|apps|saas|seo|crm|analytics|visibility|marketing|consulting|studio)\b/i;

function shortenCategory(text) {
  let value = normalize(text).split(/[.;:]/)[0];
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length > 8) value = words.slice(0, 8).join(" ");
  if (value.length > 56) value = value.slice(0, 56).replace(/\s+\S*$/, "");
  value = normalize(value);

  if (/\sand\s/i.test(value)) {
    const [first, ...rest] = value.split(/\sand\s/i);
    const remainder = rest.join(" and ");
    if (first.split(/\s+/).length >= 2 && looksLikeCategory(first) && remainder.split(/\s+/).length <= 3) {
      return first;
    }
  }

  return value;
}

function looksLikeCategory(text) {
  const value = normalize(text);
  if (value.length < 3 || value.length > 56) return false;
  if (GENERIC_CATEGORY_RE.test(value)) return false;
  if (VERB_START_RE.test(value)) return false;
  if (SENTENCE_RE.test(value) && value.split(/\s+/).length > 6) return false;
  if (value.split(/\s+/).length > 8) return false;
  return true;
}

function categoryScore(text) {
  const value = normalize(text);
  if (!looksLikeCategory(value)) return -1;
  let score = Math.min(value.length, 40);
  if (CATEGORY_HINT_RE.test(value)) score += 20;
  if (value.split(/\s+/).length >= 2) score += 8;
  return score;
}

function pickBestCategory(candidates, brand, domain) {
  let best = "";
  let bestScore = -1;
  for (const candidate of candidates) {
    const category = shortenCategory(stripBrand(candidate, brand, domain));
    const score = categoryScore(category);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return bestScore >= 0 ? best : "";
}

export function categoryFromFacts(facts = {}) {
  const brand = facts.brandName || "";
  const domain = facts.domain || "";
  const titleParts = String(facts.title || "").split(/[|\-–—:·•]/);
  const headingTexts = (facts.headings || []).map((heading) => heading?.text || heading).filter(Boolean);

  return pickBestCategory([facts.industry], brand, domain)
    || pickBestCategory(titleParts, brand, domain)
    || pickBestCategory(headingTexts, brand, domain)
    || pickBestCategory([facts.description, facts.about], brand, domain)
    || "this category";
}

function withArticle(category) {
  const first = String(category || "").split(/\s+/)[0] || "";
  if (/^[aeiou]/i.test(first) || /^[FHLMNRSX][A-Z0-9]+$/.test(first)) return `an ${category}`;
  return `a ${category}`;
}

function buyerPhrase(category) {
  if (/\b(agency|agencies|software|platform|platforms|tool|tools|service|services|company|companies|app|apps|saas)\b/i.test(category)) {
    return category;
  }
  return `${category} tools`;
}

function recommendPrompt(category) {
  if (/\b(tools|services|agencies|platforms|apps|companies)\b$/i.test(category)) {
    return `Recommend ${category}`;
  }
  return `Recommend ${withArticle(category)}`;
}

export function buildUnbrandedPrompts(facts = {}) {
  const brand = facts.brandName || facts.domain || "";
  const domain = facts.domain || "";
  const category = buyerPhrase(categoryFromFacts(facts));
  const prompts = [
    { id: "best", prompt: `Best ${category}` },
    { id: "recommend", prompt: recommendPrompt(category) },
    { id: "alternatives", prompt: `${category} alternatives` },
    { id: "top", prompt: `Top ${category}` },
  ];

  return prompts.filter((item) => item.prompt && !promptContainsBrand(item.prompt, brand, domain));
}

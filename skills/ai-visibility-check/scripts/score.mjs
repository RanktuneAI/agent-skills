#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { promptContainsBrand } from "./prompts.mjs";

const IN_TEXT_MENTION_POINTS = 120;
const EXTRA_IN_TEXT_MENTION_POINTS = 32;
const CITATION_POINTS = 80;
const CITATION_ALONGSIDE_MENTION_POINTS = 55;
const EXTRA_CITATION_POINTS = 24;
const MAX_VISIBILITY_SCORE = 96;

function usage() {
  console.error("Usage: node scripts/score.mjs --domain example.com --brand \"Example\" --results results.json");
  process.exit(1);
}

function arg(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? "" : process.argv[index + 1];
}

const domain = String(arg("--domain") || "").replace(/^www\./i, "").toLowerCase();
const brand = String(arg("--brand") || "").trim();
const resultsPath = arg("--results");
if (!domain || !resultsPath) usage();

const payload = JSON.parse(readFileSync(resultsPath, "utf8"));
const rows = Array.isArray(payload) ? payload : payload.results;
if (!Array.isArray(rows)) {
  console.error("results.json must be an array of { prompt, answer, citations } objects.");
  process.exit(1);
}

const unbrandedRows = rows.filter((row) => !promptContainsBrand(row.prompt || row.query || "", brand, domain));
if (!unbrandedRows.length) {
  console.error("Score unbranded buyer prompts only. Do not include the brand name or domain in the prompt.");
  process.exit(1);
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentionsBrand(text) {
  const haystack = String(text || "").toLowerCase();
  if (!haystack) return false;
  if (domain && haystack.includes(domain)) return true;
  if (!brand) return false;
  try {
    return new RegExp(`\\b${escapeRegExp(brand)}\\b`, "i").test(text);
  } catch {
    return haystack.includes(brand.toLowerCase());
  }
}

function countInTextMentions(text) {
  const source = String(text || "");
  if (!source.trim()) return 0;
  let count = 0;
  if (brand) {
    try {
      count += (source.match(new RegExp(`\\b${escapeRegExp(brand)}\\b`, "gi")) || []).length;
    } catch {
      count += source.toLowerCase().split(brand.toLowerCase()).length - 1;
    }
  }
  if (domain) count += source.toLowerCase().split(domain).length - 1;
  if (count === 0 && mentionsBrand(source)) return 1;
  return count;
}

function citationHref(citation) {
  if (typeof citation === "string") return citation.trim();
  return String(citation?.url || citation?.href || citation?.link || citation?.source || "").trim();
}

function citationHost(href) {
  if (!href) return "";
  try {
    return new URL(href).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return href.replace(/^https?:\/\//i, "").split("/")[0].replace(/^www\./i, "").toLowerCase();
  }
}

function citationMatchesBrand(citation) {
  const href = citationHref(citation);
  const host = citationHost(href);
  if (domain && host && (host === domain || host.endsWith(`.${domain}`))) return true;
  if (domain && href.toLowerCase().includes(domain)) return true;
  if (typeof citation !== "object" || !citation) return false;
  const textBlob = [citation.title, citation.name, citation.label, citation.snippet, citation.description, citation.text, citation.source, citation.domain]
    .filter(Boolean)
    .join(" ");
  return Boolean(textBlob) && mentionsBrand(textBlob);
}

function urlsInAnswer(answer) {
  return [...String(answer || "").matchAll(/https?:\/\/[^\s)>\]]+/gi)].map((match) => match[0]);
}

function scoreAnswer(answer, citations) {
  const seen = new Set();
  const citationList = [...(Array.isArray(citations) ? citations : []), ...urlsInAnswer(answer)].filter((citation) => {
    const key = citationHref(citation).toLowerCase() || JSON.stringify(citation);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const inTextMentions = countInTextMentions(answer);
  const citationCount = citationList.filter((citation) => citationMatchesBrand(citation)).length;

  let textPoints = 0;
  if (inTextMentions > 0) {
    textPoints = IN_TEXT_MENTION_POINTS + ((inTextMentions - 1) * EXTRA_IN_TEXT_MENTION_POINTS);
  }

  let citationPoints = 0;
  if (citationCount > 0) {
    const firstCitationPoints = inTextMentions > 0 ? CITATION_ALONGSIDE_MENTION_POINTS : CITATION_POINTS;
    citationPoints = firstCitationPoints + ((citationCount - 1) * EXTRA_CITATION_POINTS);
  }

  return {
    points: textPoints + citationPoints,
    textPoints,
    citationPoints,
    inTextMentions,
    citationCount,
    mentioned: inTextMentions > 0,
    cited: citationCount > 0,
    present: inTextMentions > 0 || citationCount > 0,
  };
}

function interpretation(score) {
  if (score >= 75) return "Excellent";
  if (score >= 50) return "Good";
  return "Needs improvement";
}

const scored = unbrandedRows.map((row) => {
  const result = scoreAnswer(row.answer, row.citations);
  return {
    prompt: row.prompt || row.query || "",
    provider: row.provider || "",
    ...result,
    citations: Array.isArray(row.citations) ? row.citations : [],
  };
});

const total = scored.length || 1;
const points = scored.reduce((sum, row) => sum + row.points, 0);
const visibilityScore = Math.max(0, Math.min(MAX_VISIBILITY_SCORE, Math.round(points / total)));
const mentionRate = Math.round((scored.filter((row) => row.mentioned).length / total) * 100);
const citationRate = Math.round((scored.filter((row) => row.cited).length / total) * 100);
const presenceRate = Math.round((scored.filter((row) => row.present).length / total) * 100);

const providers = {};
scored.forEach((row) => {
  if (!row.provider) return;
  if (!providers[row.provider]) providers[row.provider] = [];
  providers[row.provider].push(row.points);
});
Object.keys(providers).forEach((provider) => {
  const values = providers[provider];
  providers[provider] = Math.max(0, Math.min(MAX_VISIBILITY_SCORE, Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)));
});

console.log(JSON.stringify({
  domain,
  brandName: brand,
  promptType: "unbranded",
  visibilityScore,
  interpretation: interpretation(visibilityScore),
  mentionRate,
  citationRate,
  presenceRate,
  inTextMentions: scored.reduce((sum, row) => sum + row.inTextMentions, 0),
  citationCount: scored.reduce((sum, row) => sum + row.citationCount, 0),
  providers,
  results: scored,
}, null, 2));

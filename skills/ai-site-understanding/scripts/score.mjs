#!/usr/bin/env node
import { readFileSync } from "node:fs";

function usage() {
  console.error("Usage: node scripts/score.mjs --site site.json --answers answers.json");
  process.exit(1);
}

function arg(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? "" : process.argv[index + 1];
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

const sitePath = arg("--site");
const answersPath = arg("--answers");
if (!sitePath || !answersPath) usage();

const site = readJson(sitePath);
const answers = readJson(answersPath);
const rows = Array.isArray(answers) ? answers : answers.answers;
if (!Array.isArray(rows)) {
  console.error("answers.json must be an array of { prompt, answer } objects.");
  process.exit(1);
}

const UNKNOWN_RE = [
  /\bi don'?t know\b/i,
  /\bi do not know\b/i,
  /\bi'?m not sure\b/i,
  /\bno information\b/i,
  /\bnot familiar\b/i,
  /\bunable to (find|determine|identify)\b/i,
];

function tokens(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

function overlap(answer, source) {
  const needed = tokens(source);
  if (!needed.length) return 0;
  const haystack = new Set(tokens(answer));
  return needed.filter((token) => haystack.has(token)).length / needed.length;
}

function identifiesBrand(answer, siteFacts) {
  const text = String(answer || "").toLowerCase();
  const brand = String(siteFacts.brandName || "").toLowerCase();
  const domain = String(siteFacts.domain || "").toLowerCase();
  return Boolean((brand && text.includes(brand)) || (domain && text.includes(domain)));
}

function grade(answer, siteFacts) {
  const text = String(answer || "").replace(/\s+/g, " ").trim();
  const gaps = [];
  if (text.length < 12) return { score: 0, gaps: ["Empty or too-short answer"] };
  if (UNKNOWN_RE.some((pattern) => pattern.test(text))) {
    return { score: identifiesBrand(text, siteFacts) ? 12 : 0, gaps: ["Model was uncertain about the brand"] };
  }

  let score = 0;
  if (identifiesBrand(text, siteFacts)) score += 30;
  else gaps.push("Answer does not identify the brand or domain");

  const aboutOverlap = Math.max(overlap(text, siteFacts.about), overlap(text, siteFacts.description), overlap(text, siteFacts.title));
  if (aboutOverlap >= 0.25 || /\b(is an?|provides?|offers?|helps?|platform|software|service|company)\b/i.test(text)) {
    score += aboutOverlap >= 0.4 ? 40 : 25;
  } else {
    gaps.push("Answer does not match what the site says the brand does");
  }

  const industrySource = siteFacts.industry || siteFacts.about || siteFacts.description;
  if (overlap(text, industrySource) >= 0.15 || /\b(industry|saas|software|marketing|ecommerce|agency|healthcare|finance|ai)\b/i.test(text)) {
    score += 30;
  } else {
    gaps.push("Answer does not name a matching industry or category");
  }

  return { score: Math.max(0, Math.min(100, score)), gaps };
}

const probes = rows.map((row) => {
  const graded = grade(row.answer, site);
  return {
    prompt: row.prompt || "",
    answer: row.answer || "",
    score: graded.score,
    gaps: graded.gaps,
  };
});

const knowledgeScore = probes.length
  ? Math.round(probes.reduce((sum, row) => sum + row.score, 0) / probes.length)
  : 0;

function interpretation(score) {
  if (score >= 75) return "Excellent";
  if (score >= 50) return "Good";
  return "Needs improvement";
}

console.log(JSON.stringify({
  brandName: site.brandName,
  domain: site.domain,
  knowledgeScore,
  contentClarityScore: site.clarityScore ?? null,
  interpretation: interpretation(knowledgeScore),
  probes,
}, null, 2));

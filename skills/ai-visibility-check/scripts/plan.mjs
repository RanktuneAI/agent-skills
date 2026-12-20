#!/usr/bin/env node
import { fetchPublic, looksLikeHtml, websiteOrigin } from "./fetch.mjs";
import { extractSiteFacts } from "./html.mjs";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/plan.mjs <website>");
  process.exit(1);
}

const origin = websiteOrigin(input);
if (!origin) {
  console.error("Enter a public website.");
  process.exit(1);
}

const page = await fetchPublic(`${origin}/`);
if (!page.ok || !looksLikeHtml(page.text)) {
  console.error("That address did not return an HTML page.");
  process.exit(1);
}

const facts = extractSiteFacts(page.text, page.url || `${origin}/`);
const brand = facts.brandName || facts.domain;
const categorySource = facts.industry || facts.description || "";
const shortCategory = String(categorySource).split(/[.,;:]/)[0].trim().slice(0, 80);
const hasCategory = Boolean(shortCategory && shortCategory.toLowerCase() !== String(brand).toLowerCase());

const prompts = hasCategory
  ? [
    { id: "best", prompt: `Best ${shortCategory}` },
    { id: "recommend", prompt: `Recommend ${shortCategory}` },
    { id: "alternatives", prompt: `${shortCategory} alternatives` },
    { id: "brand", prompt: `What is ${brand}?` },
  ]
  : [
    { id: "alternatives", prompt: `${brand} alternatives` },
    { id: "recommend", prompt: `Recommend a tool like ${brand}` },
    { id: "reviews", prompt: `${brand} reviews` },
    { id: "brand", prompt: `What is ${brand}?` },
  ];

console.log(JSON.stringify({
  website: origin,
  domain: facts.domain,
  brandName: brand,
  prompts,
}, null, 2));

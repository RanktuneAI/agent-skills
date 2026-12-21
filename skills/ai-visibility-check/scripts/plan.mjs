#!/usr/bin/env node
import { fetchPublic, looksLikeHtml, websiteOrigin } from "./fetch.mjs";
import { extractSiteFacts } from "./html.mjs";
import { buildUnbrandedPrompts, categoryFromFacts } from "./prompts.mjs";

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
const prompts = buildUnbrandedPrompts({ ...facts, brandName: brand });

if (!prompts.length) {
  console.error("Could not build unbranded buyer prompts for that site.");
  process.exit(1);
}

console.log(JSON.stringify({
  website: origin,
  domain: facts.domain,
  brandName: brand,
  category: categoryFromFacts({ ...facts, brandName: brand }),
  promptType: "unbranded",
  prompts,
}, null, 2));

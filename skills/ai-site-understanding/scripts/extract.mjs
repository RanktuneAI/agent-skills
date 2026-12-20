#!/usr/bin/env node
import { fetchPublic, looksLikeHtml, websiteOrigin } from "./fetch.mjs";
import { extractSiteFacts, knowledgeProbes } from "./html.mjs";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/extract.mjs <website>");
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
console.log(JSON.stringify({
  ...facts,
  probes: knowledgeProbes(facts.brandName),
}, null, 2));

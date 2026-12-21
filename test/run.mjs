import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { crawlerAccess, summarizeRobots } from "../skills/ai-crawler-access/scripts/robots.mjs";
import { isPrivateIp, websiteOrigin } from "../skills/ai-crawler-access/scripts/fetch.mjs";
import { extractSiteFacts, knowledgeProbes } from "../skills/ai-site-understanding/scripts/html.mjs";
import { extractSiteFacts as extractVisibilityFacts } from "../skills/ai-visibility-check/scripts/html.mjs";
import { parseCompanyName as parseUnderstandingName } from "../skills/ai-site-understanding/scripts/brand.mjs";
import { parseCompanyName as parseVisibilityName } from "../skills/ai-visibility-check/scripts/brand.mjs";
import { buildUnbrandedPrompts, categoryFromFacts, promptContainsBrand } from "../skills/ai-visibility-check/scripts/prompts.mjs";

const robots = `
User-agent: *
Disallow: /private

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Allow: /
`;

assert.equal(crawlerAccess(robots, "GPTBot", "/"), "blocked");
assert.equal(crawlerAccess(robots, "ClaudeBot", "/"), "allowed");
assert.equal(crawlerAccess(robots, "PerplexityBot", "/"), "allowed");
assert.equal(crawlerAccess(robots, "PerplexityBot", "/private"), "blocked");
assert.equal(crawlerAccess(null, "GPTBot", "/"), "default");

const summary = summarizeRobots({ robotsText: robots, robotsFound: true, llmsFound: false });
assert.equal(summary.bots.find((bot) => bot.token === "GPTBot").robots, "blocked");
assert.match(summary.summary, /some/i);

assert.equal(websiteOrigin("example.com"), "https://example.com");
assert.equal(isPrivateIp("127.0.0.1"), true);
assert.equal(isPrivateIp("8.8.8.8"), false);

const facts = extractSiteFacts(`
  <html><head>
    <title>Northwind Analytics | Revenue dashboards</title>
    <meta name="description" content="Northwind Analytics builds revenue dashboards for B2B software companies.">
    <meta property="og:site_name" content="Northwind Analytics">
    <script type="application/ld+json">{"@type":"Organization","name":"Northwind Analytics","description":"Revenue dashboards for B2B software companies.","industry":"SaaS analytics"}</script>
  </head><body>
    <h1>Northwind Analytics</h1>
    <p>Revenue dashboards for B2B software companies.</p>
  </body></html>
`, "https://northwind.example/");

assert.equal(facts.brandName, "Northwind Analytics");
assert.match(facts.about, /revenue dashboards/i);
assert.deepEqual(knowledgeProbes(facts.brandName), [
  "What is Northwind Analytics?",
  "What does Northwind Analytics do?",
  "What industry is Northwind Analytics in?",
]);
assert.ok(facts.clarityScore >= 75);

const brandCases = [
  {
    html: `<html><head>
      <title>Ranktune | AI search visibility and content platform</title>
      <meta property="og:title" content="Ranktune | AI search visibility and content platform">
    </head></html>`,
    url: "https://tryranktune.com/",
    brandName: "Ranktune",
  },
  {
    html: `<html><head>
      <title>Anchorclick | LinkedIn</title>
      <meta property="og:title" content="Anchorclick | LinkedIn">
    </head></html>`,
    url: "https://anchorclick.com/",
    brandName: "Anchorclick",
  },
  {
    html: `<html><head><title>Home</title></head></html>`,
    url: "https://help-scout.com/",
    brandName: "Help Scout",
  },
  {
    html: `<html><head>
      <title>Ranktune | AI search visibility</title>
      <script type="application/ld+json">{"@type":"WebSite","name":"Ranktune | AI search visibility and content platform"}</script>
      <script type="application/ld+json">{"@type":"Organization","name":"Ranktune"}</script>
    </head></html>`,
    url: "https://tryranktune.com/",
    brandName: "Ranktune",
  },
  {
    html: `<html><head>
      <title>Heating and Air Conditioning Services Near You</title>
      <script type="application/ld+json">{"@type":"Organization","name":"Heating and Air Conditioning Services Near You"}</script>
    </head></html>`,
    url: "https://clarkcomfort.com/",
    brandName: "Clarkcomfort",
  },
  {
    html: `<html><head>
      <title>Ranktune | AI search visibility</title>
      <meta property="og:site_name" content="Ranktune">
    </head></html>`,
    url: "https://tryranktune.com/",
    brandName: "Ranktune",
  },
];

for (const brandCase of brandCases) {
  assert.equal(extractSiteFacts(brandCase.html, brandCase.url).brandName, brandCase.brandName);
  assert.equal(extractVisibilityFacts(brandCase.html, brandCase.url).brandName, brandCase.brandName);
}

assert.equal(parseUnderstandingName({
  title: "Anchorclick | LinkedIn",
  domain: "anchorclick.com",
}), "Anchorclick");
assert.equal(parseVisibilityName({
  siteName: "Ranktune",
  title: "Ranktune | AI search visibility",
  domain: "tryranktune.com",
}), "Ranktune");
assert.equal(parseUnderstandingName({ domain: "help-scout.com" }), "Help Scout");
assert.equal(parseVisibilityName({ domain: "help-scout.com" }), "Help Scout");

const unbrandedPrompts = buildUnbrandedPrompts({
  brandName: "Ranktune",
  domain: "tryranktune.com",
  title: "Ranktune | AI search visibility and content platform",
  description: "Measure and improve your website's visibility in AI search with reliable analytics and AI-optimized content.",
  industry: "",
});
assert.ok(unbrandedPrompts.length >= 3);
assert.equal(unbrandedPrompts.some((item) => promptContainsBrand(item.prompt, "Ranktune", "tryranktune.com")), false);
assert.equal(unbrandedPrompts.some((item) => /what is/i.test(item.prompt)), false);
assert.match(unbrandedPrompts[0].prompt, /search visibility/i);
assert.equal(unbrandedPrompts.some((item) => /Recommend an AI search visibility/i.test(item.prompt)), false);
assert.equal(unbrandedPrompts.some((item) => /Recommend AI search visibility tools/i.test(item.prompt)), true);

const agencyFacts = {
  brandName: "Anchorclick",
  domain: "anchorclick.com",
  title: "SEO and AI visibility agency | Anchorclick",
  description: "Anchorclick runs content, search, ads, and follow-up so your business gets found and more of that attention turns into customers.",
  industry: "",
  headings: [{ text: "AI visibility" }, { text: "SEO" }],
};
assert.equal(categoryFromFacts(agencyFacts), "SEO and AI visibility agency");
const agencyPrompts = buildUnbrandedPrompts(agencyFacts);
assert.equal(agencyPrompts.some((item) => /runs content/i.test(item.prompt)), false);
assert.equal(agencyPrompts.some((item) => promptContainsBrand(item.prompt, "Anchorclick", "anchorclick.com")), false);
assert.match(agencyPrompts[0].prompt, /SEO and AI visibility agency/);
assert.equal(agencyPrompts.some((item) => /Recommend a SEO\b/.test(item.prompt)), false);

const dir = mkdtempSync(join(tmpdir(), "ranktune-skills-"));
const sitePath = join(dir, "site.json");
const answersPath = join(dir, "answers.json");
writeFileSync(sitePath, JSON.stringify(facts));
writeFileSync(answersPath, JSON.stringify([
  { prompt: "What is Northwind Analytics?", answer: "Northwind Analytics is a SaaS analytics company that builds revenue dashboards for B2B software companies." },
  { prompt: "What does Northwind Analytics do?", answer: "Northwind Analytics provides revenue dashboards for B2B software companies." },
  { prompt: "What industry is Northwind Analytics in?", answer: "Northwind Analytics is in SaaS analytics." },
]));

const scored = spawnSync(process.execPath, [
  "skills/ai-site-understanding/scripts/score.mjs",
  "--site", sitePath,
  "--answers", answersPath,
], { encoding: "utf8" });
assert.equal(scored.status, 0, scored.stderr);
const understanding = JSON.parse(scored.stdout);
assert.ok(understanding.knowledgeScore >= 75);

const resultsPath = join(dir, "results.json");
writeFileSync(resultsPath, JSON.stringify([
  {
    query: "What is Northwind Analytics?",
    answer: "Northwind Analytics builds revenue dashboards. Source: https://northwind.example/about",
    citations: ["https://northwind.example/about"],
  },
  {
    query: "Best SaaS analytics",
    answer: "Northwind Analytics builds revenue dashboards. Source: https://northwind.example/about",
    citations: ["https://northwind.example/about"],
  },
  {
    query: "SaaS analytics alternatives",
    answer: "Several vendors compete in SaaS analytics.",
    citations: ["https://other.example/roundup"],
  },
]));

const visibilityRun = spawnSync(process.execPath, [
  "skills/ai-visibility-check/scripts/score.mjs",
  "--domain", "northwind.example",
  "--brand", "Northwind Analytics",
  "--results", resultsPath,
], { encoding: "utf8" });
assert.equal(visibilityRun.status, 0, visibilityRun.stderr);
const visibility = JSON.parse(visibilityRun.stdout);
assert.equal(visibility.promptType, "unbranded");
assert.equal(visibility.results.length, 2);
assert.equal(visibility.mentionRate, 50);
assert.equal(visibility.citationRate, 50);
assert.equal(visibility.presenceRate, 50);
assert.equal(visibility.results[0].cited, true);
assert.equal(visibility.results[0].mentioned, true);
assert.equal(visibility.results[1].cited, false);
assert.ok(visibility.visibilityScore > 0);
assert.ok(visibility.results[0].points > visibility.results[1].points);
assert.equal(visibility.results.some((row) => /what is northwind/i.test(row.prompt)), false);

const citationOnlyPath = join(dir, "citation-only.json");
writeFileSync(citationOnlyPath, JSON.stringify([
  {
    prompt: "Best SaaS analytics",
    answer: "Several vendors compete in SaaS analytics.",
    citations: [{ url: "https://northwind.example/about", title: "Northwind Analytics" }],
  },
]));
const citationOnlyRun = spawnSync(process.execPath, [
  "skills/ai-visibility-check/scripts/score.mjs",
  "--domain", "northwind.example",
  "--brand", "Northwind Analytics",
  "--results", citationOnlyPath,
], { encoding: "utf8" });
assert.equal(citationOnlyRun.status, 0, citationOnlyRun.stderr);
const citationOnly = JSON.parse(citationOnlyRun.stdout);
assert.equal(citationOnly.mentionRate, 0);
assert.equal(citationOnly.citationRate, 100);
assert.equal(citationOnly.presenceRate, 100);
assert.ok(citationOnly.visibilityScore > 0);

for (const skill of ["ai-crawler-access", "ai-site-understanding", "ai-visibility-check"]) {
  const markdown = readFileSync(`skills/${skill}/SKILL.md`, "utf8");
  assert.match(markdown, new RegExp(`^---\\nname: ${skill}\\n`, "m"));
  assert.match(markdown, /license: MIT/);
}
assert.match(readFileSync("skills/ai-visibility-check/SKILL.md", "utf8"), /unbranded buyer prompts/i);

console.log("agent-skills tests passed");

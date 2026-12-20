import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { crawlerAccess, summarizeRobots } from "../skills/ai-crawler-access/scripts/robots.mjs";
import { isPrivateIp, websiteOrigin } from "../skills/ai-crawler-access/scripts/fetch.mjs";
import { extractSiteFacts, knowledgeProbes } from "../skills/ai-site-understanding/scripts/html.mjs";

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
assert.equal(visibility.mentionRate, 50);
assert.equal(visibility.citationRate, 50);
assert.equal(visibility.presenceRate, 50);
assert.equal(visibility.results[0].cited, true);
assert.equal(visibility.results[0].mentioned, true);
assert.equal(visibility.results[1].cited, false);
assert.ok(visibility.visibilityScore > 0);
assert.ok(visibility.results[0].points > visibility.results[1].points);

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

console.log("agent-skills tests passed");

#!/usr/bin/env node
import { fetchPublic, looksLikeChallenge, looksLikeHtml, websiteOrigin } from "./fetch.mjs";
import { AI_CRAWLERS, summarizeRobots } from "./robots.mjs";

function usage() {
  console.error("Usage: node scripts/check.mjs <website> [path]");
  process.exit(1);
}

const input = process.argv[2];
const path = process.argv[3] || "/";
if (!input) usage();

const origin = websiteOrigin(input);
if (!origin) {
  console.error("Enter a public website.");
  process.exit(1);
}

const targetPath = path.startsWith("/") ? path : `/${path}`;
const pageUrl = `${origin}${targetPath}`;

const [robots, llms, homepage] = await Promise.all([
  fetchPublic(`${origin}/robots.txt`, { accept: "text/plain,*/*;q=0.8" }),
  fetchPublic(`${origin}/llms.txt`, { accept: "text/plain,*/*;q=0.8" }),
  fetchPublic(pageUrl),
]);

const robotsFound = robots.ok && !looksLikeHtml(robots.text);
const llmsFound = llms.ok && !looksLikeHtml(llms.text) && llms.text.trim().length > 0;
const robotsReport = summarizeRobots({
  robotsText: robotsFound ? robots.text : "",
  robotsFound,
  llmsFound,
  path: targetPath,
});

const live = [];
for (const bot of AI_CRAWLERS) {
  if (!bot.liveUserAgent) {
    live.push({
      token: bot.token,
      skipped: true,
      reason: "This token is a robots.txt control, not a separate live user agent.",
    });
    continue;
  }
  const response = await fetchPublic(pageUrl, { userAgent: bot.liveUserAgent });
  const blockedStatus = response.status === 401 || response.status === 403 || response.status === 429;
  const challenge = looksLikeChallenge(response.text);
  live.push({
    token: bot.token,
    skipped: false,
    status: response.status,
    url: response.url,
    reachable: response.ok && !challenge,
    blocked: blockedStatus || challenge || response.status === 0,
    challenge,
    error: response.error,
  });
}

const liveBlocked = live.filter((row) => row.blocked).length;
const report = {
  website: origin,
  path: targetPath,
  robotsTxt: {
    found: robotsFound,
    status: robots.status,
    url: `${origin}/robots.txt`,
  },
  llmsTxt: {
    found: llmsFound,
    status: llms.status,
    url: `${origin}/llms.txt`,
  },
  homepage: {
    status: homepage.status,
    reachable: homepage.ok,
    url: homepage.url || pageUrl,
  },
  summary: robotsReport.summary,
  crawlers: robotsReport.bots.map((bot) => {
    const visit = live.find((row) => row.token === bot.token);
    return { ...bot, live: visit };
  }),
  liveBlocked,
};

console.log(JSON.stringify(report, null, 2));

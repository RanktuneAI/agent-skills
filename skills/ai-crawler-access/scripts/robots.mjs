export const AI_CRAWLERS = [
  { token: "GPTBot", name: "ChatGPT crawler", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot" },
  { token: "ChatGPT-User", name: "ChatGPT user fetch", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot" },
  { token: "OAI-SearchBot", name: "ChatGPT search", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot" },
  { token: "ClaudeBot", name: "Claude crawler", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +https://www.anthropic.com)" },
  { token: "Claude-User", name: "Claude user fetch", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +https://www.anthropic.com)" },
  { token: "PerplexityBot", name: "Perplexity crawler", liveUserAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" },
  { token: "Google-Extended", name: "Google AI training", liveUserAgent: "" },
  { token: "Googlebot", name: "Googlebot", liveUserAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  { token: "Applebot-Extended", name: "Apple AI", liveUserAgent: "" },
  { token: "Applebot", name: "Applebot", liveUserAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)" },
  { token: "Bytespider", name: "Bytespider", liveUserAgent: "Mozilla/5.0 (compatible; Bytespider; https://zhanzhang.toutiao.com/)" },
  { token: "CCBot", name: "Common Crawl", liveUserAgent: "CCBot/2.0 (https://commoncrawl.org/faq/)" },
  { token: "Amazonbot", name: "Amazonbot", liveUserAgent: "Mozilla/5.0 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)" },
  { token: "meta-externalagent", name: "Meta AI", liveUserAgent: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)" },
];

function stripComment(line) {
  const hash = line.indexOf("#");
  return (hash === -1 ? line : line.slice(0, hash)).trim();
}

export function parseRobots(robotsText) {
  const groups = [];
  let current = null;
  const start = () => {
    current = { agents: [], rules: [] };
    groups.push(current);
  };

  String(robotsText || "")
    .split(/\r?\n/)
    .forEach((raw) => {
      const line = stripComment(raw);
      if (!line) return;
      const split = line.indexOf(":");
      if (split === -1) return;
      const field = line.slice(0, split).trim().toLowerCase();
      const value = line.slice(split + 1).trim();
      if (field === "user-agent") {
        if (!value) return;
        if (!current || current.rules.length) start();
        current.agents.push(value.toLowerCase());
        return;
      }
      if (field !== "allow" && field !== "disallow") return;
      if (!current) start();
      current.rules.push({ allow: field === "allow", path: value });
    });

  return groups.filter((group) => group.agents.length);
}

function escapeRegExp(value) {
  return value.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function pathMatches(pattern, path) {
  if (!pattern) return false;
  let source = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "*") source += ".*";
    else if (char === "$" && i === pattern.length - 1) source += "$";
    else source += escapeRegExp(char);
  }
  return new RegExp(source).test(path);
}

function decide(rules, path) {
  let winner = null;
  rules.forEach((rule) => {
    if (!pathMatches(rule.path, path)) return;
    if (!winner || rule.path.length > winner.path.length || (rule.path.length === winner.path.length && rule.allow)) {
      winner = rule;
    }
  });
  return winner ? winner.allow : true;
}

export function crawlerAccess(robotsText, token, path = "/") {
  if (robotsText == null) return "default";
  const groups = parseRobots(robotsText);
  const needle = String(token || "").toLowerCase();
  const specific = groups.filter((group) =>
    group.agents.some((agent) => agent !== "*" && (needle === agent || needle.includes(agent))),
  );
  const chosen = specific.length ? specific : groups.filter((group) => group.agents.includes("*"));
  return decide(chosen.flatMap((group) => group.rules), path) ? "allowed" : "blocked";
}

export function summarizeRobots({ robotsText, robotsFound, llmsFound, path = "/" }) {
  const bots = AI_CRAWLERS.map((bot) => ({
    token: bot.token,
    name: bot.name,
    robots: robotsFound ? crawlerAccess(robotsText, bot.token, path) : "default",
  }));
  const blocked = bots.filter((bot) => bot.robots === "blocked").length;
  let summary = "No robots.txt was found, so these AI crawlers are allowed by default.";
  if (robotsFound && blocked === 0) summary = "robots.txt does not block these AI crawlers.";
  if (robotsFound && blocked === bots.length) summary = "robots.txt blocks these AI crawlers.";
  if (robotsFound && blocked > 0 && blocked < bots.length) summary = "robots.txt blocks some of these AI crawlers.";
  return {
    robotsFound: Boolean(robotsFound),
    llmsTxtFound: Boolean(llmsFound),
    bots,
    summary,
  };
}

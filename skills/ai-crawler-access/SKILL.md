---
name: ai-crawler-access
description: Checks whether AI crawlers can visit a public website by reading robots.txt, fetching pages with crawler user agents, and looking for llms.txt. Use when the user asks if GPTBot, ClaudeBot, PerplexityBot, Google-Extended, or other AI crawlers are blocked, allowed, or able to reach a site.
license: MIT
compatibility: Requires Node.js 18+ and network access to the public website.
---

# AI crawler access

Check whether AI crawlers can visit a public site. Use the bundled script. Do not guess from memory.

## Workflow

1. Get a public website URL from the user.
2. Run:

```bash
node scripts/check.mjs https://example.com
```

Optional second argument checks a path other than `/`:

```bash
node scripts/check.mjs https://example.com /pricing
```

3. Read the JSON report.
4. Tell the user, in plain language:
   - whether `robots.txt` was found
   - which crawlers robots.txt blocks or allows
   - which live user-agent fetches succeeded, were blocked, or hit a challenge page
   - whether `/llms.txt` is published
5. If a crawler is blocked, quote the matching robots rule or HTTP status. Recommend allowing that user agent on public pages if the user wants AI systems to read the site.

## How to read the report

- `robots: "blocked"` means robots.txt disallows that crawler on the checked path.
- `robots: "allowed"` means a matching robots group allows the path.
- `robots: "default"` means no robots.txt was found, so crawlers are allowed by default.
- `live.reachable: true` means the page returned a successful response to that crawler user agent.
- `live.skipped: true` means the token is a robots.txt control such as `Google-Extended`, not a separate live user agent.
- `llmsTxt.found: true` means `/llms.txt` exists. That file is optional. Missing `llms.txt` does not block crawlers.

## Limits

- This checks public pages only. It does not log into the site.
- A CDN or WAF can still block a real crawler even when this script succeeds.
- robots.txt is a request, not an enforcement layer. Report both the robots result and the live fetch.

## Report template

```markdown
# AI crawler access for [domain]

## Summary
[one paragraph]

## robots.txt
- Found: yes/no
- llms.txt: yes/no

## Crawlers
| Crawler | robots.txt | Live fetch |
| --- | --- | --- |
| GPTBot | allowed/blocked/default | 200 / 403 / skipped |

## Fixes
1. [specific robots.txt or WAF change]
```

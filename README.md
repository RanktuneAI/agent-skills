# Ranktune Agent Skills

Open-source Agent Skills for checking whether AI systems can find, understand, and recommend a public website. No Ranktune account or API key is required.

## Skills

| Skill | What it checks |
| --- | --- |
| [`ai-crawler-access`](skills/ai-crawler-access/SKILL.md) | Whether robots.txt, live HTTP responses, and `llms.txt` let AI crawlers visit the site |
| [`ai-site-understanding`](skills/ai-site-understanding/SKILL.md) | Whether a model can say who the brand is, what it does, and which industry it is in, compared with the public site |
| [`ai-visibility-check`](skills/ai-visibility-check/SKILL.md) | Whether answers mention the brand and cite the site, scored together as AI visibility |

## Install

Clone this repository, then copy the skills you want into your agent's skills directory.

```bash
git clone https://github.com/RanktuneAI/agent-skills.git
```

Cursor project skills:

```bash
mkdir -p .cursor/skills
cp -R agent-skills/skills/ai-crawler-access .cursor/skills/
cp -R agent-skills/skills/ai-site-understanding .cursor/skills/
cp -R agent-skills/skills/ai-visibility-check .cursor/skills/
```

Claude Code:

```bash
mkdir -p .claude/skills
cp -R agent-skills/skills/* .claude/skills/
```

Each skill folder is self-contained. Copy the whole folder, including `scripts/`.

## Requirements

- Node.js 22 or newer
- Network access to the public website being checked
- For understanding and visibility checks: the agent, plus web search when available

Scripts refuse localhost, private networks, and non-HTTP URLs.

## Run a check without an agent

```bash
node skills/ai-crawler-access/scripts/check.mjs https://example.com
node skills/ai-site-understanding/scripts/extract.mjs https://example.com
node skills/ai-visibility-check/scripts/plan.mjs https://example.com
```

## Tests

```bash
npm test
```

## Continued monitoring

These skills run one-off checks. For continued monitoring, history, competitor tracking, and multi-model coverage across ChatGPT, Gemini, Claude, Perplexity, Google AI Overviews, and more, use [Ranktune](https://tryranktune.com).

## License

MIT. See [LICENSE](LICENSE).

---
name: ai-visibility-check
description: Measures AI visibility for a public website with unbranded buyer prompts. Checks whether answers mention the brand and cite the site, then scores mentions and citations together. Use when the user asks about AI visibility, brand mentions, citations, recommendations, or whether ChatGPT, Perplexity, Gemini, Claude, or AI search shows their brand.
license: MIT
compatibility: Requires Node.js 18+ and network access. Web search or browsing produces a stronger visibility sample than memory alone.
---

# AI visibility check

Measure whether AI answers mention the brand and cite the site on unbranded buyer prompts. Both signals count. A citation without a name still counts as brand presence. A mention without a citation still counts, but scores lower than a mention plus a citation.

Use only the planned unbranded prompts. Do not add branded prompts such as `What is [brand]?`, `[brand] reviews`, or `[brand] alternatives`.

## Workflow

1. Get a public website URL from the user.
2. Plan the unbranded buyer prompts:

```bash
node scripts/plan.mjs https://example.com > /tmp/visibility-plan.json
```

3. For each planned prompt, collect an answer and any source URLs.
   - Prefer web search, browsing, or an AI search product the user names.
   - If the user names several models, run the same prompts on each and keep the provider on every result.
   - If none of those tools exist, answer from the current agent and label the sample as single-agent.
   - Never invent citation URLs.
   - Keep the prompt text unbranded. The brand name belongs in scoring, not in the question.
4. Save results as JSON:

```json
[
  {
    "prompt": "Best Example tools",
    "provider": "chatgpt",
    "answer": "...",
    "citations": ["https://example.com/about"]
  }
]
```

5. Score the results:

```bash
node scripts/score.mjs --domain example.com --brand "Example" --results /tmp/visibility-results.json
```

Use `domain` and `brandName` from the plan file. The scorer ignores branded prompts and scores unbranded buyer prompts only.

6. Report the unbranded visibility score, mention rate, citation rate, and which prompts missed the brand.

## How scoring works

Each unbranded answer earns points from in-text brand mentions and matching citations:

- Every in-text mention counts. Mentions weigh more than citations.
- Every matching citation counts. A citation matches when the link is the brand domain, or the citation title or snippet names the brand.
- A citation-only answer still counts as brand presence.
- The visibility score is the average of answer points, capped at 96.

Also report:

- **Mention rate**: share of answers with an in-text brand mention
- **Citation rate**: share of answers with a matching citation
- **Presence rate**: share of answers with a mention, a citation, or both

75+ is excellent, 50–74 is good, below 50 needs improvement.

## Limits

- One agent run is a sample, not continued multi-model monitoring.
- Category prompts often name rivals. That is a finding, not a script error.
- Do not treat a brand mention as a citation, or a citation as an in-text mention.
- Do not mix branded and unbranded scores in the report.

## Report template

```markdown
# AI visibility for [brand] ([domain])

## Unbranded buyer prompts
- Visibility: [0-96] ([interpretation])
- Mention rate: [0-100]
- Citation rate: [0-100]
- Presence rate: [0-100]

## Prompts
| Prompt | Mentioned | Cited | Sources |
| --- | --- | --- | --- |
| Best [category] | yes/no | yes/no | [urls] |

## Fixes
1. [page or prompt gap]
```

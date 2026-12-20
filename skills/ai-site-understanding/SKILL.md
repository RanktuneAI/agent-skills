---
name: ai-site-understanding
description: Measures how well AI understands a public website by extracting the brand facts from the site, asking who the brand is, what it does, and which industry it is in, then scoring the answers against the page. Use when the user asks whether ChatGPT, Claude, Gemini, or another model knows or understands their brand or website.
license: MIT
compatibility: Requires Node.js 18+ and network access to the public website.
---

# AI site understanding

Measure whether a model can identify a brand from a public website. Keep model answers separate from the site extract until scoring.

## Workflow

1. Get a public website URL from the user.
2. **Answer first, from model knowledge or web search. Do not fetch the site yet.**
   - If the brand name is unknown, ask the user or use the domain label only.
   - Answer these probes in writing:
     - `What is [brand]?`
     - `What does [brand] do?`
     - `What industry is [brand] in?`
   - If web search is available, you may use it. Say whether each answer came from memory or search.
3. Save the answers as JSON:

```json
[
  { "prompt": "What is Example?", "answer": "..." },
  { "prompt": "What does Example do?", "answer": "..." },
  { "prompt": "What industry is Example in?", "answer": "..." }
]
```

4. Extract the site facts:

```bash
node scripts/extract.mjs https://example.com > /tmp/site-facts.json
```

5. If the extracted `brandName` differs from the name used in the probes, rerun the three probes with the extracted name, still without pasting the site extract into the answers.
6. Score the answers:

```bash
node scripts/score.mjs --site /tmp/site-facts.json --answers /tmp/answers.json
```

7. Report the knowledge score, content-clarity score, each probe, and the gaps.

## How to read the scores

- **Knowledge score** is how well the answers identify the brand, describe the offer, and name a matching category. 75+ is excellent, 50–74 is good, below 50 needs improvement.
- **Content-clarity score** is whether the homepage itself states the brand name, offer, title, and Organization schema. A clear page can still have a low knowledge score if models do not know the brand.
- Do not mix the two scores into one number.

## Limits

- This is a sample of one agent, not a live check of every AI engine.
- If the user wants ChatGPT, Gemini, or Perplexity specifically, say which system actually answered.
- Do not invent facts the site does not support.

## Report template

```markdown
# AI understanding for [brand] ([domain])

## Scores
- Knowledge: [0-100] ([interpretation])
- Content clarity: [0-100]

## Probe results
- What is [brand]? — [score] — [gap or correct]
- What does [brand] do? — [score] — [gap or correct]
- What industry is [brand] in? — [score] — [gap or correct]

## Site facts used
- Brand: [...]
- Offer: [...]

## Fixes
1. [on-page clarity or off-site recognition fix]
```

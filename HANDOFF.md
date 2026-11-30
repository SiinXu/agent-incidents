# Agent 安全事故库 — preview handoff

- Preview: https://siinxu.github.io/agent-incidents/
- Repo: https://github.com/SiinXu/agent-incidents
- Style: black-and-white investigative case file; bold sans (Archivo Black); warning orange-red; CASE 0001-style numbers. No beige paper, no line drawings, no blue/purple.
- Subdomain `incidents.incidental.site` is **not bound**.

## Unattended updates
- Cron: GitHub Actions `Hourly ingest` at `20 * * * *` UTC (workflow_dispatch available). No LLM, no AI credits.
- Sources: AI Incident Database RSS, Hacker News Algolia (incident-like queries), Simon Willison `https://simonwillison.net/atom/everything/` (filtered).
- New rows are marked `auto-collected, pending review`. Fetch failure leaves the previous `data/incidents.json` in place; the job fails so GitHub can email.
- Page shows “updated X minutes ago” from `data/meta.json` `lastFetchAt`.
- Keepalive workflow commits `data/heartbeat.txt` every 14 days so scheduled Actions are not disabled after 60 days.
- Confirm it is still running: Actions tab, or `lastFetchAt` on `main`.

## Anti-scraping (preview)
- `robots.txt` disallows GPTBot, CCBot, ClaudeBot, Bytespider, etc., and `/data/`; Googlebot/Bingbot may still crawl HTML pages.
- Bot Fight Mode / Worker rate limits land after the site is proxied via Cloudflare (when a subdomain is later bound). Not applied on raw github.io.
- Verify: `curl -A GPTBot https://siinxu.github.io/agent-incidents/robots.txt` should show `Disallow: /` for that bot. github.io itself will still serve the file; obedient crawlers must honor robots.txt.

# The Incident Ledger (Agent incident archive)

Preview site by **Incidental AI**. Public archive of *reported* AI agent failures (data deletion, prompt injection, overreach, leaked secrets, tool misuse). Every reviewed entry cites original sources. Nothing here is invented.

- Preview: https://siinxu.github.io/agent-incidents/
- Planned subdomain `incidents.incidental.site` is **not bound** until confirmed.
- Seed: 19 verified incidents. Content translations currently ship in English, Simplified Chinese, Traditional Chinese, and Japanese; remaining UI locales are translated, with further incident-body translations to follow.

## Unattended updates

| | |
|---|---|
| Cadence | GitHub Actions hourly (`20 * * * *`, about :20 every hour UTC) plus `workflow_dispatch` |
| Sources | [AI Incident Database RSS](https://incidentdatabase.ai/rss.xml), Hacker News Algolia (agent / prompt-injection queries), [Simon Willison prompt-injection feed](https://simonwillison.net/tags/prompt-injection/atom/) |
| New items | Appended automatically and marked `auto-collected, pending review` if cause/prevention cannot be confirmed from the source. No human publish step, no LLM. |
| Failure | Previous `data/incidents.json` is left in place; the job exits non-zero so GitHub can email the failure. Partial source failure still keeps prior records. |
| Last updated | `data/meta.json` `lastFetchAt` — the page shows a live “updated X minutes ago” time. |
| Keepalive | `.github/workflows/keepalive.yml` commits `data/heartbeat.txt` every 14 days so scheduled Actions are not disabled after 60 days of inactivity. |

How to confirm it is still running unattended: open the Actions tab for **Hourly ingest**, or check `data/meta.json` `lastFetchAt` on `main` (should move at least hourly after a successful run).

## Local preview

```bash
python3 -m http.server 8080
# open http://127.0.0.1:8080/
```

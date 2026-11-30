# The Incident Ledger

<p align="center">
  <img src="docs/images/banner.jpg" alt="The Incident Ledger preview: a black-and-white case-file archive with a featured incident card and an orange-red accent" width="100%">
</p>

<p align="center">
  <a href="https://siinxu.github.io/agent-incidents/"><img src="https://img.shields.io/badge/preview-GitHub%20Pages-e53916?style=flat-square&labelColor=111111" alt="Live preview on GitHub Pages"></a>
  <a href="https://github.com/SiinXu/agent-incidents/deployments/github-pages"><img src="https://img.shields.io/github/deployments/SiinXu/agent-incidents/github-pages?style=flat-square&label=Pages%20deploy" alt="GitHub Pages deploy status"></a>
  <a href="https://github.com/SiinXu/agent-incidents/actions/workflows/hourly-ingest.yml"><img src="https://github.com/SiinXu/agent-incidents/actions/workflows/hourly-ingest.yml/badge.svg" alt="Hourly ingest workflow status"></a>
  <img src="https://img.shields.io/badge/ingest-hourly%20Worker%20cron-111111?style=flat-square" alt="Hourly ingest triggered by a Cloudflare Worker cron">
  <img src="https://img.shields.io/badge/languages-10-111111?style=flat-square" alt="10 interface languages">
  <a href="https://github.com/SiinXu/agent-incidents/commits/main"><img src="https://img.shields.io/github/last-commit/SiinXu/agent-incidents?style=flat-square&label=last%20update" alt="Last update"></a>
  <img src="https://img.shields.io/badge/license-not%20specified-lightgrey?style=flat-square" alt="No license file is published in this repository">
</p>

A public record of **reported** AI agent failures — data deletion, prompt injection, overreach, leaked secrets, tool misuse, and related cases. Every reviewed entry cites original sources. Nothing here is invented.

**Live preview:** [https://siinxu.github.io/agent-incidents/](https://siinxu.github.io/agent-incidents/)

The planned hostname `incidents.incidental.site` is **not bound** yet. This project is available only as a GitHub Pages preview.

## Screenshots

<p align="center">
  <img src="docs/images/desktop.jpg" alt="Desktop preview of The Incident Ledger, with the featured case, data highlights, and search" width="73%">
  &nbsp;
  <img src="docs/images/mobile.jpg" alt="Mobile preview of The Incident Ledger" width="24%">
</p>

<p align="center">
  <img src="docs/images/modal.jpg" alt="Case preview dialog with what happened, root cause, prevention, and original sources" width="73%">
</p>

## Highlights

- Editorial case-file layout: featured lead case, real-count highlights, category groups, and a mixed large / medium / small card grid
- Self-made dossier collage and category stamps, ink and cool-gray paper, warning orange-red — no blue or purple in the interface
- Filters, search, and a live “updated X minutes ago” line driven by the last successful fetch
- Ten interface languages: English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Spanish, French, German, Portuguese, and Arabic
- Reviewed cases include title, date, category, product, what happened, root cause, prevention, and source links, with body copy in all ten languages
- Auto-collected candidates stay visible and are clearly marked **pending review** until cause and prevention can be confirmed

## In the ledger now

Counts below are taken from `data/incidents.json` and `data/meta.json` at the time of writing. Last successful ingest: 29 November 2026, 10:54 PM America/New_York.

| | |
| --- | --- |
| Records in the ledger | **37** |
| Reviewed | **19** |
| Pending review | **18** |
| Years covered | **2023–2026** |
| Prompt injection | 28 |
| Overreach | 2 |
| Unauthorized action | 2 |
| Secret leak | 2 |
| Supply chain | 2 |
| Data deletion | 1 |

## Data sources

The hourly job uses these public feeds as **discovery sources**. The ledger links to original reporting. Auto-collected items that cannot be fully confirmed from the source are stored with the status `auto-collected, pending review` and shown with that label in the preview.

| Source | How it is used | License and attribution |
| --- | --- | --- |
| [AI Incident Database](https://incidentdatabase.ai/) RSS ([feed](https://incidentdatabase.ai/rss.xml)) | Candidate incidents from the public RSS feed | Operated by the Responsible AI Collaborative. Named database collections (including incidents) are licensed under a Creative Commons Attribution-ShareAlike license; the text of individual reports is excluded. See the [AIID terms of use](https://incidentdatabase.ai/terms-of-use/). This ledger uses the feed as a lead source and does not republish AIID report text. |
| [Hacker News Search API](https://hn.algolia.com/api) (Algolia) | Candidate stories on agents and prompt injection | Official Hacker News search. Story text remains copyright of the original posters. Matches are used as leads; the original item and downstream articles are linked rather than copied. |
| [Simon Willison](https://simonwillison.net/) ([Atom feed](https://simonwillison.net/atom/everything/)) | Candidate posts on agent failures and prompt injection, filtered from the site-wide feed | The blog software is open source; the writing is copyright Simon Willison. Posts are used as leads and linked, not republished. |

## How auto-update works

GitHub Actions `schedule` events on this repository have not been firing, so the hourly update does **not** rely on GitHub's own cron.

- A Cloudflare Worker named `agent-incidents-cron` runs on cron `20 * * * *` (about 20 minutes past every hour, UTC). It has no custom domain and no `incidental.site` route. Each tick calls the GitHub API to start **Hourly ingest** with `workflow_dispatch`. The Worker does not call a language model.
- **Hourly ingest** (`.github/workflows/hourly-ingest.yml`) is a deterministic Python script. It still declares a GitHub `schedule` as a backup, and it can be started by hand or by the Worker.
- On success the job updates `data/incidents.json` and writes `lastFetchAt` to `data/meta.json`. A successful run that commits this metadata also counts as repository activity. The preview shows a live relative time from that stamp (displayed in America/New_York).
- On failure the previous data files are left in place. The job exits non-zero so GitHub can email the failure. If only some sources fail, existing records are kept.
- The same ingest job refreshes `data/heartbeat.txt` when that file is more than 13 days old, so keepalive does not depend on the separate scheduled Keepalive workflow. `.github/workflows/keepalive.yml` remains as a manual backup (`workflow_dispatch`); its own 14-day GitHub schedule is not relied on.

To confirm it is still running unattended, open the Actions tab for Hourly ingest and look for recent `workflow_dispatch` runs, or check `lastFetchAt` on `main`.

## Tech stack

- Static HTML, CSS, and JavaScript on GitHub Pages (`main` branch, site root)
- Hourly ingest on GitHub Actions, started by the `agent-incidents-cron` Cloudflare Worker
- Data in `data/incidents.json` and `data/meta.json`; interface strings in `i18n/ui.json`
- Typography: Big Shoulders Display, Source Sans 3, and IBM Plex Mono

## Local preview

```bash
python3 -m http.server 8080
# open http://127.0.0.1:8080/
```

## Project status

This is a preview. The Incidental AI subdomain for this archive has not been bound. Do not treat `incidents.incidental.site` as a live site.

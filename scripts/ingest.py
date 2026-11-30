#!/usr/bin/env python3
"""Hourly ingest of public AI-agent incident candidates. No LLM calls.
On fetch failure, leave existing data files untouched and exit non-zero
after retries so GitHub can email the failure."""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "incidents.json"
META = ROOT / "data" / "meta.json"
UA = "IncidentalAI-IncidentLedger/1.0 (https://github.com/SiinXu/agent-incidents)"
TIMEOUT = 25
RETRIES = 3

QUERIES = [
    "prompt injection agent",
    "AI agent deleted",
    "copilot prompt injection",
    "agent exfiltration",
    "MCP prompt injection",
]
HN = "https://hn.algolia.com/api/v1/search_by_date"
AIDB = "https://incidentdatabase.ai/rss.xml"
WILLISON_FEEDS = [
    "https://simonwillison.net/atom/everything/",
]
STRONG = re.compile(
    r"(prompt[- ]injection|exfiltrat|data leak|leaked secrets?|wiped|deleted .{0,40}(database|production|repo|project|files?)|zero[- ]click|CVE-\d+|vulnerab|hijack|went rogue|catastrophic|unauthorized (access|action|publish)|supply[- ]chain)",
    re.I,
)
SKIP_TITLE = re.compile(r"^(show hn|launch hn|ask hn)\b", re.I)
PRODUCTY = re.compile(r"\b(open[- ]source|i built|we built|harness|guardrail|firewall|sandbox|gateway|scanner)\b", re.I)
KEYWORDS = STRONG  # used by source filters too


def log(msg: str) -> None:
    print(msg, flush=True)

def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/json, text/xml, */*"})
    last_err = None
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            last_err = e
            log(f"fetch fail {attempt}/{RETRIES} {url}: {e}")
            if e.code in (404, 401, 403, 410):
                break
            time.sleep(2 * attempt)
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            last_err = e
            log(f"fetch fail {attempt}/{RETRIES} {url}: {e}")
            time.sleep(2 * attempt)
    raise RuntimeError(f"failed to fetch {url}: {last_err}")

def load_json(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))

def slug(title: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (title or "").lower()).strip("-")
    return (s[:60] or "item")

def existing_urls(incidents) -> set[str]:
    urls = set()
    for inc in incidents:
        for src in inc.get("sources") or []:
            if src.get("url"):
                urls.add(src["url"].rstrip("/").lower())
        if inc.get("id"):
            urls.add(inc["id"])
    return urls

def parse_rss(blob: bytes, source_name: str):
    items = []
    try:
        root = ET.fromstring(blob)
    except ET.ParseError as e:
        log(f"xml parse error ({source_name}): {e}")
        return items
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    entries = root.findall("channel/item") or root.findall("item") or root.findall("atom:entry", ns) or root.findall("{http://www.w3.org/2005/Atom}entry")
    for el in entries:
        title = (el.findtext("title") or el.findtext("{http://www.w3.org/2005/Atom}title") or "").strip()
        link = (el.findtext("link") or "").strip()
        if not link:
            atom_link = el.find("{http://www.w3.org/2005/Atom}link")
            if atom_link is not None:
                link = (atom_link.get("href") or "").strip()
        date = (el.findtext("pubDate") or el.findtext("{http://www.w3.org/2005/Atom}updated") or el.findtext("{http://www.w3.org/2005/Atom}published") or "").strip()
        summary = (el.findtext("description") or el.findtext("{http://www.w3.org/2005/Atom}summary") or "").strip()
        summary = re.sub(r"<[^>]+>", " ", summary)
        summary = re.sub(r"\s+", " ", summary).strip()[:500]
        if title and link:
            items.append({"title": title, "url": link, "date": date, "summary": summary, "publisher": source_name})
    return items

def iso_from_any(raw: str) -> str:
    if not raw:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    raw = raw.strip()
    # already ISO date
    m = re.match(r"(\d{4}-\d{2}-\d{2})", raw)
    if m:
        return m.group(1)
    # unix
    if raw.isdigit() and len(raw) >= 10:
        try:
            return datetime.fromtimestamp(int(raw[:10]), tz=timezone.utc).strftime("%Y-%m-%d")
        except Exception:
            pass
    # RFC 2822-ish
    for fmt in ("%a, %d %b %Y %H:%M:%S %Z", "%a, %d %b %Y %H:%M:%S %z"):
        try:
            return datetime.strptime(raw[:31], fmt).strftime("%Y-%m-%d")
        except Exception:
            continue
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")

def hn_items():
    out = []
    for q in QUERIES:
        url = HN + "?" + urllib.parse.urlencode({"query": q, "tags": "story", "hitsPerPage": 20})
        data = json.loads(fetch(url).decode("utf-8", "replace"))
        for hit in data.get("hits") or []:
            title = hit.get("title") or ""
            link = hit.get("url") or (f"https://news.ycombinator.com/item?id={hit.get('objectID')}" if hit.get("objectID") else "")
            if not title or not link:
                continue
            if not KEYWORDS.search(title) and not KEYWORDS.search(hit.get("story_text") or ""):
                continue
            created = hit.get("created_at") or ""
            out.append({
                "title": title,
                "url": link,
                "date": iso_from_any(created),
                "summary": (hit.get("story_text") or title)[:500],
                "publisher": "Hacker News",
            })
    return out

def willison_items():
    last_err = None
    for url in WILLISON_FEEDS:
        try:
            items = parse_rss(fetch(url), "Simon Willison")
            keep = [it for it in items if KEYWORDS.search(it["title"] + " " + it.get("summary", ""))]
            return keep
        except Exception as e:
            last_err = e
            log(f"willison feed miss {url}: {e}")
    if last_err:
        raise last_err
    return []

def aidb_items():
    items = parse_rss(fetch(AIDB), "AI Incident Database")
    keep = []
    for it in items:
        blob = it["title"] + " " + it.get("summary", "")
        if KEYWORDS.search(blob):
            keep.append(it)
    return keep

def to_incident(item) -> dict:
    ident = "auto-" + slug(item["title"]) + "-" + hashlib.sha1(item["url"].encode()).hexdigest()[:8]
    date = iso_from_any(item.get("date") or "")
    title = item["title"]
    summary = item.get("summary") or title
    pending = "Auto-collected, pending review. Cause and prevention have not been confirmed from the source."
    return {
        "id": ident,
        "date": date,
        "dateType": "disclosed",
        "category": "prompt-injection",
        "product": "",
        "severity": "",
        "reviewStatus": "auto-collected, pending review",
        "cve": None,
        "sources": [{
            "title": title,
            "url": item["url"],
            "publisher": item.get("publisher") or "Source",
            "date": date,
        }],
        "i18n": {
            "en": {
                "title": title,
                "summary": summary,
                "whatHappened": summary,
                "rootCause": pending,
                "prevention": pending,
            }
        },
    }

def main() -> int:
    pack = load_json(DATA, {"incidents": []})
    incidents = pack.get("incidents") if isinstance(pack, dict) else pack
    if not isinstance(incidents, list):
        incidents = []
    seen = existing_urls(incidents)
    errors = []
    collected = []

    for name, fn in (("hn", hn_items), ("willison", willison_items), ("aidb", aidb_items)):
        try:
            batch = fn()
            log(f"{name}: {len(batch)} candidates")
            collected.extend(batch)
        except Exception as e:
            log(f"SOURCE ERROR {name}: {e}")
            errors.append(f"{name}: {e}")

    if errors and not collected:
        log("all sources failed; keeping previous data")
        return 1

    added = 0
    for item in collected:
        url = (item.get("url") or "").rstrip("/").lower()
        if not url or url in seen or not item.get("title"):
            continue
        title = item["title"]
        if re.search(r"\b(released|quoting)\b", title, re.I):
            continue
        if not STRONG.search(title) and not re.search(r"prompt[- ]injection", title, re.I):
            continue
        blob = title + " " + (item.get("summary") or "")
        if not STRONG.search(blob):
            continue
        if SKIP_TITLE.search(item["title"]) and not re.search(r"(deleted|wiped|CVE-|exfiltrat|vulnerab)", item["title"], re.I):
            continue
        if PRODUCTY.search(item["title"]) and not re.search(r"(deleted|wiped|CVE-|exfiltrat|incident|leak)", blob, re.I):
            continue
        inc = to_incident(item)
        if inc["id"] in seen:
            continue
        incidents.append(inc)
        seen.add(url)
        seen.add(inc["id"])
        added += 1
        log(f"added {inc['id']} {item['url']}")

    now = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    meta = load_json(META, {})
    meta["lastFetchAt"] = now
    meta["lastUpdated"] = now
    meta["count"] = len(incidents)
    meta["source"] = "ingest"
    meta["timezone"] = "America/New_York"
    if errors:
        meta["lastFetchErrors"] = errors
    else:
        meta.pop("lastFetchErrors", None)

    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps({"incidents": incidents}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    META.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    log(f"done added={added} total={len(incidents)} errors={len(errors)}")
    # Partial source failure still updates from successful sources (previous data kept + new items).
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        log(f"FATAL: {e}")
        sys.exit(1)

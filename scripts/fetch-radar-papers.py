#!/usr/bin/env python3
"""Fetch recent radar SLAM / odometry preprints from the public arXiv API.

This script runs during GitHub Pages builds. It writes a static JSON file into
public/radarlab/data so the site can display recent records without a backend.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "radarlab" / "data" / "latest-papers.json"
ATOM = "{http://www.w3.org/2005/Atom}"
ARXIV = "{http://arxiv.org/schemas/atom}"

SEARCH_QUERY = (
    '(all:"radar SLAM" OR all:"radar odometry" OR '
    'all:"radar-inertial" OR all:"radar inertial" OR '
    'all:"mmWave radar" OR all:"millimeter-wave radar" OR '
    'all:"Doppler radar")'
)
RESEARCH_TERMS = (
    "slam", "odometry", "localization", "localisation", "mapping",
    "inertial", "ego-motion", "egomotion", "doppler", "point cloud",
    "point-cloud", "3d reconstruction", "robot", "robotic",
    "scan matching", "radar imaging",
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def normalize(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def existing_payload() -> dict:
    try:
        return json.loads(OUTPUT.read_text(encoding="utf-8"))
    except Exception:
        return {
            "source": "arXiv API",
            "updated_at": None,
            "fetch_status": "not_fetched",
            "papers": [],
        }


def fetch_entries() -> list[dict]:
    params = urllib.parse.urlencode({
        "search_query": SEARCH_QUERY,
        "start": 0,
        "max_results": 100,
        "sortBy": "submittedDate",
        "sortOrder": "descending",
    })
    request = urllib.request.Request(
        "https://export.arxiv.org/api/query?" + params,
        headers={"User-Agent": "RadarLabResearchHub/1.0 (academic literature index)"},
    )
    with urllib.request.urlopen(request, timeout=35) as response:
        xml_data = response.read()

    root = ET.fromstring(xml_data)
    results: list[dict] = []
    seen: set[str] = set()

    for entry in root.findall(f"{ATOM}entry"):
        title = normalize(entry.findtext(f"{ATOM}title", default=""))
        summary = normalize(entry.findtext(f"{ATOM}summary", default=""))
        searchable = (title + " " + summary).lower()

        if not any(term in searchable for term in ("radar", "mmwave", "millimeter-wave")):
            continue
        if not any(term in searchable for term in RESEARCH_TERMS):
            continue

        id_url = normalize(entry.findtext(f"{ATOM}id", default=""))
        match = re.search(r"arxiv\.org/abs/([^?#]+)", id_url)
        if not match:
            continue
        paper_id = re.sub(r"v\d+$", "", match.group(1))
        if paper_id in seen:
            continue
        seen.add(paper_id)

        authors = [
            normalize(author.findtext(f"{ATOM}name", default=""))
            for author in entry.findall(f"{ATOM}author")
        ]
        categories = [
            category.attrib.get("term", "")
            for category in entry.findall(f"{ATOM}category")
            if category.attrib.get("term")
        ]
        published = normalize(entry.findtext(f"{ATOM}published", default=""))
        updated = normalize(entry.findtext(f"{ATOM}updated", default=""))
        primary = entry.find(f"{ARXIV}primary_category")
        primary_category = primary.attrib.get("term", "") if primary is not None else ""

        results.append({
            "id": paper_id,
            "title": title,
            "authors": authors[:8],
            "published": published,
            "updated": updated,
            "category": primary_category,
            "categories": categories[:5],
            "summary": summary[:900],
            "url": f"https://arxiv.org/abs/{paper_id}",
            "source": "arXiv",
        })

    results.sort(key=lambda item: item.get("published", ""), reverse=True)
    return results[:30]


def main() -> int:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    previous = existing_payload()

    try:
        papers = fetch_entries()
        payload = {
            "source": "arXiv API",
            "updated_at": utc_now(),
            "fetch_status": "success",
            "note": "自动检索结果为预印本线索；请打开原文核对相关性、版本与同行评审状态。",
            "papers": papers,
        }
        OUTPUT.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"RadarLab: wrote {len(papers)} arXiv records to {OUTPUT}")
        return 0
    except Exception as exc:  # Keep the site buildable during upstream outages.
        previous["fetch_status"] = "stale_fallback" if previous.get("papers") else "unavailable"
        previous["last_attempt_at"] = utc_now()
        previous["error"] = str(exc)[:300]
        OUTPUT.write_text(
            json.dumps(previous, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"RadarLab: arXiv refresh failed; preserving previous feed: {exc}", file=sys.stderr)
        return 0


if __name__ == "__main__":
    raise SystemExit(main())

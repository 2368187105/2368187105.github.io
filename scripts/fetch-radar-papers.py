#!/usr/bin/env python3
"""Fetch recent radar SLAM / odometry preprints from the public arXiv API.

This script runs during GitHub Pages builds. It writes a static JSON file into
public/SJTU-MmWave-RadarLab/data so the site can display recent records without a backend.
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
OUTPUT = ROOT / "public" / "SJTU-MmWave-RadarLab" / "data" / "latest-papers.json"
ATOM = "{http://www.w3.org/2005/Atom}"
ARXIV = "{http://arxiv.org/schemas/atom}"

SEARCH_QUERY = '((all:radar OR all:mmWave OR all:"millimeter-wave" OR all:"millimetre-wave" OR all:FMCW OR all:"RF-based SLAM") AND (all:SLAM OR all:odometry OR all:egomotion OR all:"ego-motion" OR all:"radar-inertial" OR all:"scan matching" OR all:"indoor mapping" OR all:"robot localization" OR all:"place recognition" OR all:"loop closure"))'

def relevance(title, summary=""):
    """Conservative heuristic: prioritize the paper's task, not passing mentions."""
    title = title.lower().replace("–","-").replace("—","-")
    text = title + " " + summary.lower()
    specific = bool(re.search(r"\b(?:mmwave|mm-wave|millimet(?:er|re)[- ]wave|4[- ]?d (?:imaging )?radar|60 ghz|77 ghz|79 ghz|rf-based slam|fmcw radar)\b",text))
    radar = bool(re.search(r"\bradar\b",text) or "rf-based slam" in text)
    direct = bool(re.search(r"\b(?:slam|odometry|ego[- ]?motion|ego[- ]?velocity|radar[- ]inertial|scan matching|loop closure|place recognition|relocalization|relocalisation|simultaneous localization and mapping)\b",title))
    if not radar:
        return None
    if re.search(r"\b(?:synthetic aperture radar|sar image|sar imagery|remote sensing|satellite|isar|isac|beam prediction|beam tracking|channel estimation|wireless communication|base station|radio slam|radio channel|joint multipath parameter estimation|pinching antenna)\b",title):
        return None
    if re.search(r"\b(?:object detection|target detection|vehicle detection|object tracking|human pose|human activity|scene flow|extrinsic calibration|perception)\b",title) and not re.search(r"\b(?:slam|odometry|relocalization|place recognition|scan matching|loop closure)\b",title):
        return None
    if re.search(r"\b(?:lidar|laser)[- ]inertial odometry\b",title) and not re.search(r"\bradar\b",title):
        return None
    if direct:
        return "P0" if specific else "P1"
    if re.search(r"\bradar\b",title) and re.search(r"\b(?:mapping|localization|localisation)\b",title):
        return "P0" if specific else "P1"
    if specific and re.search(r"\b(?:robot|robotics|robotic|indoor|navigation|autonomous vehicle)\b",text) and re.search(r"\b(?:localization|localisation|mapping|pose estimation)\b",title):
        return "P2"
    return None

def rank_key(p):
    priority = p.get("priority") or relevance(p.get("title",""),p.get("summary","")) or "P9"
    return ({"P0":3,"P1":2,"P2":1}.get(priority,0),p.get("published",""))


def classify(text):
    text = text.lower()
    if 'inertial' in text: return 'Radar-IMU 融合'
    if any(t in text for t in ('odometry','egomotion','ego-motion','doppler')): return '里程计与自身运动'
    if any(t in text for t in ('slam','mapping','localization','localisation')): return '定位与建图'
    return '雷达成像与几何'

def merge_history(previous, papers):
    items = {p['id']:p for p in previous if isinstance(p,dict) and p.get('id')}
    items.update({p['id']:p for p in papers})
    for p in items.values():
        if 'summary' in p:
            p['priority'] = relevance(p.get('title',''),p.get('summary','')) or 'P9'
    return sorted(items.values(),key=rank_key,reverse=True)[:300]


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
        "max_results": 200,
        "sortBy": "submittedDate",
        "sortOrder": "descending",
    })
    request = urllib.request.Request(
        "https://export.arxiv.org/api/query?" + params,
        headers={"User-Agent": "SJTU-MmWave RadarLabResearchHub/1.0 (academic literature index)"},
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

        priority = relevance(title, summary)
        if not priority:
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
            "research_category": classify(searchable),
            "priority": priority,
            "categories": categories[:5],
            "summary": summary[:900],
            "url": f"https://arxiv.org/abs/{paper_id}",
            "source": "arXiv",
        })

    results.sort(key=rank_key, reverse=True)
    return results[:30]


def main(output=None, fetcher=None) -> int:
    global OUTPUT
    if output is not None: OUTPUT = Path(output)
    fetcher = fetcher or fetch_entries
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    previous = existing_payload()

    try:
        papers = fetcher()
        if not papers: raise ValueError("No relevant entries; retain last valid feed")
        payload = {
            "source": "arXiv API",
            "updated_at": utc_now(),
            "fetch_status": "success",
            "note": "自动检索结果为预印本线索；请打开原文核对相关性、版本与同行评审状态。",
            "papers": merge_history(previous.get("papers",[]),papers),
            "last_attempt_at": utc_now(),
        }
        OUTPUT.with_suffix(".tmp").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        OUTPUT.with_suffix(".tmp").replace(OUTPUT)
        print(f"SJTU-MmWave RadarLab: wrote {len(papers)} arXiv records to {OUTPUT}")
        return 0
    except Exception as exc:  # Keep the site buildable during upstream outages.
        previous["fetch_status"] = "stale_fallback" if previous.get("papers") else "unavailable"
        previous["last_attempt_at"] = utc_now()
        previous["error"] = str(exc)[:300]
        OUTPUT.with_suffix(".tmp").write_text(
            json.dumps(previous, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        OUTPUT.with_suffix(".tmp").replace(OUTPUT)
        print(f"SJTU-MmWave RadarLab: arXiv refresh failed; preserving previous feed: {exc}", file=sys.stderr)
        return 0


if __name__ == "__main__":
    raise SystemExit(main())

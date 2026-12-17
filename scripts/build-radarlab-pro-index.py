"""Rebuild the offline search index after updating lessons or curated reading lists.
Run python scripts/build-radarlab-pro-index.py with beautifulsoup4 installed.
"""
from pathlib import Path
import json
import re
from collections import Counter
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1] / "public/RadarLab-Pro"
DATA = ROOT / "data"
LAB_TAGS = {
    "range": "FMCW 测距 距离分辨率 Range FFT 带宽",
    "doppler": "Doppler FFT 多普勒 测速 径向速度 速度分辨率",
    "aoa": "AoA 到达角 相位差 空间混叠 角度估计",
    "cfar": "CA-CFAR 恒虚警 目标检测 门限 Pfa",
    "ego": "Doppler Ego-motion 自运动 速度估计 观测退化",
    "icp": "迭代最近点 点云配准 刚体变换 雷达里程计",
}
# Identify embedded experiments by their controls and anchors, not just the word 实验.
EXTRA_EXPERIMENTS = {("ego-velocity", "monte"), ("registration", "heatmap"),
                     ("radar-features", "conv"), ("radar-features", "training"),
                     ("superresolution", "range")}
FORMULA_TAGS = {
    ("fmcw", "resolution"): "距离分辨率 距离网格 最大测距 分辨率公式",
    ("doppler", "ambiguity"): "速度分辨率 多普勒 最大无模糊速度",
    ("cfar", "ca"): "恒虚警 CA-CFAR 因子 阈值 门限 Pfa",
    ("registration", "known"): "ICP 对应点 刚体变换 推导",
    ("registration", "icp"): "迭代最近点 点云配准",
    ("aoa", "phase"): "测角 相位差 到达角",
}


def read_html(path):
    return BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")


def text(node):
    return " ".join(node.stripped_strings) if node else ""


def words(obj):
    if isinstance(obj, dict):
        return words(list(obj.values()))
    if isinstance(obj, list):
        return " ".join(words(value) for value in obj)
    return str(obj or "")


def load(filename):
    return json.loads((DATA / filename).read_text(encoding="utf-8"))


def build():
    site = read_html(ROOT / "index.html")
    rows = []

    def add(kind, title, href, body, source="", tags=""):
        if not title or not href:
            raise ValueError((title, href))
        rows.append(dict(kind=kind, title=title, href=href, body=" ".join(body.split()),
                         source=source, tags=tags))

    for label, name, hint, tags in [
        ("距离分辨率", "range", "输入有效带宽，估算理想距离分辨率。", "FMCW Range Resolution 距离 FFT 带宽"),
        ("多普勒速度分辨率", "doppler", "根据载频、慢时间采样间隔和采样数估算速度分辨率。", "Doppler FFT 测速 Velocity Resolution"),
        ("CA-CFAR 阈值因子", "cfar", "由参考单元数量和虚警概率计算阈值系数。", "CFAR 恒虚警 自适应门限 Pfa"),
    ]:
        add("calc", label, "#overview/" + name, hint, "参数计算", tags + " 计算器 公式")

    labs = set()
    for a in site.select("a[data-lab]"):
        key = a["data-lab"]
        article = site.find(id="lab-" + key)
        labs.add(key)
        add("lab", text(a) + " · " + text(article.h3), a["href"], text(article.p), "交互实验", LAB_TAGS[key])
    assert labs == set(LAB_TAGS)

    # Extract each section independently so searches can link to the exact derivation.
    for i, card in enumerate(site.select("a.deep-card"), start=1):
        href = card["href"]
        path = ROOT / href
        lesson = read_html(path)
        title = text(card.h3)
        label = f"专题 {i:02d}"
        add("lesson", title, href, text(card.p), label, path.stem)
        for section in lesson.select("article > section[id]"):
            anchor = section["id"]
            key = path.stem, anchor
            title2 = re.sub(r"^\d{2}\s+", "", text(section.h2))
            kind = "lab" if anchor.endswith("lab") or key in EXTRA_EXPERIMENTS else "section"
            tags = FORMULA_TAGS.get(key, "")
            if section.select_one("[data-tex], .equation, .math-display"):
                tags += " 公式"
            for extra in section.select("h2, .eyebrow, script, style"):
                extra.decompose()
            add(kind, title2, href + "#" + anchor, text(section), label + " · " + title, tags)
        script = lesson.select_one('a[href$=".py"]')
        py = path.parent / script["href"]
        assert py.is_file() and py.parent == path.parent
        add("code", title + " · Python", "./lessons/" + py.name, text(card.p),
            label + " · " + py.name, "Python 代码 下载 脚本 示例 源码 " + path.stem)

    for chapter in load("radar-course.json")["chapters"]:
        n = chapter["n"]
        add("basic", chapter["title"], f"#radarcourse/radar-chapter-{n}",
            words([chapter[k] for k in ("goal", "topics", "formula", "symbols", "example", "question", "practice")]),
            f"雷达基础 · 第 {n} 章", "雷达基础 公式")
    for chapter in load("ai-course.json")["chapters"]:
        n = chapter["n"]
        add("basic", chapter["title"], f"#ai/ai-chapter-{n}",
            words([chapter[k] for k in ("goal", "concepts", "formulas", "radar", "exercise", "pitfall")]),
            f"西瓜书 · 第 {n} 章", "西瓜书 机器学习 AI")
    for i, term in enumerate(site.select("[data-glossary-term]")):
        add("term", text(term.b), f"#glossary/glossary-term-{i}", text(term.span),
            text(term.small), text(term.small))

    # The browser merges the daily feed at runtime. Deduplicate the curated references here.
    seen = set()
    for filename in ("core-papers.json", "rf-reading.json", "ai-reading.json"):
        content = load(filename)
        for entry in (content if isinstance(content, list) else content["papers"]):
            url = entry.get("paper") or entry.get("url") or ""
            if not url.startswith("https://"):
                continue
            key1 = re.sub(r"[^\w]", "", entry["title"].lower())
            key2 = url.rstrip("/").lower()
            if "arxiv.org/abs/" in key2:
                key2 = re.sub(r"v\d+$", "", key2)
            if key1 in seen or key2 in seen:
                continue
            seen.update((key1, key2))
            venue = entry.get("venue") or "arXiv 预印本 · " + entry["published"][:10]
            tags = words([entry.get(k) for k in ("area", "sensor", "model", "research_category", "category", "authors")])
            body = entry.get("use") or entry.get("method") or entry.get("summary") or ""
            add("paper", entry["title"], url, body, venue.split("。")[0], tags)
    counts = Counter(row["kind"] for row in rows)
    assert counts["lesson"] == counts["code"] == 18 and counts["term"] == 118
    assert len(set(r["href"] for r in rows)) == len(rows)
    (DATA / "desk-index.json").write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(rows)} entries", dict(counts))


if __name__ == "__main__":
    build()

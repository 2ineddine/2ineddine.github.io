"""
Downloads the public-domain research text the in-browser mini-AI can learn from (run by hand, not at build time).

Sources, all public domain (CC0) so they can be shipped with the site:
  * English: arXiv abstracts. arXiv API terms: "You are free to use descriptive metadata about arXiv e-prints
    under the terms of the Creative Commons Universal (CC0 1.0) Public Domain Declaration" (title, abstract, ...).
  * French: HAL abstracts, keeping only deposits whose own licence is CC0 or public-domain mark
    (HAL metadata is CC0 as well).
The site never calls these services: the text is fetched once here and saved to
src/data/corpora/research-{en,fr}.json (a few abstracts per topic, mixed), loaded by the demo after the page.

Usage: python3 scripts/fetch_corpus.py
"""
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "corpora"
MAX_CHARS = 20_000          # per topic and language: the mixed file stays small (~25 KB gzipped)
UA = {"User-Agent": "portfolio-corpus-fetch/1.0"}

ARXIV = {
    "finance": "cat:q-fin.RM OR cat:q-fin.PR OR cat:q-fin.ST OR cat:q-fin.PM OR cat:q-fin.CP",
    "ai": "cat:cs.LG OR cat:cs.CL OR cat:cs.AI",
    "space": "cat:astro-ph.EP OR cat:physics.ao-ph",
}
HAL_DOMAINS = {
    "finance": "domain_s:0.qfin",
    "ai": "(domain_s:1.info.info-ai OR domain_s:1.info.info-lg OR domain_s:1.info.info-cl)",
    "space": "domain_s:0.sdu",
}
HAL_LICENCES = '(licence_s:"https://creativecommons.org/publicdomain/zero/1.0/" OR licence_s:"https://creativecommons.org/public-domain/pdm/")'


def get(url: str) -> bytes:
    for wait in (15, 30, 60, 120, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or not wait:
                raise
            print(f"  busy ({e.code}), retrying in {wait} s")
            time.sleep(wait)
    raise RuntimeError("unreachable")


def clean(text: str) -> str:
    t = html.unescape(re.sub(r"<[^>]*>", " ", text))        # HAL abstracts may carry HTML
    t = re.sub(r"\$[^$]*\$", "", t)                       # inline LaTeX
    t = re.sub(r"\\[a-zA-Z]+\{([^}]*)\}", r"\1", t)          # \emph{x} -> x
    t = re.sub(r"\\[a-zA-Z]+", "", t)
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"[{}_^~]", "", t)
    t = re.sub(r"\(\s*\)", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\s+([,.;:)])", r"\1", t)
    return t


def usable(text: str) -> bool:
    if len(text) < 300:
        return False
    odd = sum(1 for c in text if not (c.isalnum() or c in " .,;:'’()-%/\"«»!?–"))
    return odd / len(text) < 0.02


def take(docs, lang):
    out, total = [], 0
    for d in docs:
        if total + len(d["text"]) > MAX_CHARS:
            break
        out.append(d)
        total += len(d["text"])
    return out, total


def arxiv(topic: str):
    q = urllib.parse.urlencode({"search_query": ARXIV[topic], "start": 0, "max_results": 120,
                                "sortBy": "submittedDate", "sortOrder": "descending"})
    root = ET.fromstring(get("https://export.arxiv.org/api/query?" + q))
    ns = {"a": "http://www.w3.org/2005/Atom"}
    docs = []
    for e in root.findall("a:entry", ns):
        title = clean(e.findtext("a:title", "", ns))
        text = clean(e.findtext("a:summary", "", ns))
        if usable(text):
            aid = e.findtext("a:id", "", ns).rsplit("/", 1)[-1]
            docs.append({"id": aid, "title": title, "text": text, "url": f"https://arxiv.org/abs/{aid}"})
    return docs


def hal(topic: str):
    q = urllib.parse.urlencode({"q": f"fr_abstract_s:* AND {HAL_DOMAINS[topic]} AND {HAL_LICENCES}",
                                "fl": "halId_s,fr_title_s,title_s,fr_abstract_s,licence_s",
                                "rows": 200, "sort": "producedDate_tdate desc", "wt": "json"})
    data = json.loads(get("https://api.archives-ouvertes.fr/search/?" + q))
    docs = []
    for d in data["response"]["docs"]:
        text = clean(" ".join(d.get("fr_abstract_s") or []))
        title = clean((d.get("fr_title_s") or d.get("title_s") or [""])[0])
        # keep French text only (some deposits put an English abstract in the French field)
        fr_marks = len(re.findall(r"\b(le|la|les|des|une|est|dans|pour|nous)\b", text.lower()))
        if usable(text) and fr_marks >= 6:
            docs.append({"id": d["halId_s"], "title": title, "text": text, "url": f"https://hal.science/{d['halId_s']}"})
    return docs


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    mixed = {"en": [], "fr": []}
    for topic in ARXIV:
        en, n_en = take(arxiv(topic), "en")
        time.sleep(3.5)                                      # arXiv: at most one request every 3 seconds
        fr, n_fr = take(hal(topic), "fr")
        time.sleep(1)
        for lang, docs, n in (("en", en, n_en), ("fr", fr, n_fr)):
            mixed[lang].append(docs)
            print(f"{topic}-{lang}: {len(docs)} abstracts, {n:,} characters")
    for lang, groups in mixed.items():
        # interleave the topics, so every part of the text mixes finance, AI and space
        docs = [d for row in zip(*groups) for d in row] + [d for g in groups for d in g[min(map(len, groups)):]]
        src = "arXiv (CC0)" if lang == "en" else "HAL (CC0)"
        path = OUT / f"research-{lang}.json"
        path.write_text(json.dumps({"source": src, "docs": docs}, ensure_ascii=False), encoding="utf-8")
        print(f"{path.name}: {len(docs)} abstracts, {sum(len(d['text']) for d in docs):,} characters")

if __name__ == "__main__":
    main()

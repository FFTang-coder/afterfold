"""Import the public Kaggle Solutions index without touching editorial notes."""

import argparse
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlparse
from urllib.request import Request, urlopen

import yaml

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://api.github.com/repos/faridrashidi/kaggle-solutions/contents/data/competitions.yml"
INDEX = ROOT / "data" / "index.json"


def normalize(raw):
    entries = {}
    for row in yaml.safe_load(raw)["competitions"]:
        url = urlparse(row["link"])
        slug = url.path.rstrip("/").split("/")[-1]
        if (
            url.scheme != "https"
            or url.hostname != "www.kaggle.com"
            or not re.fullmatch(r"[\w-]+", slug)
            or slug in entries
        ):
            raise ValueError(f"Unexpected or duplicate competition: {slug}")
        links = []
        for solution in row["solutions"] or []:
            link = solution["link"].strip()
            if (
                urlparse(link).scheme not in ("http", "https")
                or not urlparse(link).hostname
            ):
                raise ValueError(f"Invalid source in {slug}")
            links.append([str(solution["rank"]), solution["kind"], link])
        team = str(row["team"] or "").replace(",", "").strip()
        entries[slug] = dict(
            id=slug,
            title=row["title"].strip(),
            description=row["desc"] or "",
            kind=row["kind"],
            year=int(row["year"]),
            metric=row["metric"] or "",
            teams=team if team.isdigit() and int(team) > 0 else "",
            url=row["link"],
            links=links,
        )
    return list(entries.values())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=Path, help="Local copy of competitions.yml")
    args = parser.parse_args()
    if args.file:
        raw = args.file.read_bytes()
    else:
        req = Request(SOURCE, headers={"Accept": "application/vnd.github.raw+json"})
        with urlopen(req, timeout=40) as response:
            raw = response.read()
    items = normalize(raw)
    previous = json.loads(INDEX.read_text()) if INDEX.exists() else []
    if not items or len(items) < 0.95 * len(previous):
        raise ValueError(
            "Unexpected drop in competition count, original snapshot retained"
        )
    for notes in [ROOT / "data" / "notes.json", ROOT / "data" / "aliases.json"]:
        if not notes.exists():
            continue
        missing = set(json.loads(notes.read_text())) - {item["id"] for item in items}
        if missing:
            raise ValueError(f"Index no longer contains curated entries: {missing}")
    with NamedTemporaryFile(
        "w", encoding="utf8", dir=INDEX.parent, delete=False
    ) as tmp:
        json.dump(items, tmp, ensure_ascii=False, separators=(",", ":"))
        tmp.write("\n")
    Path(tmp.name).replace(INDEX)
    print(f"{len(items)} competitions, {sum(len(x['links']) for x in items)} links")


if __name__ == "__main__":
    main()

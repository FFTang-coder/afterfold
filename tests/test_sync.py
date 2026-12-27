import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import sync


class SyncTest(unittest.TestCase):
    def setUp(self):
        self.item = dict(
            link="https://www.kaggle.com/c/first",
            title="Demo",
            year="2024",
            desc="",
            team="$123",
            metric="AUC",
            kind="Featured",
            solutions=[],
        )

    def test_normalize(self):
        result = sync.normalize(json.dumps({"competitions": [self.item]}))[0]
        self.assertEqual(result["teams"], "")
        self.assertEqual(result["links"], [])
        self.assertEqual(result["id"], "first")

    def test_reject_duplicate_slug(self):
        with self.assertRaises(ValueError):
            sync.normalize(json.dumps({"competitions": [self.item, self.item]}))

    def test_reject_unsafe_solution(self):
        self.item["solutions"] = [dict(link="javascript:void(0)", rank=1, kind="code")]
        with self.assertRaises(ValueError):
            sync.normalize(json.dumps({"competitions": [self.item]}))

    def test_keep_snapshot_on_bad_update(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            index, source = root / "index.json", root / "source.yml"
            original = "[{},{}]"
            index.write_text(original)
            source.write_text(json.dumps({"competitions": [self.item]}))
            with (
                patch.object(sync, "INDEX", index),
                patch.object(sync, "ROOT", root),
                patch.object(sys, "argv", ["sync.py", "--file", str(source)]),
            ):
                with self.assertRaises(ValueError):
                    sync.main()
                self.assertEqual(index.read_text(), original)

"""Run with the static build tests, without any scientific Python dependencies."""

import unittest
import zipfile
from pathlib import Path


class OfflineLesson(unittest.TestCase):
    def test_ensemble_download(self):
        base = Path(__file__).resolve().parents[1] / "public" / "home-credit"
        files = [
            "ensemble.ipynb",
            "ensemble.py",
            "multitable.py",
            "train.py",
            "requirements.txt",
            "multitable-requirements.txt",
            "ensemble-requirements.txt",
        ]
        with zipfile.ZipFile(base / "home-credit-models.zip") as bundle:
            self.assertEqual(sorted(bundle.namelist()), sorted(files))
            for name in files:
                self.assertEqual(
                    bundle.read(name),
                    (base / name).read_bytes(),
                    "Refresh with npm run models:notebook",
                )

    def test_download_contains_exactly_the_public_sources(self):
        base = Path(__file__).resolve().parents[1] / "public" / "home-credit"
        files = [
            "multitable.ipynb",
            "multitable.py",
            "train.py",
            "requirements.txt",
            "multitable-requirements.txt",
        ]
        with zipfile.ZipFile(base / "home-credit-multitable.zip") as bundle:
            self.assertEqual(sorted(bundle.namelist()), sorted(files))
            for name in files:
                self.assertEqual(
                    bundle.read(name),
                    (base / name).read_bytes(),
                    "Refresh with npm run multi:notebook",
                )

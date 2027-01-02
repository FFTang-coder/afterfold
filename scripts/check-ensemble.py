"""Local ML checks. Run with the dependencies from ensemble-requirements.txt."""

import sys
import unittest
from pathlib import Path
from itertools import combinations
from unittest.mock import patch

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "public/home-credit"))
import ensemble as e


class ModelChecks(unittest.TestCase):
    def test_pair_ownership(self):
        fold = np.tile(np.arange(e.N), 11)
        m = np.full((e.N, len(fold)), np.nan)
        for i, j in combinations(range(e.N), 2):
            tr, va = e.fit_rows(fold, (i, j))
            self.assertEqual(set(fold[tr]), set(range(e.N)) - {i, j})
            self.assertEqual(set(fold[va]), {i, j})
            # Distinct sentinels to catch swaps between the two held-out slices.
            vals = (va + 1) / len(fold)
            e.assign_pair(m, fold, i, j, va, vals)
            with self.assertRaises(ValueError):
                e.assign_pair(m, fold, i, j, va, vals)
        e.verify_inner(m, fold)
        for i in range(e.N):
            tr, va = e.fit_rows(fold, (i,))
            self.assertTrue(np.isnan(m[i, va]).all())
            np.testing.assert_array_equal(m[i, tr], (tr + 1) / len(fold))
        for bad in (0.4, np.inf):
            m[0, 0] = bad
            with self.assertRaises(ValueError):
                e.verify_inner(m, fold)
        m[0, 0] = np.nan
        m[1, 0] = np.nan
        with self.assertRaises(ValueError):
            e.verify_inner(m, fold)
        with self.assertRaises(ValueError):
            e.fit_rows(fold, (2, 2))

    def test_grid_covers_simplex(self):
        grid = e.blend_grid()
        self.assertEqual(len({tuple(w) for w in grid.values()}), 67)
        for w in grid.values():
            self.assertTrue(all(x >= 0 for x in w))
            self.assertAlmostEqual(sum(w), 1.0)
        rng = np.random.default_rng(7)
        p = rng.uniform(size=(201, 3))
        labels = (p[:, 2] > 0.5).astype(int)
        key, auc = e.choose_blend(p, labels)
        self.assertEqual(auc, 1.0)
        self.assertEqual(roc_auc_score(labels, p @ grid[key]), 1.0)

    def test_outer_labels_are_invisible(self):
        rng = np.random.default_rng(25)
        fold = np.tile(np.arange(e.N), 90)
        y = rng.integers(2, size=len(fold))
        p = rng.uniform(size=(len(y), 3))
        inner = rng.uniform(size=(e.N, len(y), 3))
        for i in range(e.N):
            inner[i, fold == i] = np.nan
        income = rng.uniform(1000, 15000, len(y))

        def fake_meta(T, labels, V, train_income, valid_income):
            i = fake_meta.calls
            fake_meta.calls += 1
            tr, va = e.fit_rows(fold, (i,))
            np.testing.assert_array_equal(T, inner[i, tr])
            np.testing.assert_array_equal(V, p[va])
            np.testing.assert_array_equal(train_income, income[tr])
            np.testing.assert_array_equal(valid_income, income[va])
            np.testing.assert_array_equal(labels, y[tr])
            return {
                k: np.full(len(va), labels.mean()) for k in ("weighted", *e.META)
            }, {"weights": [1 / 3] * 3}

        fake_meta.calls = 0
        with patch.object(e, "fit_meta", fake_meta):
            e.nested(p, inner, y, fold, income)
        self.assertEqual(fake_meta.calls, 5)
        # Exercise real weight selection, both stackers and the final mean.
        tr, va = e.fit_rows(fold, (2,))
        pred, audit = e.fit_meta(inner[2, tr], y[tr], p[va], income[tr], income[va])
        np.testing.assert_allclose(pred["weighted"], p[va] @ audit["weights"])
        np.testing.assert_allclose(
            pred["mixed"],
            (pred["weighted"] + pred["logistic"] + pred["trees_income"]) / 3,
        )
        for arr in pred.values():
            e.check_prob(arr)
            self.assertEqual(arr.shape, va.shape)

    def test_boosters_ignore_excluded_labels(self):
        rng = np.random.default_rng(11)
        n = 900
        x = pd.DataFrame({"value": rng.normal(size=n)})
        for name in e.base.CATEGORICAL:
            x[name] = pd.Series(rng.integers(16, size=n), dtype="string")
        fold = np.arange(n) % 5
        tr, va = e.fit_rows(fold, (1, 3))
        x.loc[va, e.base.CATEGORICAL[0]] = "unseen"
        y = (x.value.to_numpy() + rng.normal(size=n) > 0).astype(int)
        flipped = y.copy()
        flipped[va] = 1 - flipped[va]
        for family in e.FAMILIES:
            with self.subTest(family=family):
                a, _ = e.fit_tree(x, y, tr, va, family, "standard", 1, (2, 4))
                b, _ = e.fit_tree(x, flipped, tr, va, family, "standard", 1, (4,))
                np.testing.assert_allclose(a[4], b[4], atol=1e-9, rtol=0)
                self.assertGreater(a[4].std(), 0)
                e.check_prob(a[2])


if __name__ == "__main__":
    unittest.main()

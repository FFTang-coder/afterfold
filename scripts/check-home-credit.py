"""CPU checks for the real-data lesson. No competition files or credentials needed."""

import sys
from pathlib import Path
import unittest

import numpy as np
import pandas as pd

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "public/home-credit"))
import train
from history import history, COLUMNS


class CreditTests(unittest.TestCase):
    def test_fold_and_holdout_boundary(self):
        y = np.arange(1000) % 2
        dev, hold, folds = train.split(y)
        self.assertEqual(len(hold), 200)
        self.assertFalse(set(dev) & set(hold))
        for a, b in folds:
            self.assertFalse(set(a) & set(b))
            self.assertEqual(y[dev[b]].sum(), 80)
        np.testing.assert_array_equal(
            np.sort(np.concatenate([b for _, b in folds])), np.arange(800)
        )

    def test_training_and_validation_labels_are_isolated(self):
        x = np.random.default_rng(3).normal(size=(100, 4))
        x[::4, 1] = np.nan
        y = np.arange(100) % 2
        a, b = np.arange(80), np.arange(80, 100)

        def block(labels):
            return train.neighbor_block(x, labels, a, b, 7, 1).neighbor_rate.to_numpy()

        initial = block(y)
        altered = y.copy()
        altered[b] = 1 - altered[b]
        np.testing.assert_array_equal(block(altered), initial)
        altered = y.copy()
        altered[5] = 1 - altered[5]
        self.assertEqual(block(altered)[5], initial[5])
        with self.assertRaises(ValueError):
            train.query_neighbors(x, y, a, a, 7, 1)

    def test_unknown_categories_and_denominator(self):
        df = pd.DataFrame({k: ["a", "c", "b", "a"] for k in train.CATEGORICAL})
        mapped = train.encode_categories(df, [0, 1])
        self.assertTrue(mapped.iloc[2].isna().all())
        self.assertTrue(mapped.iloc[3].equals(mapped.iloc[0]))
        r = train.ratio(pd.Series([10] * 3), pd.Series([0, 5, -1]))
        self.assertTrue(r.isna().tolist() == [True, False, True])
        self.assertEqual(r.iloc[1], 2.0)

    def test_application_history_cutoff(self):
        apps = pd.DataFrame({train.ID: [2, 1, 3]})
        bureau = pd.DataFrame(
            [
                [1, 11, -100, -5, 100, 50],
                [1, 12, -550, -1, 200, 10],
                [2, 13, -10, 0, 10, 10],
                [2, 14, 2, -1, 20, 1],
                [2, 15, -365, -2, 0, 0],
            ],
            columns=COLUMNS,
        )
        old = history(apps, bureau)
        new = history(apps, bureau, 365)
        self.assertEqual(old.bureau_all_count.tolist(), [1, 2, 0])
        self.assertEqual(new.bureau_365_count.tolist(), [1, 1, 0])
        self.assertAlmostEqual(old.bureau_all_debt_share.iloc[1], 0.2)
        self.assertTrue(np.isnan(old.bureau_all_debt_mean.iloc[2]))
        self.assertTrue(np.isnan(new.bureau_365_debt_share.iloc[0]))
        with self.assertRaises(ValueError):
            history(apps, pd.concat([bureau, bureau.iloc[:1]]))

    def test_id_and_label_are_not_input_fields(self):
        self.assertEqual(len(train.RAW) + len(train.CATEGORICAL) + 1, 30)
        self.assertFalse(
            {train.LABEL, train.ID}.intersection(train.RAW + train.CATEGORICAL)
        )
        self.assertEqual(train.SCHEMES["scores"][1], train.SCHEMES["full"][1])
        self.assertEqual(train.SCHEMES["clean"][1], train.SCHEMES["rounds"][1])


if __name__ == "__main__":
    unittest.main()

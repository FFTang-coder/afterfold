"""Small relational fixtures. No network, competition records or trained models required."""

import sys
from pathlib import Path
import unittest
import tempfile
import numpy as np
import pandas as pd
import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "public/home-credit"))
import multitable as m


class MultiTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.con = duckdb.connect()
        self.addCleanup(self.con.close)
        self.ids = np.array([3, 1, 2])
        self.rows = {
            "bureau": [
                [1, 10, -365, -1, "Active", 100, 5, 0],
                [1, 11, -366, -5, "Closed", 0, 0, 0],
                [2, 12, -8, 0, "Active", 100, 500, 10],
                [2, 13, 0, -1, "Active", 100, 0, 0],
                [7, 14, -1, -1, "Active", 100, 1, 0],
            ],
            "previous": [
                [1, k, -(k - 20), "Approved" if k == 21 else "Refused", 0, 10, 2]
                for k in range(21, 25)
            ]
            + [[2, 25, 1, "Approved", 1, 1, 1]],
            "monthly": [
                [10, -1, "0"],
                [10, -2, "1"],
                [10, 0, "5"],
                [11, -13, "C"],
                [12, -1, "5"],
                [14, -1, "5"],
            ],
            "pay": [
                [1, 21, 1, 1, -60, -62],
                [1, 21, 1, 1, -60, -58],
                [1, 21, 1, 2, -61, -61],
                [1, 22, 1, 1, -30, -31],
                [1, 22, 1, 2, -20, 0],
                [1, 22, 1, 3, -1, None],
                [2, 25, 1, 1, -3, -2],
                [2, 28, 1, 1, -2, -1],
            ],
            "pos": [[1, 21, -12, 1, 2], [1, 21, -13, 0, 0], [2, 25, -1, 1, 3]],
            "card": [
                [1, 21, -1, 0, 10, 0],
                [1, 22, -2, 0, 80, 100],
                [1, 22, 0, 1, 500, 100],
            ],
        }

    def load(self):
        for t, rows in self.rows.items():
            pd.DataFrame(rows, columns=m.COLUMNS[t].split()).to_csv(
                self.root / ("HC_" + m.FILES[t] + ".csv"), index=False
            )
        return m.prepare(self.con, self.root, self.ids)

    def frame(self, key, **args):
        return m.aligned(self.con, self.ids, key, key, **args)

    def test_left_join_cutoffs_and_parent_links(self):
        audit = self.load()
        self.assertEqual(audit["bureau"]["scoped"], 4)
        self.assertEqual(audit["bureau"]["kept"], 2)
        self.assertEqual(audit["monthly"]["linked"], 4)
        monthly = self.frame("monthly")
        self.assertEqual(monthly.monthly_n.tolist(), [0, 2, 0])
        self.assertEqual(monthly.monthly_observations.tolist(), [0, 3, 0])
        self.assertAlmostEqual(monthly.monthly_late_mean[1], 0.5)
        self.assertTrue(np.isnan(monthly.monthly_late_mean[2]))
        self.assertEqual(
            self.frame("card").card_mean_utilization[1].round(4), np.float32(0.8)
        )
        self.assertTrue(np.isnan(self.frame("previous").previous_credit_ratio[1]))

    def test_disjoint_years_and_due_day(self):
        self.load()
        self.assertEqual(self.frame("bureau", horizon=365).bureau_n[1], 1)
        self.assertEqual(
            self.frame("bureau", horizon=730, skip=365).bureau_recency[1], 366
        )
        self.assertEqual(self.frame("pos", horizon=12).pos_observations[1], 1)
        self.assertEqual(self.frame("pos", horizon=24, skip=12).pos_recency[1], 13)
        self.assertEqual(self.frame("pay", horizon=60).pay_observations[1], 2)
        self.assertEqual(self.frame("previous", last=3).previous_n[1], 3)
        self.assertAlmostEqual(
            self.frame("previous", last=3).previous_approved_share[1], 1 / 3
        )

    def test_two_payments_for_one_period_and_contract_weighting(self):
        a = self.load()
        self.assertEqual(a["pay"]["kept"], 4)
        self.assertEqual(a["pay"]["periods"], 3)
        self.assertEqual(self.frame("pay").pay_late_mean[1], 0.25)
        self.assertEqual(self.frame("pay").pay_worst_delay[1], 2)

    def test_recover_missing_parent_but_never_future_parent(self):
        self.load()
        self.assertEqual(self.frame("pay").pay_n.tolist(), [0, 2, 0])
        self.assertEqual(self.frame("pay", direct=True).pay_n.tolist(), [0, 2, 1])

    def test_reject_key_conflicts(self):
        self.rows["card"].append([2, 21, -1, 0, 200, 100])
        with self.assertRaisesRegex(ValueError, "多个申请"):
            self.load()

    def test_reject_duplicate_parent(self):
        self.rows["bureau"].append(self.rows["bureau"][0])
        with self.assertRaisesRegex(ValueError, "重复"):
            self.load()

    def test_aggregations_only_use_fixed_keys_and_never_labels(self):
        audit = self.load()
        blocks = m.build_blocks(self.con, self.ids, audit)
        plans = m.experiments()
        self.assertEqual(len(set(plans.values())), 33)
        for name, keys in plans.items():
            self.assertTrue(set(keys).issubset(blocks), name)
            for key in keys:
                frame = blocks[key]
                self.assertEqual(frame.shape, (3, 6))
                self.assertFalse(
                    set(frame.columns)
                    & {"TARGET", "SK_ID_PREV", "SK_ID_CURR", "SK_ID_BUREAU"}
                )
        self.assertEqual(
            {x for x in plans["years123"] if x not in plans["years12"]},
            {k + "_y3" for k in m.TABLES},
        )
        self.assertNotIn("TARGET", " ".join(m.COLUMNS.values()))


if __name__ == "__main__":
    unittest.main()

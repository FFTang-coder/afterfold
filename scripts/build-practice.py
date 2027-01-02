"""Rebuild both static practice datasets. Run separately from Kaggle sync."""
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "public" / "practice"))
import tabular as lesson


def build(task):
    data = lesson.credit() if task == "credit" else lesson.retail()
    lesson.validate_splits(data)
    indices = np.concatenate([v for _, v in data.folds])
    for code in range(128):
        groups = [i + 1 for i in range(3) if code & (1 << i)]
        assert lesson.variant(0, groups, **lesson.params(code)) == code
        assert lesson.variant(127, groups, **lesson.params(code)) == code
    grid = [{"train": [], "predictions": []} for _ in range(128)]
    for number, (train, valid) in enumerate(data.folds):
        print(task, data.fold_names[number], len(train), len(valid), flush=True)
        # With identical random seeds, the short model is the long model's prefix.
        for long_code in range(64, 128):
            model, x_train, x_valid = lesson.fit(task, data, train, valid, long_code)
            for code in (long_code - 64, long_code):
                count = lesson.params(code)["num_iterations"]
                p = lesson.predict(model, x_train, count)
                score = lesson.loss(task, data.y[train], p).mean()
                grid[code]["train"].append(round(float(score), 7))
                grid[code]["predictions"].extend(lesson.predict(model, x_valid, count).tolist())
    # Refit independent short/long configurations to test row order and prefix reuse.
    check = lesson.compare(task, 0, 127)
    for group in data.segments.columns:
        pairs = lesson.paired_oof(check, group)
        np.testing.assert_array_equal(pairs.id, indices)
        np.testing.assert_array_equal(pairs.group, data.segments[group].iloc[indices])
    for name, code in [("baseline", 0), ("candidate", 127)]:
        np.testing.assert_allclose(check[name], grid[code]["predictions"], atol=1e-7)
    return dict(
        task=task, seed=lesson.SEED, lightgbm=lesson.lgb.__version__,
        axes=lesson.GRID, blocks=data.blocks, folds=data.fold_names,
        trainSizes=[len(a) for a, _ in data.folds], validationSizes=[len(b) for _, b in data.folds],
        reserved=len(data.final_split[1]), ids=indices.tolist(),
        y=data.y[indices].astype(int).tolist(),
        segments=data.segments.iloc[indices].to_dict(orient="list"),
        features=data.x.iloc[indices].round(5).astype(object).replace({np.nan:None}).to_dict(orient="list"),
        grid=grid,
    )


if __name__ == "__main__":
    for task in ("credit", "retail"):
        payload = build(task)
        path = ROOT / "public" / "practice" / (task + ".json")
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, allow_nan=False, ensure_ascii=False, separators=(",", ":"))+"\n")
        tmp.replace(path)

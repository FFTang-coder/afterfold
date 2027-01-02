"""Run all first-party examples locally, separately from the data sync."""
import json
import runpy
from pathlib import Path

root = Path(__file__).resolve().parents[1]
for entry in json.loads((root / "data/examples.json").read_text()):
    print(f"\n--- {entry['id']} ---", flush=True)
    runpy.run_path(str(root / "public/examples" / (entry["id"] + ".py")))

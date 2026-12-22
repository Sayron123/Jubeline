"""Check the desktop app's Rust packages against OSV.dev, the public vulnerability list.

Usage: python rust_deps.py [path/to/Cargo.lock]
Sends package names and versions only. Exits 1 if anything is listed, 2 if the check could not run.
"""
import json
import sys
import tomllib
import urllib.request

lock = sys.argv[1] if len(sys.argv) > 1 else "desktop/src-tauri/Cargo.lock"
try:
    with open(lock, "rb") as f:
        # Packages without a source are our own code.
        crates = [p for p in tomllib.load(f)["package"] if p.get("source")]
    query = [{"package": {"name": p["name"], "ecosystem": "crates.io"}, "version": p["version"]} for p in crates]
    req = urllib.request.Request(
        "https://api.osv.dev/v1/querybatch",
        json.dumps({"queries": query}).encode(),
        {"content-type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as res:
        results = json.load(res)["results"]
    if len(results) != len(crates):
        raise ValueError("OSV answered for a different number of packages")
except Exception as err:
    print(f"Could not check: {err}")
    sys.exit(2)

bad = [(p, [v["id"] for v in r["vulns"]]) for p, r in zip(crates, results) if r.get("vulns")]
for p, ids in bad:
    print(p["name"], p["version"], " ".join(ids))
print(f"{len(crates)} packages checked, {len(bad)} listed")
sys.exit(1 if bad else 0)

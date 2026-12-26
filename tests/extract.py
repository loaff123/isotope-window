"""Extract the numerical subset from a local NIST ASCII HTML table."""
import json
import re
import sys
from pathlib import Path

symbols = "H C N O F Na Mg Al Si P S Cl K Ca Fe Cu Br I".split()
rows = {sym: [] for sym in symbols}
pattern = (r"Atomic Symbol = (\w+)\s+Mass Number = (\d+)\s+"
           r"Relative Atomic Mass = ([\d.]+)[^\n]*\nIsotopic Composition = ([\d.]+)")
for sym, number, mass, frac in re.findall(pattern, Path(sys.argv[1]).read_text(encoding="latin1")):
    if sym == "D":
        sym = "H"
    if sym in rows:
        rows[sym].append([int(number), float(mass), float(frac)])
for key, values in rows.items():
    if abs(sum(x[2] for x in values) - 1) > 1e-10:
        raise ValueError(key)
print("{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in rows.items()) + "\n}")

"""Atom-wise expansion and derivative-free gate search, independent of the JS solver.

Run with Python 3.10+ and Node 22+. No Python packages are required.
"""
from collections import defaultdict
from copy import deepcopy
from decimal import Decimal
import json
import math
from pathlib import Path
import random
import re
from statistics import NormalDist
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data.json").read_text(), parse_float=Decimal)
SEED = 518321
UNIT = 10**12
LOW = 0.5 * math.erfc(4 / math.sqrt(2))
INVERSE = NormalDist().inv_cdf


def require(condition, reason):
    if not condition:
        raise AssertionError(reason)


def expand(formula):
    """Add atoms individually. Equal count tuples coalesce after each addition."""
    atoms = re.findall(r"([A-Z][a-z]?)([0-9]*)", formula)
    names = [f"{n}{el}" for el, _ in atoms for n, _, _ in DATA[el][1:]]
    states = {((0,) * len(names), 0): 1.0}
    start = 0
    for el, count in atoms:
        options = [(int(m * UNIT), float(p)) for _, m, p in DATA[el]]
        for _ in range(int(count or 1)):
            following = defaultdict(float)
            for (counts, mass), probability in states.items():
                for j, (dm, abundance) in enumerate(options):
                    new = counts
                    if j:
                        idx = start + j - 1
                        new = counts[:idx] + (counts[idx] + 1,) + counts[idx + 1:]
                    following[new, mass + dm] += probability * abundance
            states = following
        start += len(options) - 1
    spectrum = {}
    for (counts, mass), p in states.items():
        labels = [name if c == 1 else f"{name}:{c}"
                  for name, c in zip(names, counts) if c]
        spectrum[" ".join(labels) or "light"] = (mass, p)
    require(len(spectrum) == len(states), "non-unique reference IDs")
    return spectrum


def area(lo, hi):
    """Use survival probabilities on the right to avoid subtracting near ones."""
    if lo < 0:
        lo, hi = -hi, -lo
    return 0.5 * (math.erfc(lo / math.sqrt(2)) - math.erfc(hi / math.sqrt(2)))


def search(leakage, recovery):
    # Parameterise by the amount of target area discarded on the left.
    # Scan the whole domain before refining the best cell and both neighbours.
    def value(q):
        return leakage(INVERSE(q), -INVERSE((1 - recovery) - q))

    return scan(value, LOW, 1 - recovery - LOW)


def scan(value, left, right):
    grid = [left + (right - left) * i / 32 for i in range(33)]
    scores = [value(q) for q in grid]
    i = scores.index(min(scores))
    a, b = grid[max(0, i - 1)], grid[min(32, i + 1)]
    ratio = (math.sqrt(5) - 1) / 2
    for _ in range(54):
        u, v = b - (b - a) * ratio, a + (b - a) * ratio
        if value(u) <= value(v):
            b = v
        else:
            a = u
    return min(min(scores), value((a + b) / 2))


def protected(leakage, sigma, mass, probability, recovery, result):
    """Optimise in window-centre space, finding each half-width by bisection."""
    drift = 3e-6 * mass / UNIT / sigma

    def guaranteed(a, b):
        return min(area(a - drift, b - drift), area(a + drift, b + drift))

    if guaranteed(-4, 4) < recovery:
        require(result is None, "infeasible drift window")
        return None
    require(result is not None, "missing drift window")
    lo, hi = result["lo"], result["hi"]
    require(-4 - 1e-10 <= lo < hi <= 4 + 1e-10, "drift limits")
    floor = guaranteed(lo, hi)
    require(floor >= recovery - 1e-9, "drift guarantee")

    # For centre c the largest interval is c ± (4 - |c|). The worst
    # displaced target lies at the drift endpoint farthest from c.
    # Maximum recoverable area decreases with |c|. Locate its feasible limit.
    left, right = 0., 4.
    for _ in range(55):
        mid = (left + right) / 2
        if guaranteed(2 * mid - 4, 4) >= recovery:
            left = mid
        else:
            right = mid

    def radius(c):
        low, high = 0., 4 - abs(c)
        for _ in range(55):
            half = (low + high) / 2
            if guaranteed(c - half, c + half) >= recovery:
                high = half
            else:
                low = half
        return high

    def objective(c):
        # Wider intervals cannot capture less competitor area.
        half = radius(c)
        return leakage(c - half, c + half)

    h = radius(0.)
    require(abs(result["centerLo"] + h) <= 1e-9 and
            abs(result["centerHi"] - h) <= 1e-9, "drift symmetric width")
    center = leakage(-h, h)
    observed = leakage(lo, hi)
    best = min(center, scan(objective, -left, left))
    selected = probability * area(lo, hi)
    for actual, expected, name in [
        (result["centerLeak"], center, "drift symmetric leakage"),
        (result["leak"], observed, "drift reported leakage"),
        (observed, best, "drift optimum"),
    ]:
        require(math.isclose(actual, expected, rel_tol=1e-10, abs_tol=selected * 1e-12),
                f"{name} {actual} vs {expected}")
    purity_error = abs(result["purity"] - selected / (selected + observed))
    require(purity_error <= 1e-9, "drift nominal purity")
    return (abs(observed - best), max(0., recovery - floor), purity_error,
            abs(result["leak"] - observed), center - observed)


def cases():
    for formula, target, resolution, recovery in [
        ("C8H10N4O2", "15N", 30000, .8),
        ("C8H10N4O2", "17O", 250000, .95),
        ("C8H10N4O2", "13C:2", 60000, .9),
        ("C8H10N4O2", "light", 5000000, .99),
        ("C2H5Cl", "37Cl", 500, .5),
        ("Br2", "81Br", 500, .99),
        ("F", "light", 5000000, .5),
        ("SiO2", "30Si", 18000, .99),
        ("H2SO4", "34S", 6500, .5),
        ("NC2H2", "15N 13C", 9500, .85),
    ]:
        yield formula, target, resolution, recovery, expand(formula)
    rng = random.Random(SEED)
    limits = {"C": 6, "H": 6, "N": 4, "O": 3, "S": 2, "Si": 2, "Cl": 3, "Br": 3}
    for _ in range(240):
        els = rng.sample(list(limits), rng.randint(2, 4))
        counts = [rng.randint(1, limits[e]) for e in els]
        formula = "".join(e + (str(n) if n > 1 else "") for e, n in zip(els, counts))
        spectrum = expand(formula)
        # Prefer rare components with a nearby competitor. Tune the width to
        # cover both severe overlap and almost complete separation.
        ordered = sorted((m, k) for k, (m, p) in spectrum.items() if p >= 1e-10)
        pairs = [(b - a, k) for (a, i), (b, j) in zip(ordered, ordered[1:])
                 for k in (i, j) if 0 < b - a < UNIT // 10]
        if pairs:
            gap, target = rng.choice(pairs)
            resolution = round(spectrum[target][0] / gap * 10 ** rng.uniform(-1, .6))
        else:
            _, target = rng.choice(ordered)
            resolution = rng.randint(500, 5000000)
        yield (formula, target, min(5000000, max(500, resolution)),
               rng.choice([.5, .99, rng.uniform(.5, .99)]), spectrum)


def verify(case, got):
    formula, target, resolution, recovery, spectrum = case
    lines, r = got["lines"], got["result"]
    require(len(lines) == len(spectrum) and {x["id"] for x in lines} == set(spectrum),
            "composition list")
    require(abs(math.fsum(x["p"] for x in lines) - 1) <= 1e-10, "normalisation")
    for x in lines:
        ref_mass, ref_p = spectrum[x["id"]]
        require(abs(x["mass"] - ref_mass / UNIT) <= 1e-10, "composition mass")
        require(math.isclose(x["p"], ref_p, rel_tol=1e-10), "composition abundance")
    mass, p = spectrum[target]
    sigma = mass / UNIT / (resolution * math.sqrt(8 * math.log(2)))
    require(abs(r["mass"] - mass / UNIT) <= 1e-10, "selected mass")
    require(math.isclose(r["probability"], p, rel_tol=1e-10), "selected abundance")
    require(math.isclose(r["sigma"], sigma, rel_tol=1e-11), "width")
    lo, hi = r["lo"], r["hi"]
    require(-4 - 1e-11 <= lo < hi <= 4 + 1e-11, "window limits")
    require(abs(area(lo, hi) - recovery) <= 1e-9, "recovery")
    others = [((m - mass) / UNIT / sigma, q) for key, (m, q) in spectrum.items()
              if key != target and abs(m - mass) <= 43 * UNIT * sigma]

    def leakage(a, b):
        # Beyond 43 sigma the nearest permitted edge is at least 39 sigma
        # away. Its Gaussian survival probability underflows to zero.
        return math.fsum(q * area(a - d, b - d) for d, q in others)

    radius = INVERSE((1 + recovery) / 2)
    center = leakage(-radius, radius)
    observed = leakage(lo, hi)
    best = search(leakage, recovery)
    selected = p * recovery
    for actual, expected, name in [
        (r["centerLeak"], center, "symmetric leakage"),
        (r["leak"], observed, "reported leakage"),
        (observed, best, "optimum"),
    ]:
        # Scale the absolute tolerance on vanishing tails by target area.
        require(math.isclose(actual, expected, rel_tol=1e-10, abs_tol=selected * 1e-12),
                f"{name} {actual} vs {expected}")
    purity_error = abs(r["purity"] - selected / (selected + observed))
    require(purity_error < 1e-9, "purity")
    require(abs(r["centerPurity"] - selected / (selected + center)) < 1e-9,
            "symmetric purity")
    return (abs(observed - best), abs(area(lo, hi) - recovery), len(others),
            purity_error, abs(r["leak"] - observed),
            protected(leakage, sigma, mass, p, recovery, got["guard"]))


def main():
    batch = list(cases())
    inputs = [dict(formula=f, target=t, resolution=r, recovery=q) for f, t, r, q, _ in batch]
    bridge = """
    import {readFileSync} from 'node:fs'
    import {analyze,protectedGate} from './engine.mjs'
    for (const request of JSON.parse(readFileSync(0,'utf8'))) {
      try {
        const {lines,result} = analyze(request)
        const guard = protectedGate(lines,request)
        console.log(JSON.stringify({lines:lines.map(({id,mass,p})=>({id,mass,p})),result,guard}))
      } catch(e) {console.error(request); throw e}
    }
    """
    data = subprocess.run(["node", "--input-type=module", "-e", bridge],
                          input=json.dumps(inputs), text=True, stdout=subprocess.PIPE,
                          check=True, cwd=ROOT, timeout=120)
    answers = [json.loads(s) for s in data.stdout.splitlines()]
    require(len(answers) == len(inputs), "missing answers")
    errors = []
    for i, (case, result) in enumerate(zip(batch, answers)):
        try:
            errors.append(verify(case, result))
        except AssertionError as exc:
            raise AssertionError(f"case {i} {inputs[i]}: {exc}") from exc

    def replace_by_center(response):
        r = response["result"]
        r["hi"] = INVERSE((1 + inputs[0]["recovery"]) / 2)
        r["lo"] = -r["hi"]
        r["leak"], r["purity"] = r["centerLeak"], r["centerPurity"]

    damaged = [
        (lambda x: x["lines"][0].update(mass=0), "composition mass"),
        (lambda x: x["result"].update(lo=0), "recovery"),
        (lambda x: x["result"].update(purity=0), "purity"),
        (replace_by_center, "optimum"),
        (lambda x: x["guard"].update(lo=x["result"]["lo"], hi=x["result"]["hi"]),
         "drift guarantee"),
        (lambda x: x["guard"].update(centerHi=0), "drift symmetric width"),
    ]
    for change, reason in damaged:
        answer = deepcopy(answers[0])
        change(answer)
        try:
            verify(batch[0], answer)
        except AssertionError as exc:
            require(str(exc).startswith(reason), f"unexpected rejection {exc}")
        else:
            raise AssertionError(f"undetected corruption {reason}")
    drift = [x[5] for x in errors if x[5] is not None]
    require(100 <= len(drift) < len(errors), "drift feasibility coverage")
    print(json.dumps(dict(seed=SEED, fixed=10, random=len(inputs)-10,
                          lines=sum(len(x["lines"]) for x in answers),
                          withNearbyLines=sum(bool(x[2]) for x in errors),
                          maxOptimalityGap=max(x[0] for x in errors),
                          maxReportedLeakError=max(x[4] for x in errors),
                          maxPurityError=max(x[3] for x in errors),
                          maxRecoveryError=max(x[1] for x in errors),
                          mutantsRejected=len(damaged),
                          protected=dict(feasible=len(drift), infeasible=len(errors)-len(drift),
                                         maxOptimalityGap=max(x[0] for x in drift),
                                         maxShortfall=max(x[1] for x in drift),
                                         maxPurityError=max(x[2] for x in drift),
                                         maxReportedLeakError=max(x[3] for x in drift),
                                         absoluteGainAbove1eMinus12=sum(x[4] > 1e-12 for x in drift)))))


if __name__ == "__main__":
    main()

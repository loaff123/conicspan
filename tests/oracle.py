"""Independent numerical release checks. Run with Python, mpmath and pyproj."""

import json
import random
import subprocess
from functools import lru_cache
from itertools import combinations
from pathlib import Path

import mpmath
import pyproj
from mpmath import mp

ROOT = Path(__file__).resolve().parents[1]
SEED = 31121453
SEEDED_CASES = 108
INV_F = {"WGS84": "298.257223563", "GRS80": "298.257222101"}
mp.dps = 40
metrics = dict(seed=SEED, seeded_cases=SEEDED_CASES, digits=mp.dps, mpmath=mpmath.__version__,
               pyproj=pyproj.__version__, proj=pyproj.proj_version_str,
               partitions=0, discrete_counts=0, free_solves=0, definitions=0, points=0)
scale_samples = []


def check(condition, detail):
    if not condition:
        raise AssertionError(detail)


def compare(key, actual, expected, tolerance=0.01):
    delta = abs(float(actual) - float(expected))
    check(delta < tolerance, (key, actual, expected, delta))
    metrics[key] = max(metrics.get(key, 0), delta)


def model(ellipsoid):
    # Snyder, USGS Professional Paper 1395, section 15, ellipsoidal LCC.
    f = 1 / mp.mpf(INV_F[ellipsoid])
    e = mp.sqrt(f * (2 - f))

    @lru_cache(maxsize=2048)
    def mt(deg):
        phi = mp.radians(deg)
        es = e * mp.sin(phi)
        m = mp.cos(phi) / mp.sqrt(1 - es**2)
        t = mp.tan(mp.pi / 4 - phi / 2) * ((1 + es) / (1 - es))**(e / 2)
        return m, t

    def cone(p, q):
        m1, t1 = mt(p)
        m2, t2 = mt(q)
        n = mp.log(m1 / m2) / mp.log(t1 / t2)

        def factor(lat):
            m, t = mt(lat)
            return m1 / m * (t / t1)**n

        return mp.degrees(mp.asin(n)), factor

    @lru_cache(maxsize=2048)
    def optimum(a, b):
        # Normalise both endpoints to k=1, then rescale until the positive
        # endpoint errors and the negative stationary error balance.
        stationary, factor = cone(a, b)
        k = factor(stationary)
        return 10**6 * (1 - k) / (1 + k)

    return cone, optimum


def solve_free(a, b, count, optimum):
    # Solve all boundary equations simultaneously from equal widths.
    a, b = mp.mpf(a), mp.mpf(b)
    if count == 1:
        return [a, b]

    def residual(*cuts):
        edges = [a, *cuts, b]
        errors = [optimum(x, y) for x, y in zip(edges, edges[1:])]
        return [x - y for x, y in zip(errors, errors[1:])]

    start = [a + (b - a) * i / count for i in range(1, count)]
    cuts = mp.findroot(residual, start, solver="mdnewton", tol=mp.mpf("1e-22"))
    edges = [a, *cuts, b]
    check(all(x < y for x, y in zip(edges, edges[1:])), edges)
    return edges


def cases():
    rng = random.Random(SEED)
    for i in range(SEEDED_CASES):
        count = rng.randint(0, 8)
        a = rng.randint(10, 790)
        b = rng.randint(a + 10, 800)
        edges = [a, *sorted(rng.sample(range(a + 1, b), count)), b]
        if i % 2:
            edges = [-x for x in reversed(edges)]
        yield dict(south=edges[0]/10, north=edges[-1]/10, lon=rng.randint(-180, 180),
                   ellipsoid=list(INV_F)[i//2 % 2], bands=rng.randint(1, min(count + 1, 8)),
                   seams=[x/10 for x in edges[1:-1]], reference=[edges[0]/10, edges[-1]/10])
    for k in range(1, 9):
        yield dict(south=-43.70, north=-9.86, lon=134, ellipsoid="GRS80",
                   bands=k, seams=None, reference=[-36, -18])
    for ellipsoid in INV_F:
        for sign in (-1, 1):
            for a, b, k, p, q in [(1, 80, 8, 1, 1.1), (1, 2, 8, 79.9, 80),
                                   (79, 80, 8, 1, 1.1), (1, 80, 1, 1, 80)]:
                lo, hi = sorted((sign*a, sign*b))
                yield dict(south=lo, north=hi, lon=sign*180, ellipsoid=ellipsoid,
                           bands=k, seams=None, reference=sorted((sign*p, sign*q)))
            # Force a very short first and last band.
            edges = sorted(sign*x for x in [1, 1.1, 79.9, 80])
            yield dict(south=edges[0], north=edges[-1], lon=0, ellipsoid=ellipsoid,
                       bands=3, seams=edges[1:-1], reference=edges[1:-1])
            # Both cuts have the same width variance but different sixths errors.
            edges = sorted(sign*x for x in [1, 12, 69, 80])
            yield dict(south=edges[0], north=edges[-1], lon=0, ellipsoid=ellipsoid,
                       bands=2, seams=edges[1:-1], reference=edges[1:-1])


def enumerate_seams(data, frontier, cone, optimum):
    # Each generated seam is an integer tenth of a degree. Use integers
    # for the baseline widths so tied partitions stay tied.
    edges = [data["south"], *data["seams"], data["north"]]
    intervals = {}
    for i, j in combinations(range(len(edges)), 2):
        a, b = mp.mpf(edges[i]), mp.mpf(edges[j])
        centre, factor = cone((5*a+b)/6, (a+5*b)/6)
        sixths = 10**6 * max(abs(factor(x)-1) for x in (a, centre, b))
        intervals[i, j] = (optimum(a, b), round(10*(b-a))**2, sixths)

    for k, row in enumerate(frontier, 1):
        best, least, tied = mp.inf, mp.inf, []
        for cuts in combinations(range(1, len(edges)-1), k-1):
            metrics["partitions"] += 1
            path = (0, *cuts, len(edges)-1)
            parts = [intervals[x, y] for x, y in zip(path, path[1:])]
            best = min(best, max(p[0] for p in parts))
            cost = sum(p[1] for p in parts)
            if cost < least:
                least, tied = cost, []
            if cost == least:
                tied.append(max(p[2] for p in parts))
        compare("discrete_ppm", row["ppm"], best)
        baseline = row["baselinePpm"]
        compare("baseline_ppm", baseline, min(tied))
        metrics["discrete_counts"] += 1
        if k == data["bands"]:
            selected_cost = least
    return selected_cost


def audit_zone(zone, data, cone, optimum, kind):
    a, b = zone["south"], zone["north"]
    p, q = zone["parallels"]
    if kind == "reference":
        check([p, q] == data["reference"], zone)
    else:
        check(a < p < q < b, zone)
    if kind == "baseline":
        compare("sixths_deg", p, (5*a+b)/6, 1e-9)
        compare("sixths_deg", q, (a+5*b)/6, 1e-9)
    stationary, factor = cone(p, q)
    centre = min(b, max(a, float(stationary)))
    compare("minimum_deg", zone["minimum"], centre, 1e-6)
    check("+type=crs" in zone["proj"].split(), zone)
    proj = pyproj.Proj(zone["proj"])
    check(proj.crs.ellipsoid.inverse_flattening == float(INV_F[data["ellipsoid"]]), zone)
    params = {x.code: x.value for x in proj.crs.coordinate_operation.params}
    compare("export_deg", params["8822"], data["lon"], 1e-8)
    compare("export_deg", params["8823"], p, 1e-8)
    compare("export_deg", params["8824"], q, 1e-8)
    metrics["definitions"] += 1
    samples = {a, b, centre, (a+b)/2, zone["minimum"]}
    samples.update(x for x in (p, q) if a <= x <= b)
    signed = {}
    for lat in samples:
        expected = float((factor(lat)-1) * 10**6)
        signed[lat] = expected
        values = proj.get_factors(data["lon"], lat, errcheck=True)
        factors = [(x-1)*1e6 for x in (values.parallel_scale, values.meridional_scale)]
        for value in factors:
            compare("proj_ppm", value, expected)
        scale_samples.append(([lat, [p, q], data["ellipsoid"]], expected, factors))
        metrics["points"] += 1
    compare("zone_ppm", zone["low"], min(signed.values()))
    compare("zone_ppm", zone["high"], max(signed.values()))
    compare("zone_ppm", zone["ppm"], max(map(abs, signed.values())))
    if kind == "optimal":
        value = optimum(a, b)
        for error in (signed[a], signed[b], -signed[centre]):
            compare("balance_ppm", error, value)


def audit(data, report):
    check(report["input"] == data, data)
    a, b, k, seams = (data[x] for x in ("south", "north", "bands", "seams"))
    cone, optimum = model(data["ellipsoid"])
    frontier = report["frontier"]
    limit = 8 if seams is None else min(8, len(seams)+1)
    check([row["bands"] for row in frontier] == list(range(1, limit+1)), frontier)
    if seams is None:
        edges = solve_free(a, b, k, optimum)
        expected = optimum(*edges[:2])
        compare("free_ppm", report["optimal"]["ppm"], expected)
        metrics["free_solves"] += 1
    else:
        least = enumerate_seams(data, frontier, cone, optimum)
    for kind, field in (("baseline", "baselinePpm"), ("optimal", "ppm")):
        plan = report[kind]
        zones = plan["zones"]
        check(len(zones) == k and zones[0]["south"] == a and zones[-1]["north"] == b, plan)
        cost = 0
        for i, zone in enumerate(zones):
            if i:
                check(zones[i-1]["north"] == zone["south"], zone)
            if seams is not None:
                check(not i or zone["south"] in seams, zone)
                cost += round(10*(zone["north"]-zone["south"]))**2
            elif kind == "optimal":
                compare("cut_deg", zone["south"], edges[i], 1e-6)
                compare("equal_ppm", zone["ppm"], expected)
            else:
                compare("width_deg", zone["south"], a + (b-a)*i/k, 1e-9)
            audit_zone(zone, data, cone, optimum, kind)
        if kind == "baseline" and seams is not None:
            check(cost == least, (cost, least))
        compare("plan_ppm", plan["ppm"], max(z["ppm"] for z in zones))
        compare("plan_ppm", plan["ppm"], frontier[k-1][field])
    reference = report["reference"]
    check((reference["south"], reference["north"]) == (a, b), reference)
    audit_zone(reference, data, cone, optimum, "reference")
    if a == -43.7 and b == -9.86 and k == 1:
        check(report["optimal"]["ppm"] < report["baseline"]["ppm"], data)


def audit_scale():
    # The interactive chart calls scale() directly, including off the extrema.
    script = """
        import {scale} from './engine.mjs'
        import {readFileSync} from 'node:fs'
        const rows = JSON.parse(readFileSync(0, 'utf8'))
        console.log(JSON.stringify(rows.map(args => scale(...args))))
    """
    rows = [row for row, _, _ in scale_samples]
    values = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT,
        input=json.dumps(rows), text=True))
    for actual, (_, expected, factors) in zip(values, scale_samples, strict=True):
        compare("scale_ppm", actual, expected)
        for value in factors:
            compare("scale_proj_ppm", actual, value)


if __name__ == "__main__":
    inputs = list(cases())
    metrics["discrete_cases"] = sum(x["seams"] is not None for x in inputs)
    reports = json.loads(subprocess.check_output(
        ["node", "cli.mjs", "--batch"], cwd=ROOT, input=json.dumps(inputs), text=True))
    for data, report in zip(inputs, reports, strict=True):
        try:
            audit(data, report)
        except Exception as exc:
            raise AssertionError(data) from exc
    audit_scale()
    print(json.dumps(metrics, separators=(",", ":"), allow_nan=False))

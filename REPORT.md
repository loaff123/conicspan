# ConicSpan technical report

## What to compare

[USGS Professional Paper 1453](https://pubs.usgs.gov/pp/1453/report.pdf) gives the one-sixth and five-sixths rule for Lambert conformal conic. [PROJ](https://proj.org/en/stable/operations/projections/lcc.html) implements the projection once its parameters are known. The design question here is how to choose those parameters across several individual sheets with optional restrictions on boundaries. The practical need for those restrictions is a hypothesis. No cartographer usability study was conducted.

The [EPSG 3112 record](https://epsg.io/3112.json) gives GRS80, longitude 134°, parallels −36° and −18° and limits −43.70° to −9.86°. We use these numbers for a real projection audit. Northern and Islands are synthetic experiments. The input numbers are facts. No spatial database, map tiles, artwork or third-party runtime code are distributed.

## Why the continuous maximum is tractable

Let φ be geodetic latitude in radians, e eccentricity, s = sin φ. Define

    x = atanh(s) − e atanh(e s)
    y = ½ log((1 − e²s²) / (1 − s²))
    log k = y − n x + c

Here k is the point scale. This is the two-standard-parallel ellipsoidal formula in log coordinates (see [Snyder, USGS PP 1395, chapter 15](https://pubs.usgs.gov/pp/1395/report.pdf)). For standard parallels p and q, n is the secant slope of y against x between them, and c sets log k(p) to zero. Since dy/dx = sin φ increases, the maximum lies at an endpoint and the minimum at asin(n) clamped to the band. Evaluating all three points suffices.

Fit the secant through the two band limits first. Its residual is zero at both ends and −D at the stationary latitude. A steeper or shallower line increases the difference between one endpoint and this same interior latitude, so it cannot reduce the spread. A vertical shift gives scales A and A exp(−D). Balance their absolute errors about 1. This gives A = 1 + tanh(D/2) and worst error tanh(D/2). The shifted residual crosses zero twice inside the band. Bisect each side 50 times to recover standard parallels. This constructs a feasible two-parallel solution to the lower bound. We minimise absolute scale error, not absolute log error.

## Boundaries and cost

- With unrestricted cuts, enlarging any nonzero band strictly increases its best error by strict convexity. Given a ceiling, greedily extend each band to the farthest feasible latitude. Any other feasible first band ends no farther, and restricting its next band to the uncovered suffix preserves feasibility. By induction this tests whether the whole interval fits. Spare bands can always be obtained by splitting. The minimum ceiling equalises all bands. The implementation bisects the ceiling 44 times with 43 bisections per reach, preserving a nonempty last band from below and re-evaluating its actual error. This is a numerical solution. The iterations are bounded, with O(K²) reaches for the full frontier at fixed precision.
- With M endpoints including permitted cuts, tabulate the minimax error E(i,j) for every interval. For k bands ending at j minimise max(F(k−1,i),E(i,j)) over feasible predecessors i. Start from F(0,0)=0 and all other zero-band states unreachable. Backtrack for a witness. This costs O(K M²) time and O(M² + KM) space. A tied optimum need not be unique.
- Baseline uses the same interval, ellipsoid, cuts and band budget. Free widths are equal. Restricted widths minimise the sum of squared widths by additive dynamic programming. Within 1e−10 square degrees at a state, prefer lower peak sixths error. Each sheet then uses the sixths rule. The single reference is descriptive and uses only one sheet, so we never count extra sheets as gains against it.

## Measured evidence

[Australia](evidence/australia.json) has a single reference peak of 32,906.26 ppm. The following compare like budgets.

| Sheets | Sixths ppm | Optimised ppm |
|---:|---:|---:|
| 1 | 26,459.06 | 22,066.18 |
| 3 | 2,765.96 | 2,414.50 |
| 8 | 381.58 | 338.97 |

A [synthetic stress case](evidence/ablation.json) spanning 1° to 80° N has only two possible seams for two sheets. The width objective chooses 30°. Sixth placement gives 88,538.74 ppm. Refitting the parallels alone gives 52,219.95 ppm. Moving the seam to 51.1° and refitting gives 49,394.29 ppm. The large errors illustrate the cost of poor coverage. Forcing all listed seams leaves no scope for this last improvement. In the 79°–80° eight-sheet test, the gain is just 0.034 ppm. A separate grid also creates a practical joining cost the objective ignores.

[Independent checks](evidence/oracle.json) use seed 31121453, 40-digit arithmetic with the m,t equations and all 5,874 partitions across 116 discrete cases (108 seeded plus eight controls). All 546 discrete frontier values agreed within 1.4e−9 ppm. Solving the equal-error equations simultaneously for 24 free cases agreed within 2.4e−8 ppm. Tests include 0.1° bands, both hemispheres and both ellipsoids. Across 1,084 definitions and 7,238 latitude evaluations the largest difference between direct scale and PROJ factors was 0.005968 ppm or less. PROJ uses numerical derivatives. This sample agreement is not a universal floating-point bound.

[Timing data](evidence/bench.json) use one warm-up and 11 measured full solves per case, including both methods and the frontier, on a single Node process. For 300 interior candidates and eight bands the median was 21.06 ms. Process high-water RSS was 61.30 MiB or less. These are joint costs, with no claim of faster computation than the heuristic.

## Audit and reproduction

The CLI and browser share engine.mjs. The browser draws 120 line segments per band and computes probe values directly. The schematic graticule depicts ordering only. At seams the worst-case calculation includes both grids. The probe resolves values within 1e−12° above a seam to the southern grid. Input spacing tests allow 2e−14° for decimal conversion.

Review exposed a 1.3°–2.3° rejection from subtraction, a reversed southern arc, an incorrectly selected grid at 19.4°, negative rectangle widths in a temporarily hidden SVG, and different last bits across Node and Chromium. Regression cases cover the numeric edges, hiding and restoring the plot, stronger tied baseline and downloaded reports. Verification requires matching fields, exact band counts, numerical agreement to 1e−5 ppm and 1e−8 degrees and exact PROJ text regenerated from the reported coordinates. A changed central meridian in [the broken fixture](tests/damaged.json) fails. A different but equally good seam choice may fail exact design replay. Trusted inputs should be compared separately.

[Browser checks](evidence/browser.txt) run on Chromium with emulated viewports, keyboard and axe. Physical devices and other browser engines remain untested. See README for commands. Tests use pyproj (MIT, with PROJ data subject to its own notices), mpmath (BSD), certifi (MPL 2.0), Playwright (Apache 2.0) and axe-core (MPL 2.0). They are installed separately and excluded from the static site. The original implementation and diagrams are MIT licensed.

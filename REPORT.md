# Integrating one isotope composition under mass drift

## Question and evidence

The [caffeine formula and reference exact mass](https://pubchem.ncbi.nlm.nih.gov/compound/Coffein) give a small reproducible example with several M+1 neighbours. A [high-resolution instrument poster](https://documents.thermofisher.com/TFS-Assets/CMD/posters/po-65214-orbitrap-ms-resolving-power-2m-asms2018-po65214-en.pdf) illustrates the experimental interest in caffeine and isotope fine structure. Its measured ions and instrument settings are distinct from the simulated neutral masses here.

[IsoSpec](https://doi.org/10.1021/acs.analchem.6b01459) addresses probability coverage of isotope patterns. [enviPat](https://cran.r-project.org/web/packages/enviPat/enviPat.pdf) covers patterns, profiles and centroiding. This project studies the next decision for one chosen count pattern. Which contiguous interval admits the least interference while retaining a specified fraction of that pattern? The comparison is against a centred gate under the same model. There is no speed comparison with these packages or claim of an original discovery. Use in teaching and preliminary analysis is a hypothesis. No user or instrument study was performed.

## Inputs and rights

[data.json](data.json) contains only numerical mass numbers, neutral masses in Da and representative abundances for 18 elements from the [NIST table](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ascii=ascii2&ele=&isotype=all). See [column definitions](https://physics.nist.gov/PhysRefData/Compositions/notes.html) and [NIST distribution terms](https://www.nist.gov/copyrights-disclaimers). Values omit uncertainty suffixes and entries without abundances. Deuterium is grouped with hydrogen. Natural composition may vary. No NIST endorsement is implied.

To compare a new download with the included data, run from the project root. The upstream HTML may change.

```sh
curl -fsSL 'https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ascii=ascii2&ele=&isotype=all' -o nist.html
python3 tests/extract.py nist.html | cmp - data.json
```

The extracted table's SHA-256 is `508a45f5460e00c428d91fe80e2d2e8d4083a4023fa2c419a7248dde407aeb93`. This subset alone suffices offline. The code and interface are MIT licensed. Test-only tools are Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0), and optional macOS fsevents (MIT). The site ships none of these libraries.

## Model

For n atoms of one element with k isotope types, enumerate all binomial(n+k−1,k−1) count vectors. Each probability is the multinomial coefficient times the product of the corresponding abundance powers. Independent elements combine by a Cartesian product. Positional permutations are pooled. The parser rejects unsupported expansions before allocating the spectrum. Mass differences use integer units of 1e−11 Da. The table precision and atom cap keep sums below the exact integer limit of binary64. Probabilities use log factorials, compensated summation and normalisation. Very small probabilities can underflow to zero even when the corresponding count vector is present.

Let m be the target mass. Following the half-height convention discussed in the [IUPAC resolving power entry](https://goldbook.iupac.org/terms/view/R05321), set FWHM = m/R and σ = FWHM / √(8 ln 2). Use this same σ for **every** line. The calculation is on the neutral mass axis. The user must not interpret it as an ion m/z prediction. All compositions are assumed equally detectable per molecule.

For target-relative positions x in σ units, competitor i has centre dᵢ and area pᵢ. Let Φ be the standard normal CDF and A(l,h) = Φ(h) − Φ(l). Minimise

    L(l,h) = Σ pᵢ A(l−dᵢ,h−dᵢ)

over −4 ≤ l < h ≤ 4. Recovery at shift δ equals A(l−δ,h−δ). Zero-shift target share is p₀ A(l,h) divided by p₀ A(l,h) + L. With ordinary gates the recovery constraint binds, so minimising L also maximises share. With drift protection, nominal recovery can differ between windows. The objective remains zero-shift leakage. It does not minimise worst-case leakage or maximise worst-case share.

## Search and numerical limits

For a fixed interval the recovered area falls as the peak moves away from its midpoint. Therefore the worst shift in [−D,D] is at an endpoint, where D is either zero or 3e−6 m/σ. If even [−4,4] fails, return no protected solution. The centred reference is the narrowest symmetric feasible interval.

On the half of the design space with midpoint ≤ 0 the binding shift is +D. Any wider than necessary interval can be shrunk about its midpoint without increasing leakage. For a left edge l between −4 and the centred left edge, choose the unique h such that A(l−D,h−D) equals the required recovery. The right edge increases with the left. Reflect all centres to solve the other half.

With u = Φ(l−D), the derivative of leakage with respect to u is g(h−D) − g(l−D), where

    g(x) = Σ pᵢ exp((dᵢ−D)x − (dᵢ−D)²/2).

This density ratio is convex as a sum of exponentials. Its secant slope is nondecreasing as both endpoints move right. The derivative therefore changes sign at most once from negative to positive. Test the ends and bisect the crossing on each side. Select the lowest leakage including the centred candidate. This argument needs the shared Gaussian width. It does not require the objective itself to be convex in u. Equal or isolated lines can give a nonunique optimum.

engine.mjs uses stable tail differences. The upper tail is tabulated at multiples of 1/16 using a central series and a continued fraction. Between anchors the density expansion is integrated through order 18 over at most 1/32. The error tolerances are empirical binary64 checks. Model gates omit competitor centres at least 16σ away, contributing below 1.8e−33 in aggregate to any allowed zero-shift interval. Competitor weights below 1e−27 can add at most 1.5e−22 more by the count cap. The drift stress table evaluates the shifted profiles separately, including distant peaks that move closer. These are absolute bounds, not guarantees of relative accuracy for vanishing leakage. Targets require probability ≥1e−10.

The solver uses O(N) memory for N count vectors, scans N lines and sorts K contributing lines in O(K log K). Reports retain the union of the 32 largest contributors in each comparison and separately sum the rest. Recomputing a report checks same-version consistency. It cannot prove that the original formula or settings were appropriate. The graph spans ±5σ and samples 601 positions. A separate display filter drops total peak amplitude below 1e−12 times target height and lines outside ±16σ. Integrals do not depend on graph samples.

## Results and failure cases

[Recorded measurements](results.json) use Linux x64, Node 24.22.3 and one JS thread. Each design reuses the same pattern, with six warm-up calls, 30 timed calls and rotating order. Pattern generation is timed separately. The optimised call also generates its comparison and contributor list.

| Example | R | Recovery floor | Centred share | Optimised share | Protected centred | Protected optimised |
|---|---:|---:|---:|---:|---:|---:|
| Caffeine, 15N | 30,000 | 80% | 46.12% | 64.49% | 45.34% | 56.94% |
| Sucrose, 18O | 120,000 | 85% | 89.69% | 93.78% | 85.60% | 86.10% |
| Copper sulfate, 34S | 60,000 | 75% | 30.74% | 49.61% | 28.67% | 35.53% |
| Sodium fluoride, light | 30,000 | 80% | 100% | 100% | 100% | 100% |

- The caffeine centred, optimised and protected calls took median 0.026, 0.076 and 0.118 ms. Optimisation cost more. The ordinary window lost 6.44 percentage points of recovery under +3 ppm. At R = 550,000, ±3 ppm protection for 80% is infeasible under the four-sigma cap.
- [Independent Python tests](tests/oracle.py), seed 518321, add atoms one at a time with integer mass keys. They recompute areas with erfc and scan then refine by golden-section search. For the protected case the reference varies the midpoint and finds a radius separately. All 47,019 configurations across 10 fixed and 240 generated cases matched. Maximum absolute ordinary leakage discrepancy from the separate optimum was 1.39e−16. Of 205 feasible protected cases, 149 improved leakage by more than 1e−12. All 45 infeasible cases agreed. Six damaged results were rejected. The JS suite separately mutates nine report fields.
- Synthetic expansion tests use fresh processes. C20H40N4O6 with 120,540 configurations took 389 ms to build a complete report at about 110 MiB peak RSS. Two intentionally dense stress formulas with 142,506 and 141,960 configurations took 877 and 1,429 ms. Their chemical plausibility is irrelevant to the expansion test. Hardware and load affect timings. These are measurements of computation, not field measurements of samples.
- An earlier dense report exceeded 60 MB and could not be imported. Bounded contributor summaries reduced it to 15,195 bytes. The test checks actual round trips. Fractional drift shifts are scenarios. No external compounds, noise, ionisation, saturation, varying widths or non-Gaussian tails enter these results.
- The browser regression suite uses Chromium 156 at 1280×940 and emulated 390×844. It exercises both languages, keyboard and touch, failures, guard restoration, probe movement, downloads, re-import, refresh, request scope and selected axe WCAG A/AA rules. Physical phones and screen readers remain untested.

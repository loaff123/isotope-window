# Isotope Window

[Explore isotope windows · 打开同位素积分窗口演示](https://loaff123.github.io/isotope-window/)

In the caffeine example, a centred window collects 80% of the target signal. Only **46.12%** of the signal inside it belongs to that target. Move the edges and the target share rises to **64.49%**, at the same recovery.

Isotope Window models one neutral formula at a time. Choose an isotope composition, a resolving power and a recovery requirement. It finds a contiguous integration interval that minimises interference from other compositions of that formula at zero mass shift. Compare the window with a centred one and see which neighbours still leak in.

## Run the example offline

Use Node 22.12 or newer. No packages are needed for the calculation.

```sh
node cli.mjs
node cli.mjs --json > caffeine.json
node cli.mjs --check caffeine.json
```

Expected output from the first command

```text
Caffeine   C8H10N4O2   one 15N   R = 30000
Neutral mass interval (Da) 195.06636491 195.07973483
Target recovery (%) 80
Centred / optimised share (%) 46.1206 64.4938
Shift (ppm) / optimised recovery (%)
-3 85.3907
0 80.0000
3 73.5575
```

## Read the plot

- The green curve is the target. The orange curve sums other compositions on the same density scale. The shaded band marks the integration interval. Tap the graph or use the slider and arrow keys to read a single mass. **Point share** measures the fraction at that position. **Target share** integrates across the whole band.
- Switch between **Centred** and **Optimised**. The comparison uses a common recovery requirement. A centred window is faster to compute and can be just as good when no neighbour competes.
- Select **Protect against ±3 ppm drift**. The window must now retain the requested fraction throughout that shift range. The example's zero-shift target share becomes 56.94%, with 85.39% recovery. The protected centred reference has 45.34% share. Zero-shift recoveries may differ. If the requirement cannot fit in ±4 standard deviations, the protection control is disabled and the ordinary design is shown.
- Export includes both designs, contributions, drift checks, input and current comparison mode. Import a report to recompute it or a model to start a new analysis. Files are processed locally. Reports include the formula.

To run the interactive version on your computer, use an empty preview directory and visit <http://127.0.0.1:8040/isotope-window/>.

```sh
mkdir preview
sh tests/static.sh preview/isotope-window
python3 -m http.server 8040 --bind 127.0.0.1 --directory preview
```

## Supply a model

Save the following as `sample.json` and run `node cli.mjs --input sample.json > report.json`. The same file works with the browser's Import button.

```json
{"formula":"C12H22O11","target":"18O","resolution":120000,"recovery":0.85}
```

- Element symbols are H C N O F Na Mg Al Si P S Cl K Ca Fe Cu Br I. Give each once with an optional positive integer count. No parentheses, charge, enrichment or adduct syntax. Maximum 200 atoms and 150,000 distinct count patterns.
- Unlisted atoms take the **lightest listed isotope**. Use `light` for no substitutions. In caffeine, `13C:2 15N` means two carbon-13 atoms and one nitrogen-15 atom. Follow formula order, then increasing isotope mass number. The target selector lists compositions with probability at least 1e−10. Large lists have a filter. M+k denotes the nominal mass-number increase from the lightest configuration.
- Resolving power is an integer from 500 to 5,000,000. Recovery is a fraction from 0.50 to 0.99. Files must be at most 8 MiB. Report checks establish computational consistency for the same version. Confirm the inputs separately.

## Reproduce the tests

```sh
sh tests/run.sh
npm ci --ignore-scripts
BROWSER_TESTS=1 sh tests/run.sh
```

The first line uses Node and Python 3.10+ with the standard library. Override PYTHON if needed. The optional browser suite uses Playwright, axe-core and installed Chromium. Set CHROMIUM if the executable is outside /usr/bin/chromium. Set CAPTURE to an existing directory for screenshots and sample downloads. See [release gates](ACCEPTANCE.md), [technical report](REPORT.md) and [measurements](results.json).

**Scope.** These are simulations on neutral masses. They assume representative isotope abundances, independent atoms and Gaussian peaks with a common width. Real ion masses, background compounds, instrument response and calibration dynamics require their own models. Target share is a calculated signal fraction, not chemical purity. The solver and data are described in [REPORT.md](REPORT.md). Software is MIT licensed.

## 简体中文

咖啡因示例选择含一个氮-15、其余原子均为最轻同位素的构型。在分辨本领 30,000、回收率 80% 时，居中窗口中目标信号占 46.12%。调整窗口两端后，目标占比升至 64.49%。

**离线使用**。使用 Node 22.12 或更新版本运行 `node cli.mjs`。用 `node cli.mjs --json > caffeine.json` 保存输入和结果，再用 `node cli.mjs --check caffeine.json` 复算。上方蔗糖示例可另存为 sample.json，执行 `node cli.mjs --input sample.json > report.json`。核心测试命令为 `sh tests/run.sh`，需要 Python 3.10 或更新版本，无第三方 Python 依赖。

**读图与偏移**。绿色曲线是目标信号，橙色曲线是其他构型的总和。点按谱图或用滑块和方向键查看单点占比。下方的目标占比按整个窗口积分。将所有峰同时偏移 +3 ppm 后，原优化窗的回收率降到 73.56%。打开漂移保护后，在 ±3 ppm 内均可保留至少 80% 的目标信号，代价是零偏移占比降至 56.94%。若 ±4σ 范围内无解，界面会禁用保护并显示普通方案。

**输入**。每种元素只写一次，不支持括号、电荷或加合物。最多 200 个原子、150,000 个构型。未指定的原子均取最轻同位素。例如 `13C:2 15N` 表示两个碳-13 和一个氮-15，顺序与分子式一致。可直接导入模型或导出的报告。文件在浏览器内处理，报告包含分子式。

**适用边界**。工具按天然同位素丰度与等宽高斯峰计算中性质量分布。未考虑离子化、其他化合物、噪声或实际仪器响应。计算得到的信号占比不能用作样品纯度或仪器实测结果。软件采用 MIT 许可。

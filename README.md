# ConicSpan

[Open ConicSpan · 在线体验](https://loaff123.github.io/conicspan/)

A three-sheet atlas spanning 43.70° S to 9.86° S can keep the worst local scale error to **2,414.50 ppm**. Equal latitude widths with the sixths rule give **2,765.96 ppm**. Both designs use the same ellipsoid and the same number of separate grids.

ConicSpan chooses latitude boundaries and two standard parallels per sheet for the Lambert conformal conic projection. Use it to explore the cost of fixing a seam or dropping a sheet. The optimisation covers every latitude in each band. Sampling is only for drawing the graph.

## Try it

Run `node cli.mjs` with Node 24.2+ or 22.18+ LTS on the 22 line. The example is offline and has no package dependencies. To explore the web UI locally, run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and visit [localhost](http://127.0.0.1:8000/).

1. Start with Australia. The latitude bounds, reference parallels, central meridian and ellipsoid come from [EPSG 3112](https://epsg.io/3112). Three sheets are a design choice. Toggle **Single reference** to inspect the existing parallel pair over the full interval.
2. Choose a row in **How many bands?**. Move the latitude slider with arrow keys. At a boundary each grid has its own scale and the probe shows the southern value.
3. Switch to **Islands** to limit the possible seams. Delete the list for free placement. Open any band for a PROJ definition. Save JSON to retain the complete inputs, comparison, results and frontier.

For a reproducible file workflow, copy or edit [australia.json](australia.json).

```sh
node cli.mjs australia.json > report.json
node cli.mjs --verify report.json
node -p 'require("./report.json").optimal.zones.map(z=>z.north.toFixed(6))'
# [ '-32.427859', '-21.146927', '-9.860000' ]
```

Use signed decimal degrees, negative south and west. Supply exactly these fields.

| Field | Range or meaning |
|---|---|
| south, north | Increasing, one hemisphere, absolute latitude 1°–80°, span at least 1° |
| lon | Central meridian from −180° to 180°. Changing it affects coordinates, not scale |
| ellipsoid | GRS80 or WGS84 |
| bands | Integer 1–8 |
| seams | null for free choice, or up to 300 increasing interior candidates at least 0.1° apart including gaps to edges. Provide at least bands − 1 candidates. An empty list permits one band |
| reference | Two increasing parallels at least 0.1° apart in the same hemisphere and absolute range. They can be outside the map |

`node cli.mjs --batch` accepts an array of inputs on stdin. Verification replays the embedded input. A modified report can be valid if fully recomputed. See [the technical report](REPORT.md) for tolerances, tests and limitations.

**Use separate grids.** These are designs for individual sheets. Their coordinates do not join across seams. The reference reproduces the scale profile only. All output strings use a local midpoint origin, zero offsets and the selected ellipsoid. They carry no datum transformation or official CRS identifier. Scale is infinitesimal on the ellipsoid. Terrain elevation, area error, long line corrections, printing, the actual coastline and cartographic suitability are outside the objective.

## Reproduce

```sh
ORACLE=0 sh tests/run.sh                 # offline Node checks only
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

Tested with Python 3.12, Node 24 and Chromium on Linux. Set CHROMIUM to your executable if it differs from /usr/bin/chromium. Browser tests serve the actual /conicspan/ path on loopback. Output goes to dist/. [Gates](ACCEPTANCE.md) · [Measurements](evidence/) · [MIT licence](LICENSE).

## 简体中文

在南纬 43.70° 到 9.86° 的范围内制作三幅独立地图，按纬度等分并用六分法选标准纬线，最大局部比例尺误差为 2,765.96 ppm。ConicSpan 同时优化分界和标准纬线，可降至 **2,414.50 ppm**。算法检查每个分带的连续极值，绘图才用采样点。

运行 `node cli.mjs` 即可离线计算。也可按上面的命令启动静态网页，点击「简体中文」。默认案例使用 EPSG 3112 的纬度范围、椭球、中央经线和参考纬线，三幅图为设计假设。选择分带数，拖动滑块查看各纬度的误差。正值代表放大，1 ppm 对应每公里 1 毫米。切换至「群岛」体验分界受限的情形。展开分带可查看 PROJ 参数，保存 JSON 后用 `node cli.mjs --verify report.json` 复核。完整实验按上文 Reproduce 运行。

输入采用十进制度，南纬和西经为负。南北界在同一半球，纬度绝对值 1° 至 80°，跨度至少 1°。中央经线为 −180° 至 180°，椭球选 GRS80 或 WGS84。分带数 1 至 8。分界留空为自由选取，或按从南到北提供最多 300 个候选纬度，连同边界的相邻间隔至少 0.1°。两条参考纬线同样按南北排序，在同一半球，相隔至少 0.1°。

**每幅地图使用独立坐标网，跨界坐标不能直接拼接。** 导出的投影采用各带中纬度为原点，不含官方坐标系代码或基准转换。参考方案只复现比例尺曲线。此处计算椭球面上的局部线性比例尺，未计入高程、长距离、面积、印刷或海岸线等因素。详见[技术报告](REPORT.md)及[测试记录](evidence/)。

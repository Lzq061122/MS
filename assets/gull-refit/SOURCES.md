# 砾鸥第三版外装

A 是本项目原创的勤务装甲。B 使用原创舱罩、骨盆、收拢鞋和双背驱，以 RONIN/04 的胸侧及四肢外甲作为备选。两种模型都保留砾鸥原有的物理骨架、机顶主光学、实际枪口、喷口、细部关节和拆甲节点。游戏默认装入 A。B 供同一骨架上对照，负责人决定最终造型。

| 文件 | 内容与来源 |
|---|---|
| Gull-A.blend、Gull-B.blend | 实际装配姿态、独立可编辑的外甲、嵌入的贴图 |
| Gull-A.glb、Gull-B.glb | 逐件以关节局部坐标导出的游戏外装，节点名即适配索引 |
| finish.png、normal.png、orm.png | 项目原创的颜色、表面法线及遮蔽/粗糙度/金属度图集，用 16 块绘制区域区分材料和检修面 |
| mounts.json、clearance.json | 带步枪时各装甲的安装变换，以及要预留的舱内空间和排气通道 |
| B 的外甲及底图 | Ramon Linares，RONIN/04，随原作者项目以 CC0-1.0 发布。取其机械装甲，保留原 UV、法线和材质通道，重涂红色漆、重新分件与配合，切出砾鸥所需的开口。作者原文件 SHA256 `c73ba62bb8f6f2398f57085f211f01a4f150ff872e203dec2360ce2285d13cbc`。[固定版本模型](https://github.com/RamonLinares/atlas-09/blob/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/public/models/ronin-04.glb) · [作者的模型许可](https://github.com/RamonLinares/atlas-09/blob/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/ASSET-LICENSE.md) |

在仓库根目录执行以下命令。Python 绘图需要 Pillow 与 NumPy。B 的最后一个参数是上表的原作者 GLB 路径。

```text
python tools/paint-gull-atlas.py
blender -b -P tools/model-gull-refit.py -- A
blender -b -P tools/model-gull-refit.py -- B ronin-04.glb
node tools/check-installed-gull.mjs assets/gull-refit/Gull-A.glb
node tools/build-godot.mjs
```

`tools/fit-gull-skin.mjs` 将导出物替换到引擎中的同名外壳。独立候选的比较沿用相同武器和灯光。使用现成素材的 B 比 A 多一道原模型拆件与配准工作，B 的骨架、武器与原作者的战斗动画均不参与运行。

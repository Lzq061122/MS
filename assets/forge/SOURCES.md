# ATLAS / 09 与 AETHER / 02 的来源

Ramon Linares 制作了两台机体的原始模型、贴图和绑定。作者以 CC0 1.0 发布角色资产，许可游戏内使用、修改和再分发。下载位置固定在提交 `1b8fb9d54160215c071c5a29a49b1c36dc01f0df`。[作者声明](https://github.com/RamonLinares/atlas-09/blob/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/ASSET-LICENSE.md) · [完整许可](CC0-1.0.txt)

| 原文件 | SHA-256 |
|---|---|
| [atlas-09.glb](https://raw.githubusercontent.com/RamonLinares/atlas-09/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/public/models/atlas-09.glb) | e9e5ec9ffe17fa447992ce0a50f87a5023e6bb8e12bff554c23c130149cedb47 |
| [aether-02.glb](https://raw.githubusercontent.com/RamonLinares/atlas-09/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/public/models/aether-02.glb) | ed91ecddff69d3de088e475dcf529a5ab410d04b5c61ddb394ed29f482e8ce41 |

日常构建直接读取本目录的纹理与 `src/generated/forge-*.json`。要从头制作，将两份原 GLB 下载至同一目录，安装 Python 的 numpy、scipy 和 Pillow，运行 `python tools/prepare-forge-frame.py <目录>`，再运行 `node tools/build-godot.mjs`。角色的刚性装甲按驱动关节分组，保留了 UV、颜色、法线、发光及表面反射贴图。游戏使用自己的姿态、喷口、腕部发射位置和命中逻辑。
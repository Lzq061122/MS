# 砾鸥手持武器美术来源

| 资产 | 来源与制作方式 |
| --- | --- |
| `service-weapons.blend` | 本项目原创的两件虚构训练装备。步枪机匣、发射端、肩托、筒体、装载门和后部承托由 [Blender 建模脚本](../../tools/author-gull-weapons.py) 构建。打开 Blender 后用 Rifle 与 Launcher 视图层分别查看。 |
| 步枪下方活动能源盒 | 复用[项目原光束步枪](../Blender资产/武装与挂架/光束步枪.glb)的匣体表面，重新展开贴图。相同几何同时确定近胸净空和真实敌方光束接触。[原资产索引](../Blender资产/资产索引.md) |
| `color.png` | 本项目绘制的八组表面色块、局部维护标记和设备编号。小铭牌的英文由 Pillow 在制作机上使用 Consolas 普通与粗体栅格化。交付品包含已绘制的像素，字体文件留在制作机上。 |
| `orm.png`、`normal.png` | 项目脚本按维护接缝、橡胶纹、金属表面和锁扣的位置生成。绿通道是粗糙度，蓝通道是金属度，红通道是局部遮蔽。三张图共用一套 UV。[贴图生成脚本](../../tools/paint-gull-weapons.py) |
| 运行时武器与握把 | [刚性网格库](../../src/generated/gullWeaponSkin.js)从 Blender 模型生成。[武器工厂](../../src/weaponModels.js)连接真实发射口、旋转能源匣和装载门。[机械手组件](../../src/mechanicalHand.js)保留握持接触面并使用新的橡胶纹理。 |

在仓库根目录运行 `python tools/paint-gull-weapons.py`、`blender -b -P tools/author-gull-weapons.py`，再运行 `node tools/build-godot.mjs --prepare`。维护牌的字体可用性会影响重新绘制的字形；游戏直接使用随项目提供的贴图。

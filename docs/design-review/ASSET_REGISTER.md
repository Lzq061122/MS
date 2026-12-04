# DEV-001 机体资产登记

**本次选型**。折肩已实际使用 ATLAS / 09 的装甲与承力结构，岸雀已使用 AETHER / 02，并加了识别用双侧传感杆。两机的贴图、加工后的关节分件及重建工具可以随公开源码分发。鳌盖沿用横宽低矮的舰载设备外形，本轮只重做上面板和散热结构。砾鸥走自有模型局部改型，保留已验证的持械与整备动作。[同机位证据](dev-001/A/README.md)

| 路线与候选 | 实际检查 | 适配代价与采用情况 |
|---|---|---|
| 现有砾鸥 B 类局部改型 | 游戏中的近战配装原导出 250,011 三角形，自有分件、关节、武器挂点与喷口 | 成本低，重做肩匣、色带和肘轴装配。头胸比例、手掌和足掌仍需专门建模 |
| ATLAS / 09，Ramon Linares | 原 GLB 26,519 三角形、18 骨、10 段动作、两组 UV。地图层为 Atlas_Emission 2048、Atlas_Normal 1024、Atlas_BaseColor 2048、Atlas_ORM 1024 像素边长 | 中等。按刚性装甲分片，为 13.807 米模型安装真实腕口、胸部检修盖及喷口。已经在 Godot 交战，通过部位命中、脱甲与失能实测；换体也改变了遮挡几何 |
| AETHER / 02，同作者 | 原 GLB 24,310 三角形、18 骨、11 段动作、两组 UV。地图层为 Aether_Emission 2048、Aether_Normal 1024、Aether_BaseColor 2048、Aether_ORM 1024 像素边长 | 中等。缩放至 11 米并安装双测绘臂和推进匣。在游戏内替换原岸雀，角色仍承担跟随、搜索和掩护；上游的地面动作未直接播放 |
| SCORPIO / 05，同作者 | 原 GLB 30,445 三角形、30 骨、6 段动作。Blender 可导入，原文件内可见 UV/材质/嵌入图像 | 高。脚部占地、关节拓扑与鳌盖并不相称。保留为候选，仅发表结构数据 |
| [ORION M-18](https://www.fab.com/listings/8740c249-66f5-4c18-9d1a-d4e382603fa8)，Skyline Digital | 卖家描述 18.14 米、86,890 三角、460 网格、44 骨、17 套材质、20 段动作，列出 Blender、GLB 和 FBX。UV、贴图分辨率、LOD 与游戏中表现未经实测 | 预计高。卖家称原创。未购买，未取得单独的公开源模型授权。Fab 标准许可允许在合规产品里使用与修改，单独公开再分发模型受限。没有纳入包。[Fab 条款](https://www.fab.com/eula) |

通过真实 GLB 的 UV、法线、材质槽、颜色/发光/法线与表面贴图核查原资产。登记中的骨数和动作数属于原始模型；入战版本由现有控制器驱动，使用相同网格参与部件检测。原始 GLB 没有验证过手工多级细节模型。此处的近、中、远图使用同一导出模型，不能据此宣称已经制作远距专用模型。作者说明原角色经 Tripo 重建、拓扑处理与 Blender 整备；上游 CC0 1.0 覆盖角色及相关纹理的修改、游戏使用与再分发。[作者声明](https://github.com/RamonLinares/atlas-09/blob/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/ASSET-LICENSE.md) · [制作说明](https://github.com/RamonLinares/atlas-09/blob/1b8fb9d54160215c071c5a29a49b1c36dc01f0df/README.md) · [Blender 导入记录](dev-001/A/blender-import.json)

### 高达同人候选

| 候选 | 页面作者 | 页面提供的技术信息 | 权利核查与处理 |
|---|---|---|---|
| [Zaku II (rigged)](https://sketchfab.com/3d-models/zaku-ii-rigged-274590bb7d6541f08e4f9f7e440da596) | Ryanwill679/TrashCG | 页面 100,707 面，0 动作 | CC BY 4.0。底层高达角色的修改、游戏使用和源文件再分发授权均未取得，只比较公开页面 |
| [MS-05 Zaku I](https://sketchfab.com/3d-models/ms-05-zaku-i-59ce6dd6812d4688983a7fdb1bdee226) | JUSTGAME | 页面 2,335 面，0 动作 | CC BY 4.0。底层高达角色的修改、游戏使用和源文件再分发授权均未取得，只比较公开页面 |
| [RX-79[G] Gundam Ground Type](https://sketchfab.com/3d-models/rx-79g-gundam-ground-type-9388c47e10a947fba12d6a9412a28734) | Ryanwill679/TrashCG | 页面 25,158 面，4 动作 | CC BY 4.0。底层高达角色的修改、游戏使用和源文件再分发授权均未取得，只比较公开页面 |
| [Rx-93 Nu Gundam](https://sketchfab.com/3d-models/rx-93-nu-gundam-85c329a2565043c58999afd43506c9a9) | Ryanwill679/TrashCG | 页面 115,814 面，2 动作 | CC BY 4.0。底层高达角色的修改、游戏使用和源文件再分发授权均未取得，只比较公开页面 |

这四项均未导入，分件、骨架层级、UV、PBR 材质、贴图尺寸、LOD 和实际握持关系未验证，适配成本也无法可靠估计。上表的面数是平台计数。文件页的 CC BY 4.0 只覆盖上传者有权授予的作品权益。[四项平台记录](dev-001/A/sketchfab-catalog.json)

**制作判断**。ATLAS 的紧凑重装外形在接近距离就能读出双肩、前臂和胸框。当前纹理中的高频磨损对远景识别帮忙有限，胸口高亮还会与弱点提示竞争。AETHER 的窄身和传感杆可作友机轮廓锚点，白色细腿在明亮背景上需要进一步改善分离度。建议围绕这两台做下一步人工模型优化，具体造型留待负责人审图。


## 第二版实际投入使用的资产

沿用首版已登记的 ATLAS / 09、AETHER / 02 与原有砾鸥。三机的功能外盖、识别涂装与检修标识由本项目制作。机库的压力舱肋、检修走道、升降设备、供气车和反射环境均为本项目建模或绘制；通风循环由已登记的 CC0 素材加工。包含贴图、几何、导出脚本与对应的平板、工位、机体及场景运行实现。[模型与面板来源](https://github.com/Lzq061122/MS/blob/fd99753a960d37ef9dddafed36482bbe8315cb3a/assets/fleet/SOURCES.md) · [音频来源](https://github.com/Lzq061122/MS/blob/fd99753a960d37ef9dddafed36482bbe8315cb3a/assets/audio/SOURCES.md) · [机库资产源](https://github.com/Lzq061122/MS/blob/fd99753a960d37ef9dddafed36482bbe8315cb3a/tools/model-service-berth.py) · [三版模型统计](dev-001-v2/fleet/geometry.json)

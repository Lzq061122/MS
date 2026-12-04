# 砾鸥手持装备与战斗反馈

比较时先看游戏内的驾驶录像，再放大[武器检视图](inspection/)。检视使用 Godot 导入后的装备、握持机构和材质，另设了观察相机与中性布光。

## 先看发行包实机

[最终 Windows 试玩包的筒弹战斗录像](release-build/rocket-tactical/live.mp4)使用包内 Godot、Node、飞控和模型。6.59 秒共取得 497 个 1440 × 900 的显示缓冲；合并连续相同画面后，451 帧进入视频，平均每秒 68.25 张变化画面。枪口至敌方表面实际距离为 79.73 米。该枚弹在第 301、302、320、384、398 帧分别处于发射前、出膛、飞行、接触和余效阶段，逐帧 PNG 像素摘要均不同。[五个时刻及事件](release-build/rocket-tactical/timeline.json) · [最终包模型、可执行文件和声音 SHA-256](release-build/source.json) · [后台采集检查](release-build/background-capture.json)

[出膛前](release-build/rocket-tactical/01-before.png) · [出膛](release-build/rocket-tactical/02-exit.png) · [飞行](release-build/rocket-tactical/03-flight.png) · [命中](release-build/rocket-tactical/04-contact.png) · [余效](release-build/rocket-tactical/05-after.png)

同一发行包还提供[步枪实际握持](inspection/rifle-in-hands.png)、[筒形武器实际握持](inspection/bazooka-in-hands.png)和[更多装备近景](inspection/)。检视镜头逐片读取实际可见网格的世界变换，当时两种装备均已完成副手支撑。

两组胸甲近景使用独立观察相机与相同的近距离检查灯。先从真实命中事件取得表面的局部位置，再重放同一输入，拍摄命中前、接触时和停火后的原生画面。最后一张图经过 1.70 秒实际模拟，光束已结束。双方各脱落一片装甲、保留一处烧蚀。近景仍能看出伤痕的平面轮廓，玩家胸前的残痕一部分会被更外侧的装甲遮住。[折肩命中前](damage-detail/enemy-before.png) · [折肩冷却后](damage-detail/enemy-cooled.png) · [砾鸥命中前](damage-detail/player-before.png) · [砾鸥冷却后](damage-detail/player-cooled.png) · [诊断时序](damage-detail/detail.json)

下列七段工况保留了 15:16 取证时的机体外壳。发行包此后调整了四处喷口周边及舱体内侧的装甲净空。比对显示有八个机体网格的位置数据变动，武器网格、三张武器图集和音效相同。[原取证文件摘要](runtime-files.json)

## 15:16 版实机视频

| 工况 | 真实时长 | 采得画面 | 合并相邻同帧后每秒变化画面 | 查看 |
| --- | --- | --- | --- | --- |
| 远战术机位，筒弹命中敌机 | 6.58 秒 | 496 | 69.30 | [正常速度有声录像](rocket-tactical/live.mp4) · [时序](rocket-tactical/timeline.json) |
| 独立侧向观察，相同武器和模拟时钟 | 6.66 秒 | 501 | 55.08 | [正常速度有声录像](rocket-side/live.mp4) · [时序](rocket-side/timeline.json) |
| 近肩，推进接敌、命中敌机及环境实物 | 4.81 秒 | 363 | 47.81 | [正常速度有声录像](rifle-near-shoulder/live.mp4) · [时序](rifle-near-shoulder/timeline.json) |
| 驾驶舱，步枪接敌 | 4.81 秒 | 362 | 47.62 | [正常速度有声录像](rifle-cockpit/live.mp4) · [时序](rifle-cockpit/timeline.json) |
| 断桥近肩，胸甲受损、冷却及失能 | 8.05 秒 | 596 | 53.51 | [正常速度有声录像](reef-shoulder/live.mp4) · [时序](reef-shoulder/timeline.json) |
| 断桥待机，自机胸甲受击并留下痕迹 | 9.68 秒 | 727 | 20.25 | [正常速度有声录像](reef-player/live.mp4) · [时序](reef-player/timeline.json) |

主要筒弹序列在游戏时刻 4.01667、4.05、4.28333、5.14167、5.325 秒取样。飞行帧时已离开发射口 18.57 米。接触时距发射点 79.73 米，距远战术相机 125.91 米。该段单帧最大捕获间隔 22.43 毫秒。断桥敌方失能段包含一次 146.95 毫秒的捕获间隔；本表仅描述取证录像，机器帧率见单独性能结果。

[发射前](rocket-tactical/01-before.png) · [出膛](rocket-tactical/02-exit.png) · [飞行](rocket-tactical/03-flight.png) · [接触](rocket-tactical/04-contact.png) · [余效](rocket-tactical/05-after.png)

真实近肩开火时目标约 24.06 米，驾驶舱步枪命中时目标约 61.56 米。近肩后续光束实际击中环境。另一次断桥定向射空只出现发射事件，可作为单独的射空对照。[断桥射空实录](reef-cover-cockpit/live.mp4) · [事件时序](reef-cover-cockpit/timeline.json)。各段原声均取自游戏主混音，在隔离桌面用静音输出设备记录，音频采样率为 44.1 kHz。记录器观察到的输入桌面始终未变化。[后台运行检查](background-capture.json)

## 玩家能看到的变化

- 步枪的双侧护壳沿机匣收窄，发射端有可从侧前方观察的贯通开口。肩托包含承托叉和缓冲安装座。两只能源匣仍在原更换机构上实际升降、旋出、复位。
- 筒形武器可从前端深口、长后筒及独立肩托辨认。使用最后一发后，两侧装载门随已有的补弹过程打开。补弹完成时，舱门关闭，弹数恢复。左右手仍握在模拟用的同一对实体握把上。
- 光束的内芯与外缘共用实际射线长度。筒弹离膛后显示随弹体移动的尾焰，接触脉冲发生在真实表面命中位置。己方发射及可观测的筒弹接触使用不同的声音，可在设置的“武器与命中”分组中调节。
- 装甲表面受到有效损伤后会留下烧蚀边缘。检修盖若能与命中部位对应，会从原位置脱落。残余痕迹跟随机体或所击中的关节。演习结束时，正常流程会进入战报。

## 美术与接触约束

[网格及材质检查](mesh-and-texture.json)记录了导入游戏的实际数据。步枪外壳 11,580 个三角面，筒形武器 18,396 个三角面，两件装备各 30 个网格图元。此处统计独立 Blender 武器，额外的手部、肩部安装座和游戏内可动换匣机构单独装配。两种武器共用一套 1024 × 512 颜色、表面法线及材质贴图，后者的不同色彩通道分别存储粗糙度和金属度。

可编辑源文件位于开发分支的 `assets/gull-weapons/service-weapons.blend`。Blender 中可通过 Rifle 与 Launcher 两个视图层单独查看。重建脚本是 `tools/paint-gull-weapons.py` 和 `tools/author-gull-weapons.py`。武器工厂在 `src/weaponModels.js`，握持与装填在 `src/armamentArt.js`、`src/mechanicalHand.js` 和 `src/armament.js`。发射、飞行和命中事件来自 `src/range.js`，Godot 的表现代码在 `godot/render_rig.gd`、`godot/combat_effects.gd`、`godot/game.gd`。全部新外壳和纹理由本项目制作，近胸能源盒保留了原有几何表面。

断桥发现并修过一次与美术形状直接有关的回归。新匣体原先挡住了相同输入下第 15.65 秒的敌方光束，发射方向与此前相同。恢复旧匣体的接触净空后，两种原地打法都在 15.65 秒落败，横移打法在 5.10 秒获胜。[断桥对照](bridge-clearance.json) · [握持、枪线、装填与浮游回归](weapons-logic.log) · [四种视角下逐发枪线及脱甲结果](native-check.json) · [采证所用模型、纹理与声音的文件摘要](runtime-files.json)

## 录像核查方式

每段视频使用 Godot 正常物理时钟运行，由脚本触发相同的键鼠处理入口。使用游戏自身混音。画面采集于每次渲染完成后，保留实际采样时间；编码时合并相邻完全相同的画面，保留实际间隔。每段的 `timeline.json` 含采集图像序号、微秒级墙钟时间、游戏时刻、当前视角、真实事件、视频对应的源帧号以及逐张原生 PNG 的 SHA-256 摘要。

筒弹的五个时刻以同一枚弹的标识关联。出膛前取上一幅，出膛取发射事件所在画面，飞行要求弹体已离枪口至少 17 米，接触要求同一枚弹真正碰到敌机，余效取接触后至少 0.16 秒。脚本校验每一幅的像素摘要和时序。正常驾驶与另设侧向相机的观察记录分别标出。

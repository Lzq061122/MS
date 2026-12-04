# 第三版整备舱、驾驶工位与渲染实测

建议在这次试玩中沿用 Compatibility。两种后端均能呈现同一次交战，修正后的 Forward+ 已能正确显示头部光学影像。当前三组固定画面中 Forward+ 的 Godot 显存统计较高，呈现节奏相近。玩家仍通过原来的机库、全景舱和近肩视角游玩。

## Windows 试玩包

源码 `cc1b5e7a93531191af4e7b13c81e9f024231e1f4`。对下载物等价的独立解压目录进行无缓存首次导入，再分别从原装 `Play.cmd` 登录机库、进入全景舱并检查真实 worker、双手和三块仪表。两次均使用随包发布的 Godot、Node、隔离 Windows 桌面以及 Dummy 音频，操作期间没有切换用户输入桌面。最后一组双渲染器完整对照片直接取自这个包，10 个相关文件与 ZIP 内对应条目的 SHA-256 全部相同。[文件与 ZIP 校验](package/assets.json) · [OpenGL 启动结果](package/package-gl_compatibility.json) · [Vulkan 启动结果](package/package-forward_plus.json) · [OpenGL 发航原帧](package/package-gl_compatibility.png) · [Vulkan 发航原帧](package/package-forward_plus.png)

## 同一场景的两个渲染器

| 原生画面 | Compatibility（OpenGL） | Forward+（Vulkan） |
| --- | --- | --- |
| 机库和平板 | [全幅](renderer/gl_compatibility-hangar.png) | [全幅](renderer/forward_plus-hangar.png) |
| 头部外景进入全景舱 | [驾驶员视图](renderer/gl_compatibility-pilot.png) · [光学源图](renderer/gl_compatibility-optics-feed.png) | [驾驶员视图](renderer/forward_plus-pilot.png) · [光学源图](renderer/forward_plus-optics-feed.png) |
| 近肩 | [全幅](renderer/gl_compatibility-shoulder.png) | [全幅](renderer/forward_plus-shoulder.png) |
| 游戏时间 2.10 秒的真实开火事件 | [全幅](renderer/gl_compatibility-discharge.png) | [全幅](renderer/forward_plus-discharge.png) |
| 大字 / 67% 三维分辨率 | [原生](renderer/gl_compatibility-large.png) · [67%](renderer/gl_compatibility-large-67.png) | [原生](renderer/forward_plus-large.png) · [67%](renderer/forward_plus-large-67.png) |

同一台 RTX 5070 Ti、Windows、1440×900，相同视场、线性色调映射与 1.0 曝光，机库采 2 次多重采样抗锯齿，主视口和头部光学采 4 次，真实 Node 游戏逻辑固定 50 毫秒步长，分别在 1.10 秒驾驶舱和 2.05 秒近肩观察。灯光与环境反射使用同一布置。渲染器、相机变换、抗锯齿档位、原始计时和开火事件在 [OpenGL 原始数据](renderer/gl_compatibility.json) 与 [Vulkan 原始数据](renderer/forward_plus.json)。

- 在线性光照的 Forward+ 中，旧环幕会把已编码的画面再次提亮。通过源纹理的颜色空间标记修正后，取全景舱正中央同一区域（x=440–979、y=210–529），Forward+ 玩家画面 RGB 均值 21, 25, 31，独立光学画面 21, 25, 30，黑色太空、灰蓝装甲和发射瞬光均能读出。原始纹理与最终视图都保存在上表。
- 实体平板和驾驶屏保留各自二维绘制。显示处理独立于武器事件。实际机库使用有阴影的斜向顶光、定向机体工作灯、HDR 环境反射、接缝顶点遮蔽和新增的局部维修灯。收紧主光阴影偏置，脚底和甲板相接处更集中。沿承力板的接缝和紧固点使用屏幕像素宽度抑制远处闪烁。照明与表面参数优先保障原有冷灰蓝结构、检修黄和暖白指引。
- 短时光效取自同一 worker 出膛事件。多视口工作量按 Godot 渲染计时记录，稳态统计每种场景 12 帧预热、32 帧采样。以下数值是稳态静态画面的引擎统计，首飞和持续交战使用另行采集的 PresentMon 数据。

| 场景 | 后端 | 全帧绘制调用 | 引擎显存 MiB | 相邻绘制中位毫秒 | 主视口 GPU 毫秒 | 机库/光学子视口 GPU 毫秒 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 机库 | Compatibility | 1645 | 251 | 6.25 | 0.07 | 0.53 |
| 机库 | Forward+ | 1473 | 551 | 6.26 | 0.08 | 0.64 |
| 第一人称 | Compatibility | 1089 | 400 | 6.25 | 0.22 | 0.61 |
| 第一人称 | Forward+ | 1080 | 761 | 6.23 | 0.26 | 0.38 |
| 近肩 | Compatibility | 2439 | 409 | 6.25 | 0.46 | — |
| 近肩 | Forward+ | 2405 | 769 | 6.24 | 0.40 | — |

## 原有机库和断环勤务区

机库仍使用贯通舰内整备布局。对七组已有结构材质分别处理涂层、接缝和压铆痕，保留作者烘入的环境遮蔽。下面两帧固定同一机位、姿态和光照，第一帧在诊断中恢复原 GLB 表面。近景维修员以固定双脚支撑，手腕驱动工具对向真实维修联接件，再松开回到待命，主菜单始终可操作。[旧照明和原始材质](hangar/old-finish-old-light.png) · [只改照明](hangar/original-surfaces.png) · [只改材质](hangar/new-finish-old-light.png) · [照明材质均改](hangar/refinished.png) · [维修实录](hangar/service-cycle.mp4) · [动作数据](hangar/maintenance.json)

断环沿用原交战地图，只改既有转运区板面，远处构形不变；在接近工作面时可以看见按实际米制间距分布的锁扣、装甲缝与边缘漫反射差异。[断桥](reef/current-reef-bridge.png) · [转运设施](reef/current-reef-ferry.png) · [检修联接侧](reef/current-reef-service-lock.png)

## 真实侧视的遮挡源

观察真实机体左右各约 90°时，以每侧 20 条视线请求三角面最先相交的可见物体。旧版 26 条采样首先碰到眼前 12.7–14.0 厘米处的头盔通信耳罩。修后这 40 条中仍先碰到同距离耳罩的有 0 条。头盔现随眼位方向转动，外部模型保留耳罩、侧架、座椅和显示架；上框两端的紧凑指示器接实际显示供电和推进器健康状态。[原始射线](cabin/before-raycast.json) · [复测](cabin/after-raycast.json)

沿用第二版相同机位和品红像素计数。下表只统计可看到外景的面积。下视仍主要用于看舱内控制器，侧面仍保留结构遮挡。

| 视角 | 第二版 | 第三版 | 变化（百分点） |
| --- | ---: | ---: | ---: |
| [正前](cabin/current-front.png) | 70.16% | 69.70% | -0.46 |
| [左](cabin/current-left.png) | 49.97% | 59.73% | +9.76 |
| [右](cabin/current-right.png) | 49.88% | 59.65% | +9.77 |
| [上](cabin/current-up.png) | 96.71% | 96.28% | -0.43 |
| [下](cabin/current-down.png) | 0.43% | 0.43% | +0.00 |
| [读火控](cabin/current-panel.png) | 52.78% | 52.96% | +0.18 |

对应遮罩数据与原图均在 [cabin](cabin/)。环幕光学源使用原头顶主监视器模拟路径。

## 手套、触键与读数

左右手分别是一层连通的原创手套网格，每手 8,794 顶点、17,584 个三角面。掌背、指蹼和指根连续，指端独立跟随手指。手背编织层、掌面抓握层和袖口收束层按表面位置划分。原握把、按键、固定骨长和装备动作继续工作。自动按通信键时放松食指、移到控制台外侧再压键，遇开火输入即收手。修正了 worker 没有发送新指姿时先前张指停留的问题。[实机动作，20 个独立采样/秒](crew/pressure-glove-operation.mp4) · [握杆](crew/grip.png) · [通信按键](crew/press.png) · [开火中断](crew/interrupt.png) · [归位](crew/recovered.png)

| 实机几何量 | 第三版 |
| --- | ---: |
| 正常握持时手套顶点距杆壳近似曲面 | 0.81 毫米 |
| 按键时手套顶点距键帽操作面中心 | 0.33 毫米 |
| 压键时手与杆壳分离 | 21.6 毫米 |
| 中断并归位后距杆壳近似曲面 | 0.81 毫米 |

这些距离直接从 Godot 烘出的当前蒙皮顶点计算。杆壳使用原握把的椭球尺寸近似，键帽使用实体框的正面中心。换装时武器从步枪切到军刀，僚机命令触发左手，开火时提早进入回杆区间。[动作与测量](crew/skin-contact.json)

三块低位驾驶屏仍分别显示航迹、机体状态和火控。按照真实投影宽度切换 512×288 或 1024×576 纹理，保留同一逻辑画布和原有数据源，避免设置变化时反复切换。样本中左屏宽 311 物理像素，最小 20 单位正文在中部水平方向折合约 12.1 像素，大字约 14.6 像素。最终大小受透视、视角和三维分辨率影响，67% 比原生更软；小字仍不宜承载高优先告警。[导航源图](renderer/gl_compatibility-nav-feed.png) · [大字源图](renderer/gl_compatibility-large-nav-feed.png) · [受损机况](crew/damage-systems.png) · [实际火控](crew/normal-fire.png)

## 复现

在开发树运行 `tools/check-display-renderers.gd`，分别传入 Godot 启动参数 `--rendering-method gl_compatibility` 与 `--rendering-method forward_plus`，环境变量 `GULL_RENDER_PAIR` 指向已建立的输出目录。遮罩和蒙皮接触分别使用 `tools/check-cockpit-layout.gd`、`tools/check-pressure-gloves.gd`，维修动作来自 `tools/check-berth-service.gd`。手套网格源在 `tools/model-pressure-glove.py`。

发行包内复测通过 `tools/run-offscreen-windows.py`、`REGZ_ISOLATED_TEST=1` 和 `--audio-driver Dummy` 执行。按 `tools/check-playkit-displays.gd` 的场景内输入触发流程。[OpenGL 隔离桌面记录](package/gl_compatibility-package-launch.json) · [Vulkan 记录](package/forward_plus-package-launch.json)

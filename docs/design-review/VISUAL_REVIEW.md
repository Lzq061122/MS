# Godot 版实机美术与视觉审查

2026-12-03。意见来自外部审查方对第二轮 22 张实机截图的静态审阅。A01～A07 保留审查方的判断和优先方向；各项的归因与验证方法由本轮补充。全景舱优先、断环暗礁优先、暂缓扩充机型均按外部建议登记，尚待专项设计确认。截图不能独自回答动画连续性、动态辨识率或人的视觉疲劳。[逐张原帧与拍摄条件](CORE_GAMEPLAY_REVIEW.md) · [独立文件](core-gameplay-evidence/screenshots/) · [问题登记](ISSUE_REGISTER.md)

## A01　玩家机体

**外部评价。** 砾鸥有可保留的真实系机械设计基础。轮廓辨识、装甲层次、关节结构、脚部、材质区分及默认姿态需要改善。下一步优先研究整机设计语言和机械功能，几何数量不作为进度尺度。

**归因。** 正面可以读到宽肩、深色胸块和浅色腿甲；侧面更适合判断脚、膝关节与背架的关系。光向、粗糙度和局部阴影能帮助看清已有分件。足底形状、肩至前臂的承力关系、默认站姿和有装配含义的外轮廓，需要机设、模型及绑定姿态共同调整。建议先对同一姿势比较手持武器、制动和回收四肢时应当留下的净空。[正面](core-gameplay-evidence/screenshots/02-front.png) · [侧面](core-gameplay-evidence/screenshots/03-side.png) · [背面](core-gameplay-evidence/screenshots/04-rear.png) · [18 米母模](references/README.md#pee17bdff057c) · [游戏近接模型](references/README.md#p17061bfa4876) · [活动机体装配](references/src/airframe.js)

<a id="visual-a02"></a>

## A02　驾驶舱

**外部评价。** 三舱主要体现空间结构区别，仪表与人机交互高度相似，整体有技术原型特征。建议集中完善一套全景舱，另两套保留作实验。需重新研究完整空间、驾驶员与座椅、操纵装置、环幕曲率、显示布局、照明和材质。

**归因。** 同场同装原帧可比较面板位置和前向可视范围。舱内明暗、反光和暗适应属于渲染；环幕曲率、视口落在驾驶员眼位何处、能否看到双手与膝部，取决于模型和相机；飞行时哪些内容要常看、哪些动作值得离杆，是交互设计。建议先以一个座姿验证观察、制动、持械与侧看四种任务，再决定其他舱的投入。[三面舱](core-gameplay-evidence/screenshots/05-analog.png) · [环轨舱](core-gameplay-evidence/screenshots/06-linear.png) · [全景舱](core-gameplay-evidence/screenshots/07-panorama.png) · [座舱工作文件](references/README.md#p12770aa706cd) · [全景运行模型](references/README.md#pd877d7ec8468) · [驾驶员与操纵件](references/src/pilot.js) · [环幕取景](references/godot/panorama.gdshader)

## A03　仪表与 HUD

**外部评价。** 导航、火控、机况偏向文字罗列，有重复、小字号、遮挡目标、分区不明的问题。后续应研究主飞行、相对运动、战术态势、火控、机体状态及资源六类显示；每类都应回答一个实际驾驶问题。

| 显示职责 | 驾驶员需要作出的判断 |
|---|---|
| 主飞行 | 胸口朝哪，我实际往哪漂，目前在加速还是制动？ |
| 相对运动 | 我正接近还是掠过目标，这个速度来得及停吗？ |
| 战术态势 | 谁威胁运输船，此次接触来自目视、僚机还是旧位置？ |
| 火控 | 要求点在哪里，实际枪口还差多少，枪线是否被梁挡住？ |
| 机体状态 | 哪只手被占用，哪项能力受损，我是否需要转胸补偿？ |
| 资源 | 我还够不够完成下一次加速、开火和返航？ |

六类是职责，显示器数量及分区未经确认。抗锯齿能改善边缘，字号、优先级、标签避让、单位和信息重复需改显示设计。应在飞行录像和实际驾驶任务中检查视线离开目标的时机。[锁定原帧](core-gameplay-evidence/screenshots/08-lock.png) · [近身胸板命中](core-gameplay-evidence/screenshots/10b-chest.png) · [伴航画面](core-gameplay-evidence/screenshots/12-formation.png) · [原生 HUD](references/godot/flight_hud.gd) · [机内显示](references/godot/render_rig.gd) · [仪表空间](references/src/instrumentArt.js)

<a id="visual-a04"></a>

## A04　敌方与友方机体

**外部评价。** 敌机与僚机的体块拼接感明显，结构可信度与主角机有差距。建议暂不增加机型。后续按用途建立原创设计，使外形、装备、喷口、装甲与能做的战术动作对应。

**归因。** 鳌盖远景只能验证远距离识别；折肩近景、岸雀与运输船特写更适合看部件连接。岸雀的导出流程确实复用双梭造型并改涂装。颜色和光比可以改善敌我识别；推进结构、装备挂点、识别轮廓需要改模型；不同机型在交战中怎样暴露、转向或防守，需要机设与玩法共定。22 张图没有覆盖七型敌机的近距全角度，逐型质量排序待专项核验。[折肩近景](core-gameplay-evidence/screenshots/10-close.png) · [鳌盖远景](core-gameplay-evidence/screenshots/09-long-range.png) · [岸雀](core-gameplay-evidence/screenshots/12c-wing.png) · [运输船](core-gameplay-evidence/screenshots/12b-transport.png) · [敌机制作](references/src/enemyArt.js) · [友船制作](references/src/escortTransport.js) · [友敌导出](references/tools/godot-models.mjs)

<a id="visual-a05"></a>

## A05　五处空域

**外部评价。** 保留五图不同的空间构思。材质简化、结构重复、岩体多边形感、设施细节和尺度参照均需改善。建议优先以断环暗礁制作高质量代表图。

| 空域、实机证据 | 对应资产与可检验的工作 |
|---|---|
| [轨道试验站](core-gameplay-evidence/screenshots/13-station.png) | [试验站](references/src/station.js)。行星提供朝向，不能单独提供近距速度；需规划接近时可识别大小的物件。 |
| [断环暗礁](core-gameplay-evidence/screenshots/14-reef.png) | [断桥与船壳](references/src/mapReef.js)、[运行模型](references/README.md#p38154051808f)。优先研究梁、破口、残骸尺寸与可飞通道的对应关系，随后用光与材质读出前后景。 |
| [弦光内港](core-gameplay-evidence/screenshots/15-cylinder.png) | [内港](references/src/mapCylinder.js)。环壁已有方向性，重复分段需要有用途的局部地标，帮助玩家确认到达哪一段。 |
| [玄武岩锚地](core-gameplay-evidence/screenshots/16-bastion.png) | [岩体与设施](references/src/mapBastion.js)。纹理可增加表面尺度感；天际线的大折面和洞口轮廓需要调整几何。 |
| [潮汐拆船坞](core-gameplay-evidence/screenshots/17-yard.png) | [吊架与作业区](references/src/mapYard.js)。吊架本身可读速度，需让结构重复与不同工位的用途、机体可通过的净宽同时成立。 |

## A06　渲染专项初查

**外部要求。** 分开调查造型与渲染。专项涵盖材质、灯光、阴影、环境反射、抗锯齿、色彩管理、曝光及后处理。外部意见反对用无目的的辉光、眩光、噪点或镜头抖动掩盖资产问题。

| 项目 | 当前可复核事实 | 可解决的问题或限制 |
|---|---|---|
| 材质 | 在运行用 glTF 模型中，近接机有 109 项材质、0 个纹理条目，粗糙度约 0.032～0.90、金属度 0～0.87；断环模型有 2 项材质、0 个纹理条目，另有顶点色。运行器对有顶点色的表面启用着色。 | 粗糙度、色相、顶点色和贴图能帮助区分材质。材质数量无法证明肩关节可读或岩面有尺度。 |
| 灯光与阴影 | 当前采样有两盏平行光，能量 1.42、0.42，环境光 0.54；另有两盏点光源。取样的四灯阴影均关。 | 对同一近接姿态单独改变主光角度或开启主光阴影，胸甲、臂与夹缝明暗确实变化。新阴影可能遮住细节，需结合舱内、舱外交叉测试。 |
| 环境反射、曝光与色彩 | 原生环境采用定色背景及定色环境光；实测反射来源为默认背景选项、屏幕空间反射关、线性色调映射、曝光 1、环境调整关。环幕从外景视口取样，用无额外光照的屏面显示。 | 后续分开比较舱外相机与经过环幕显示后的色阶、金属亮暗和暗部细节。静态截图不能诊断显示器校准、实际黑位或所有模式的色彩传递。 |
| 抗锯齿、后处理 | 兼容渲染器。主窗口 3D 多重采样为 2×，本次环幕外景及机体诊断视口为关；主视口屏幕空间抗锯齿、时间抗锯齿关。当前环境辉光、屏幕空间环境遮蔽关。 | 单独切换诊断视口 2× 主要改变轮廓及细小边缘。主窗口设置不能替代舱外子视口的核对；性能与运动中闪烁需另测。 |

**同姿态单变量对照。** 从同一原生相机生成基准，以及单独旋转主光 55°、单独启用其阴影、单独将诊断视口设为 2× 的三帧。按基准不透明机体像素统计，任一 RGB 通道差超过 8/255 的占比分别约 54.3%、53.0%、9.8%。这是像素变化量，无品质评分含义。脚部轮廓和挂点位置在四种画面中相同。以下为对照排版，第二轮原帧仍可单独下载。[四帧对照](flight-evidence/lighting-comparison.png) · [同机位复现脚本](flight-evidence/lighting.gd) · [运行状态原值](flight-evidence/mesh-extents.json) · [项目渲染设置](references/godot/project.godot) · [灯光、环境和各视口](references/godot/render_rig.gd)

## A07　统一美术方向

**外部评价。** 目前缺少成熟、统一的艺术方向。建议采用有原创设计语言的真实系科幻军事机甲方向，建立涵盖机设、座舱、工业建筑、材质、配色、字体、图形符号、光照和特效的美术规范。

**归因与待议工作。** 现有机设和美术参考可作为输入。原生界面使用系统字体回退链，炮束、命中、舱内提示和友军涂装各有资产及实现。单个效果改善不了跨场景的一致性。建议以砾鸥、全景舱、岸雀和断环的一次出击为样例，先确定哪些形状代表承力、传感、动力与危险，哪些颜色承担敌我和告警，再把字体、材质、照明和特效放进同一场景比较。国别、军种、设备编号体系等世界观细节仍待设计方确认。[机设来源](references/README.md#pa804d6093b81) · [现有美术参考](references/README.md#p8229194a1e18) · [机库字体及界面](references/godot/game.gd) · [编队全景](core-gameplay-evidence/screenshots/12d-formation-exterior.png) · [浮游炮齐射](core-gameplay-evidence/screenshots/11-relays.png) · [命中效果](references/godot/impact.gdshader)

# 断环暗礁 · 检修断桥与失压渡船

[三版同地点图](comparison.jpg)直接使用正式场景导入器及其灯光，由三个固定检视机位输出。玩家也可在正式断环任务中飞至这些位置。

| 机位 | 冻结原版 | 试玩一版 | 试玩二版 |
|---|---|---|---|
| 接敌处的断桥 | [原帧](v0-reef-bridge.png) | [原帧](v1-reef-bridge.png) | [原帧](v2-reef-bridge.png) |
| 破损渡船整段 | [原帧](v0-reef-ferry.png) | [原帧](v1-reef-ferry.png) | [原帧](v2-reef-ferry.png) |
| 舷侧服务区 | [原帧](v0-reef-service-lock.png) | [原帧](v1-reef-service-lock.png) | [原帧](v2-reef-service-lock.png) |

二版的盖板沿舱段与环面展开。断桥地板有踏面、导向条和端部连接套，渡船有压紧环、服务锁、舱段编号、窗口边梁和推进器尾部隔热圈。高画质近场阴影与舱外工作灯帮助判断舱段凹凸。保留 OpenGL Compatibility，低档关闭断环主光阴影。本轮没有测得更换渲染器的必要性，Forward+ 未进行配对测试。

涂装和外饰独立于原场景的运动碰撞和火控遮挡。按相同输入重新运行三个实际版本，原地持续开火、原地跟瞄均在 15.65 秒被折肩击败，横移后制动并瞄准均在 5.10 秒取胜。这项复验针对断桥训练的特定位置。[三版结果](bridge-results.json)

[现场结构检视录像，7.5 秒](dock-inspection.mp4) 使用游戏内灯光及三段移动检视机位，未配音。[录像脚本](record-reef-detail.gd) · [原版交火日志](v0-bridge.log) · [一版交火日志](v1-bridge.log) · [二版交火日志](v2-bridge.log)

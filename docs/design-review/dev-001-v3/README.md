# DEV-001 第三版 Godot 试玩

[Windows x64 离线包](https://github.com/Lzq061122/MS/releases/download/dev-001-playtest-3/Regz-DEV-001-Playtest-3-Windows-x64.zip) · [游戏源码](https://github.com/Lzq061122/MS/tree/cc1b5e7a93531191af4e7b13c81e9f024231e1f4) · [原始派单](../../agent-collaboration/feedback/DEV-001-playtest-2.md) · [此前版本](../dev-001-v2/README.md)

从整备位的平板选自定义战斗，登机后用鼠标指向目标，L 锁定、左键射击，Tab 切到近肩，F8 切到战术远景。P 暂停并释放鼠标。要检查外装与喷口，先看机库中的实物，再在近肩视角制动和横滚。A 用于本次可逆试玩。负责人保留最终选型权，第三版为 REVIEW。

| 此次交付 | 从哪里看 |
|---|---|
| 全身原创 A 与有明确来源的备选 B。两套均装回原骨架，保留内部舱体、真实光学、武器和 18 个喷口 | [A/B 同机位](hero/style-comparison.jpg) · [整机各面、动作与适配记录](hero/README.md) |
| 机库工作灯、维修动作、经修正的全景显示、侧窗与连续蒙皮手套。通过同输入实测保留 Compatibility 默认，并保留 Forward+ 对照 | [两种渲染器和玩家眼位](station/README.md) · [4K 机库](hero/installed/hangar.png) · [4K 驾驶舱](hero/installed/cockpit.png) |
| 重新建模的步枪与筒形发射器。换匣、肩托、弹体、枪线和受击事件使用游戏原有机构 | [发行包的原速有声筒弹实录](weapons/release-build/rocket-tactical/live.mp4) · [五个独立时刻和武器检视](weapons/README.md) · [近肩原帧](hero/installed/combat-shoulder.png) · [战术远景](hero/installed/combat-tactical.png) |
| 首次登机卡顿定位，分批绘制工作站及外景。在冷进程、热重试、两档 4K 画质中复测。保留引擎绘制周期与系统呈现数据的区别 | [测量条件、原始数据与未达项目](performance/README.md) |
| ZIP 内文件、版本、完整性及源码固定引用 | [发行核验](release-check/windows.json) · [首飞、断桥与后台鼠标隔离](hero/regressions.json) |

包大小 181,237,226 字节，SHA-256 为 `ef3550525a70463a7d55f263ba560b5a7bbd2325e78b93d0c391d98d0459357b`。解压到可写目录，双击 Play.cmd。首次解压后的导入与已进入机库后的首次登机是两段不同的时间；前者仍会发生。

**需要驾驶员判断的部分。** 浅色原创肩胸是否便于识别，备选机械四肢是否值得继续适配，低位仪表与侧窗能否支持快速扫视，战术远景能否清楚分辨首次有效命中与失能。无头首飞和断桥结果不能代替这些判断。问题 11 是持续开放的核心 P0，通用原地射击打法未在本轮重构，R07 暂缓。

本机 RTX 5070 Ti 的隔离桌面对照中，第二版原生 4K 三次首次登机最长绘制间隔为 80.9、86.2、82.4 毫秒，第三版为 27.0、25.5、25.4 毫秒。第三版以 67% 渲染时其中一次为 58.6 毫秒，打开结算界面最慢 67.9 毫秒。隔离桌面没有物理显示器呈现记录。[逐阶段对照](performance/MEASUREMENTS.md)

用于补拍同机位原帧、发行包筒弹和统计引擎帧的[最终采证工具](https://github.com/Lzq061122/MS/tree/bb5ef4aab5035ea5480ad6f811429073a50e8e38/tools)单独存档。发布包的 REVISION.txt 继续指向上方游戏源码。

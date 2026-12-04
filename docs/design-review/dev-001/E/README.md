# 双视角战斗与浮游武器

阶段 E 的独立代码版本为 `8a4df75d93eef4ec0f7c23d386200b61722f1da6`。战斗继续使用同一副机体、发射器和游戏世界。默认按 Tab 在座舱与跟随视角间切换，设置中可以更换按键和跟随距离。搭载浮游单元时，先 L 锁定，在取得本机光学接触后按 J 放出，再按 J 召回。

[有声实机录像](combat-flight.mp4)包含交火中切换视角、松开扳机后的浮游炮攻击、筒弹、举盾与系索锤、军刀挥击，以及断环暗礁的有效胸伤和失能。录像来自 Godot 窗口与同一运行的主音频总线。可在[时间表](movie-timeline.json)中核对游戏时间与视频时间。十张原帧均为 1440 × 900。

| 实机原帧 | 可核对的动作 |
|---|---|
| [第一人称瞄准](pilot-aim.png) · [第三人称交火](chase-combat.png) | 同一场站区交战持续运行，同时查看目标与完整己方机体 |
| [浮游单元独立发射](relay-discharge.png) | 单元离架后使用自己的发射口和电量 |
| [筒弹发射](tube-launch.png) · [弹体飞行](round-in-flight.png) | 发射口、弹体及尾焰 |
| [举盾](shield.png) · [系索锤](tether.png) · [军刀](saber-sweep.png) | 按键驱动的实际持械与动作 |
| [首次胸伤](actual-plate-hit.png) · [再次胸伤并失能](actual-disable.png) | 折肩实际受损，分离胸部检修盖 |

[原生战斗对照](native-check.json)的三次站区对阵均由同一组飞控输入驱动。座舱、外部跟随、开火中切换三次均在游戏时间 10.30 秒结束，17 发、8 次命中。浮游攻击独立完成 9 发和 9 次命中，召回后三个单元均回架。空间站近壁时跟随机位可用空间缩短到 0.012 米，系统退回座舱，飞离后恢复。横滚样例最大转角为 179.16°。断环演练判定两次真实胸伤，两片胸甲先后分离。

[运行日志](native.log)和[武器逻辑测试](weapon-tests.log)分开保存。光学报告过期、仅有僚机报告、目标改变、通道被遮挡、低电和通信丢失均有针对性逻辑回归。当前光学报告可用于齐射的最近时限为 0.18 秒，连续 1.4 秒没有合格观测就开始回收。目标选择仍限于游戏当前的单台活动敌机。站区三分制与断环的部件失能使用各自原有的判定。

复现时，从仓库根目录完成项目常规安装与 Godot 资源生成。通过 `godot --headless --path godot --script res://../tools/check-combat-view.gd` 运行对照，使用 `REGZ_COMBAT_EVIDENCE` 指定结果目录。使用已存在的临时帧目录设置 `REGZ_COMBAT_FRAMES`，通过 `godot --path godot --resolution 1440x900 --script res://../tools/record-combat-view.gd` 录制，再运行 `python tools/encode-combat-view.py 临时帧目录 证据目录 --ffmpeg ffmpeg`。

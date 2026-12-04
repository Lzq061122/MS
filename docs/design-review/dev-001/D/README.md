# 武器发射、命中与脱甲

阶段 D 的独立代码版本为 `88ccc0dd96bdec382f08bb9ebc74387b32ad4da2`。从该版本单独导出并启动 Godot，选择断环暗礁的折肩近接演练，驾驶员横移避开前方结构，制动并开火。此处保留第一人称视角。

- [有声实机录像](combat-flight.mp4)为 960 × 600，24 帧/秒。视频取自 Godot 窗口逐帧读回，声音来自同一运行的主音频总线。
- 以下为 1440 × 900 原帧。[枪口发射](muzzle.png)、[首次表面接触](surface.png)、[首次胸伤](shed.png)、[再次胸伤并失能](shed-disabled.png)。
- [事件与音画时间表](movie-timeline.json)记录击中位置、节点、部件、运动速度及两片实际分离的护甲。[引擎日志](feedback.log)记录了本次运行的判定结果。

复现时，从仓库根目录完成项目常规安装与 Godot 资源生成，为 `REGZ_COMBAT_EVIDENCE` 和 `REGZ_COMBAT_FRAMES` 分别指定已存在的证据、临时帧目录。运行 `godot --path godot --resolution 1440x900 --script res://../tools/record-weapon-feedback.gd`，随后执行 `python tools/encode-combat-view.py 临时帧目录 证据目录 --ffmpeg ffmpeg`。在 `--headless` 下可取消这两个目录设置，只执行部件与失能断言。

## 分项音量与实机测量

分项音量实现与独立测量脚本对应开发提交 `aba177833374ab8d93cbe801afb7fc7f17ad18b2`。

[游戏内音量面板](audio-settings.png)可分别调整机体与推进、武器与命中、座舱与提示。音量立即生效并在下次启动时恢复。在开放航行中推力从 0 升至 100%，随后依次播放这组推进声、空间步枪声、座舱告警。三组都开启时，实际主声道中三者的峰值分别为 0.260、0.917、0.158，1.0 表示数字满幅。依次将每组独立静音后，该组测得 0.000，另外两组保持各自原来的峰值。验证还重新读取了 65%、80%、100% 的保存值。

[逐组测量](audio-groups.json)和[Godot 原始输出](audio-groups.log)来自动作中的 WASAPI 音频混合器；可使用 `godot --path godot --script res://../tools/check-audio-groups.gd` 复现。

# 机体取证 · 同机位

左为冻结原版、右为 DEV-001。两侧使用相同的 41° 透视摄像机、灯位、距离和地面，观察正面到侧面的胸框、腕口和两台机体截然不同的轮廓。影片由真实游戏资产在 Godot 检视场逐帧输出。每一栏的链接均为独立 1440×900 原帧。[折肩转动对照，3 秒](enemy-orbit.mp4)

| 机体 | 近距 25 米（砾鸥 30 米） | 接近 52 米 | 远距 120 米 |
|---|---|---|---|
| 折肩 | [原版](baseline-enemy-ms-close.png) / [改版](develop-enemy-ms-close.png) | [原版](baseline-enemy-ms-approach.png) / [改版](develop-enemy-ms-approach.png) | [原版](baseline-enemy-ms-distant.png) / [改版](develop-enemy-ms-distant.png) |
| 岸雀 | [原版](baseline-wing-skate-close.png) / [改版](develop-wing-skate-close.png) | [原版](baseline-wing-skate-approach.png) / [改版](develop-wing-skate-approach.png) | [原版](baseline-wing-skate-distant.png) / [改版](develop-wing-skate-distant.png) |
| 砾鸥 | [原版](baseline-hull-close-close.png) / [改版](develop-hull-close-close.png) | [原版](baseline-hull-close-approach.png) / [改版](develop-hull-close-approach.png) | [原版](baseline-hull-close-distant.png) / [改版](develop-hull-close-distant.png) |
| 鳌盖 | [原版](baseline-enemy-ma-close.png) / [改版](develop-enemy-ma-close.png) | [原版](baseline-enemy-ma-approach.png) / [改版](develop-enemy-ma-approach.png) | [原版](baseline-enemy-ma-distant.png) / [改版](develop-enemy-ma-distant.png) |

同尺度舰队图包含运输船、砾鸥、折肩、岸雀、鳌盖。[原版](baseline-fleet.png) · [改版](develop-fleet.png) · [两套色板样例](../../ART_DIRECTION.md) · [选型与授权](../../ASSET_REGISTER.md)

[原始 GLB 与 Blender 数据](blender-import.json)核对的是上游骨骼与原始模型。最终游戏使用项目自己的刚性分件。上游两台的面数、贴图、动作与哈希另见 [ATLAS](atlas-09-geometry.json)、[AETHER](aether-02-geometry.json)。[砾鸥双肘测量](elbow-pins.json)保留端面和实际关节轴的对比。可用开发分支 `tools/capture-frame-comparison.gd` 复拍。这个检视场固定了仰角；实际发射、遮挡和脱甲另见[战斗实录](../E/README.md)。

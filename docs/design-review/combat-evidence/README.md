# R06 战斗证据与复跑方法

从[战斗审查报告](../COMBAT_SYSTEM_REVIEW.md)进入。基准与 R05 相同。所有方案的条件均按脚本给定；敌方航线是确定的，样本的差异来自初始条件、输入、首发延迟和观察时限。相同工况的重复帧不作为独立随机样本。

| 想核对的结论 | 执行入口 | 实际记录 |
|---|---|---|
| 完整 Godot 场景，五图七敌与断桥 | [native.gd](native.gd) | [逐场表](native.csv) · [含逐次变化的原始帧摘要](native.jsonl) · [引擎日志](native.log) |
| 相同输入下 A/B/C/D 的表现 | [场景、驾驶脚本与起始方位](bouts.mjs) · [有限辅助](assist.mjs) · [原工作进程装载器](runtime.mjs) | [64 场表](bouts.csv) · [原数值](bouts.json) · [试验配置](conditions.json) · [逐枪及每半秒航迹](bout-events.jsonl) |
| 同机位、不移鼠，左 A 原版 L，右 C 等待驾驶员主动瞄准 | [原生回放工具](capture.gd) · [输入带](replay-input.json) | [4 秒同步静音录像](station-A-C.mp4) · [原帧 A 1 s](A-01s.png) · [C 1 s](C-01s.png) · [A 3 s](A-03s.png) · [C 3 s](C-03s.png) · [Godot 状态记录](capture.jsonl) |
| 跟踪权限、观测来源、同速漂移和胸向 | [输入边界试验](boundaries.mjs) · [胸向阈值试验](chest.mjs) | [逐帧边界与航线](boundaries.json) · [松开 C 后胸向是否改变](chest.json) |
| 同一胸板、扰动下的扶握、盾与闪避、换装、同一障碍的阵位 | [机械与命中试验](mechanics.mjs) · [军刀、左手与浮游实射](gear.mjs) | [逐项结果](mechanics.json) · [单/双持对照](rifle.csv) · [24 m 脚本](near.mjs)及[结果](near.json) · [含每台单元的枪口、对准及能量](gear.json) · [现有 28 项武装与任务测试](weapon-tests.log) |
| 相同命中，改变结算后会发生什么 | [按实际网格记录的隔离规则试验](contact-replay.mjs) | [16 场含每个表面名字](contact-replay.json) |
| 追击、护卫、下达掩护命令 | [六次短线任务](escort.mjs) | [表](escort.csv) · [原结果](escort.json) · [半秒记录](escort-trace.json) |
| 完整运行树与公开树的区别 | [指纹生成](inventory.py) · [实际装载观察](runtime-load.mjs) | [281 项清单及环境指纹](runtime-inputs.json) · [启动时的文件模块](loaded-modules.json) |

**读数口径。** 游戏物理在每个模拟秒内计算 120 次。Godot 矩阵每 0.1 s 送一次输入，A/B/C/D 的工作进程试验每 0.05 s 送一次。原生表的路径累加渲染机体原点，关节调姿可移动这个点；工作进程试验累加质心，两列不可混算。hits 是触及目标表面的次数，score 是计分器实际接受的标记；普通自定义没有敌方耐久。多单元一次齐射可产生多个接触。原版断桥训练没有出击资源对象，对应字段为空。clear_s 仅适用于原版断桥，按间隔抽样；工作进程 freshMuzzleClearS 同时要求本机有新鲜观测及原枪口至观测点畅通。readyOrFiredS 是抽样时武器就位或该步发射的时长，不能等同连续开火时间。18 s 观察结束称“到时”，与游戏判负分开。护航只统计接敌至退出该阶段，退敌后继续运输才具备任务取胜资格。JSON 保留数组、未找到的恢复时间和事件明细，标量 CSV 供筛选。[表导出脚本](tables.py)

**复跑。** 在已导入模型的 Godot 开发树根目录，用 Node 24.19.0、锁定依赖 three 0.180.0、Godot 4.7.2。把本目录放在原相对位置。PowerShell 示例中 `$engine` 是引擎程序完整路径。需要生成导入缓存时先执行 `& $engine --headless --editor --path godot --import`。原生取证不需要桌面键鼠输入。

```powershell
$e = (Resolve-Path docs/design-review/combat-evidence).Path
$env:REGZ_REVIEW = $e
$env:REGZ_FRAMES = (New-Item -ItemType Directory -Force (Join-Path $env:TEMP 'regz-r06-frames')).FullName
& $engine --headless --path godot --log-file "$e/native.log" --script "$e/native.gd"
node "$e/runtime-load.mjs"
python -X utf8 "$e/inventory.py" --engine $engine
foreach ($suite in 'bouts','mechanics','gear','near','boundaries','chest','contact-replay','escort') { node "$e/$suite.mjs" }
python -X utf8 "$e/tables.py"
& $engine --path godot --windowed --resolution 1440x900 --script "$e/capture.gd"
node --test tests/armament.test.js tests/encounter.test.js tests/sortieSystems.test.js tests/escortMission.test.js
ffmpeg -y -framerate 20 -i "$env:REGZ_FRAMES/A-%03d.png" -framerate 20 -i "$env:REGZ_FRAMES/C-%03d.png" -filter_complex "[0:v]scale=800:500[a];[1:v]scale=800:500[c];[a][c]hstack" -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart "$e/station-A-C.mp4"
```

截图保留 1440×900 原帧。录像每侧按相同比例缩小，仅用于同步比较。右侧使用原驾驶舱，原版 HUD 会写手动；原型是否能辅助及当时的资格条件要看旁路记录。录像覆盖前 4 s，完整胜负见数据。原场景使用本机 Godot 与本机 Node 工作进程；其余试验明确区分直接执行游戏类、替换阵位/结算的隔离原型及人工规定的观测夹具。所有录像、输入和日志均来自本项目。
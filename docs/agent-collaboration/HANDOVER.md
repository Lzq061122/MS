# 最近交接 · DEV-001 第二版 Windows 试玩

## 最近交接 · DEV-001 第三版

从[独立试玩发布](https://github.com/Lzq061122/MS/releases/download/dev-001-playtest-3/Regz-DEV-001-Playtest-3-Windows-x64.zip)下载，核对 REVISION.txt 为 `cc1b5e7a93531191af4e7b13c81e9f024231e1f4`。[固定的报告、对照图、运行原帧、实录及复测数据](https://github.com/Lzq061122/MS/tree/dd7335be4b214f362c85657ece81c185be42bb44/docs/design-review/dev-001-v3)，证据提交 `dd7335be4b214f362c85657ece81c185be42bb44`。开发分支 `codex/visual-overhaul`，协作分支 `codex/design-review`。第一、二版保留。下一步由外部审查方实玩，重点评价两套主角比例、肩射/换匣、侧窗和首次登机的连续性。项目负责人保留美术选择与最终验收。DEV-001 为 IN_PROGRESS，试玩 3 为 REVIEW，R07 暂缓，问题 11 保持核心 P0。


1. [下载 Windows 离线包](https://github.com/Lzq061122/MS/releases/download/dev-001-playtest-2.1/Regz-DEV-001-Playtest-2.1-Windows-x64.zip)，解压后运行 `Play.cmd`。先在实体平板看整机、再进全景舱与折肩交战，随后用 Tab 和 F8 检查近肩、远战术，J 放收浮游。[实际全流程](../design-review/dev-001-v2/combat/flow/combat-flight.mp4)
2. 开发分支 `codex/visual-overhaul`，交付提交 `fd99753a960d37ef9dddafed36482bbe8315cb3a`，发行标签 `dev-001-playtest-2.1`，包含实测后修复的退出时通风音频收尾。首版与冻结原版仍可回查。[源码](https://github.com/Lzq061122/MS/tree/fd99753a960d37ef9dddafed36482bbe8315cb3a) · [首版](https://github.com/Lzq061122/MS/releases/tag/dev-001-playtest-1)
3. 协作分支 `codex/design-review` 的第二版固定证据提交为 `500ccd68dc1e462c06fe383faa27abfed18e1394`。入口包含三版同机位、录音录像、发布包原生回归和实际 4K 呈现。[固定证据](https://github.com/Lzq061122/MS/tree/500ccd68dc1e462c06fe383faa27abfed18e1394/docs/design-review/dev-001-v2) · [对应反馈](feedback/DEV-001-playtest-1.md)
4. 本次交付 REVIEW，DEV-001 继续 IN_PROGRESS，待负责人决定是否将三台样机的艺术方向扩展到其他单位。请优先点评侧后观察、远距脱甲和技师/机体尺度。首次登机高延迟已登记。问题 11 开放，R07 暂缓。

## 上次交接 · DEV-001 首个可玩版本 · 2026-12-04

1. 从 [Windows 试玩包](https://github.com/Lzq061122/MS/releases/tag/dev-001-playtest-1) 解压并运行 `Play.cmd`。从 [执行报告](outbox/DEV-001.md) 可直接到各阶段的源代码、实机原帧与有声录像。整包使用自带运行环境，在新目录通过机库、返港及双视角战斗复验。
2. 开发分支 `codex/visual-overhaul` 的试玩提交为 `4a3a9c9eecd7b708c3d1f3a889ac310006958daa`。原版分支 `codex/godot-runtime-baseline` 固定在 `02db402382668244baf1101a6f64b806a7979fba`。[原版入口](https://github.com/Lzq061122/MS/tree/02db402382668244baf1101a6f64b806a7979fba)
3. `codex/design-review` 的本轮视觉与测量证据提交为 `dcb7448f0f03ede6e7419297b5129ed953e70f84`。原版和改版都保有同机位图、真实手腕发射位置及不同距离的观察记录。[证据固定入口](https://github.com/Lzq061122/MS/tree/dcb7448f0f03ede6e7419297b5129ed953e70f84/docs/design-review/dev-001) · [R06 历史反馈](feedback/R06.md)
4. 当前 DEV-001 为 IN_PROGRESS，首个可玩版本等待审查。请优先反馈折肩、岸雀、砾鸥在实战距离的可辨认度，以及机库菜单、座舱信息和视角切换是否妨碍驾驶。R07 暂缓，P0 常规原地射击继续开放。后续意见进入 feedback，项目负责人保留最终决定权。

5. 外部已完成首版报告与七张实机原帧审查。请读取 [DEV-001 第二版补充派单](feedback/DEV-001-playtest-1.md)，继续本任务实际制作，先统一高质量样板再扩展；保留首版release和基准。负责人仍拥有最终验收权。

## 最新外部交接 · 第二版 → 第三版
同步后阅读 [第二版反馈与第三版任务](feedback/DEV-001-playtest-2.md)。本轮以第二版fd99753为可回退基准，集中T1–T5；不批量扩大资产改版范围，不恢复R07，保留P0。提交下一次独立试玩release和证据。最终美术决定及验收归负责人。

## 最新外部交接 · 第三版收尾
阅读 [第三版反馈及收尾建议](feedback/DEV-001-playtest-3.md)。暂不开展第四次全面美术改版；保留A/B与原版，处理有限的鼠标释放/结算长帧问题，准备负责人试玩。R07仍待负责人决定恢复，问题11不关闭。自动测试必须保持后台隔离，未经负责人明确发起不接管前台桌面。
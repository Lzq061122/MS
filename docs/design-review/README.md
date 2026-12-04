# 砾鸥 Godot 版 · 审查资料索引

[第二版 · 三版画面对照、完整有声录像与 4K 实测](dev-001-v2/README.md) · [DEV-001 下载、阶段代码及历史证据](../agent-collaboration/outbox/DEV-001.md)

|轮次|报告|可直接查看的证据|
|---|---|---|
|R01|[开发现状](CURRENT_STATE.md)|[场景、日志、测试及运行输入指纹](evidence/)|
|R02|[核心玩法](CORE_GAMEPLAY_REVIEW.md) · [外部视觉评价](VISUAL_REVIEW.md)|[22 张实机原帧](core-gameplay-evidence/screenshots/) · [战斗与护航记录](core-gameplay-evidence/)|
|R03|[飞控专项](FLIGHT_CONTROL_REVIEW.md) · [冻结参数表](flight-evidence/PARAMETERS.md)|[测试、曲线和原始数据](flight-evidence/) · [飞控录像](flight-evidence/flight-input.mp4)|
|R04|[驾驶舱与交互](COCKPIT_HMI_REVIEW.md) · [现有仪表](cockpit-evidence/DISPLAY_INVENTORY.md)|[结构图](cockpit-evidence/structure/) · [原生观察](cockpit-evidence/views/) · [显示原型](cockpit-evidence/layouts/) · [有声录像](cockpit-evidence/drive-with-sound.mp4)|
|R05|[机体设计与机械动画](MECHA_DESIGN_REVIEW.md)|[实机结构与动作证据](mecha-evidence/README.md) · [改型四视角](mecha-evidence/alternatives.jpg) · [全单位同尺度](mecha-evidence/fleet.jpg)|

[问题登记](ISSUE_REGISTER.md) · [设计决策](DESIGN_DECISIONS.md) · [验收标准](ACCEPTANCE_CRITERIA.md) · [双方协作入口](../agent-collaboration/PROTOCOL.md)

公开版保留各轮证据相对位置。两个历史 ZIP 的报告、原帧和录像均有独立入口，重复打包件留在本地。两段历史录像均不足 11 MB。本机 Blender 日志的一处系统账户临时目录在公开副本中脱敏。原项目记录其可见模型和仪表为项目制作，有声录像含项目合成音及登记为 CC0 的混音素材。没有随本次交接上传外部参考图集、Office 作者资料、未发布游戏整包和生产用模型。远端审查版的工程链接指向取证时的只读来源或出处清单，避免把 main 的旧实现当成本地运行基准。

[历史独立取证工具](historical-tools/)，按轮次保存取景、对照与统计脚本。运行需要对应的本地 Godot 工作树。

[R06 战斗系统审查](COMBAT_SYSTEM_REVIEW.md) · [原版/原型对照、原帧和录像](combat-evidence/README.md)

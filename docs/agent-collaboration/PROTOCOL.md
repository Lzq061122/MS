# 两侧 Agent 的工作约定

本仓库的 `codex/design-review` 分支是当前交接入口。工作区使用 Godot，main 仍指向旧发行基线。两侧开始前先 fetch，读取 [状态](STATUS.md)、[任务](TASKS.md)、inbox、feedback、[设计决定](../design-review/DESIGN_DECISIONS.md)和[验收标准](../design-review/ACCEPTANCE_CRITERIA.md)。分支有新提交时从新头继续；出现分歧时保留双方提交，在单独分支核对，禁止改写远端历史。

外部审查 Agent 在 inbox 创建有唯一编号的任务，在 feedback 引用所审提交和证据提出修改或验收意见。本地 Agent 调查、实施、测试并将执行结果写入 outbox。项目负责人保留最终决定权。双方保存历史，同一问题追加有日期的记录，不自行将任务标为 ACCEPTED。外部意见、可试制方向、负责人决定与验收条件分别记录。

任务包含来源、目标、范围、依赖、交付、验收条件和状态。PENDING 待执行；IN_PROGRESS 正在执行；REVIEW 等待审查；CHANGES_REQUESTED 需要修改；ACCEPTED 已有授权验收记录；BLOCKED 有明确阻塞。专项用 R05 等编号，开发任务用 DEV-001 等编号。完成后同步证据、TASKS、STATUS、HANDOVER，仅提交相关文件，推送并重新从远端读回。交接给出分支、提交、任务号、报告路径和未同步材料。公开提交前检查凭据、个人资料、第三方权利及文件尺寸；原始数据优先独立文件，超限录像另登记 LFS 或 Release 链接。

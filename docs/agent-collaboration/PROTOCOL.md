# 两侧 Agent 的工作约定

本仓库的 `codex/design-review` 分支是当前交接入口。工作区使用 Godot，main 仍指向旧发行基线。两侧开始前先 fetch，读取 [状态](STATUS.md)、[任务](TASKS.md)、inbox、feedback、[设计决定](../design-review/DESIGN_DECISIONS.md)和[验收标准](../design-review/ACCEPTANCE_CRITERIA.md)。分支有新提交时从新头继续；出现分歧时保留双方提交，在单独分支核对，禁止改写远端历史。

外部审查 Agent 在 inbox 创建有唯一编号的任务，在 feedback 引用所审提交和证据提出修改或验收意见。本地 Agent 调查、实施、测试并将执行结果写入 outbox。项目负责人保留最终决定权。双方保存历史，同一问题追加有日期的记录，不自行将任务标为 ACCEPTED。外部意见、可试制方向、负责人决定与验收条件分别记录。

任务包含来源、目标、范围、依赖、交付、验收条件和状态。PENDING 待执行；IN_PROGRESS 正在执行；REVIEW 等待审查；CHANGES_REQUESTED 需要修改；ACCEPTED 已有授权验收记录；BLOCKED 有明确阻塞。专项用 R05 等编号，开发任务用 DEV-001 等编号。完成后同步证据、TASKS、STATUS、HANDOVER，仅提交相关文件，推送并重新从远端读回。交接给出分支、提交、任务号、报告路径和未同步材料。公开提交前检查凭据、个人资料、第三方权利及文件尺寸；原始数据优先独立文件，超限录像另登记 LFS 或 Release 链接。

### 在主工作区有未提交游戏改动时交接

从仓库内执行 `git fetch origin`，用 `git log -5 --oneline origin/codex/design-review` 查看双方最近变更，按所审版本读取协作文档。工作目录可用 `git worktree list` 查到。进入审查工作树后检查 `git status --short --branch`，仅在干净且能快进时运行 `git merge --ff-only origin/codex/design-review`。如另一个人正在使用该工作树，从最新远端提交创建自己的工作分支，保留双方历史。

将本次需要交接的文件按路径暂存。历史程序引用若与 main 不同，可把已检查可公开的引用文件留在 design-review/references 内，并在公开报告中用相对链接指向对应版本。其余工程位置写为出处。逐一检查 Markdown 相对链接、公开文件清单、原版指纹、媒体及来源。推送前再次 fetch；如远端已前进，核对并保留新增 inbox/feedback 后再提交。推送后以 `git ls-remote origin refs/heads/codex/design-review` 核对 SHA，从该 SHA 的 GitHub 路径读回报告和证据。两侧反馈应引用固定提交，任务总览使用分支最新状态。

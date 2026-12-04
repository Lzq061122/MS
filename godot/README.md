# 砾鸥 · Godot 运行入口

使用 Godot 4.7.2 与 Node.js 24（本机基准 24.19.0）。在仓库根目录执行以下命令。Windows 也可设置 GULL_GODOT 指向引擎后运行本目录的启动脚本。

```sh
npm ci
node tools/build-godot.mjs
godot --headless --path godot --editor --import
godot --path godot
```

37 个场景模型、座舱表面、节点映射与音频生成在 godot/generated。Godot 的导入缓存位于本地 .godot。物理由场景启动本机 Node 工作进程，需可找到 node 或设置 GULL_NODE。独立战斗复跑用 `godot --headless --path godot --script ../tools/check-godot-combat.gd`。声音来源见[原始授权与录音说明](../assets/audio/SOURCES.md)。
# Windows 离线包复验

从发布 ZIP 解压到新目录，用包内 Play.cmd 首次启动。程序以包内 Godot 4.7.2 官方 Windows 版导入资源，在独立进程运行包内 Node 24.19.0。开发时的 Steam 引擎和已有的场景导入缓存均未用于这次复验。试玩包版本见 [REVISION.txt](REVISION.txt)，文件长度 172,962,344 字节，SHA-256 为 `734a49b83004b1d989decbdfebe5451bf8cf14883cfaa4b6a1cfd068cd4c26c8`。

| 实际入口 | 可检查的结果 |
|---|---|
| 在成品内启动窗口，通过平板实际点击并返回机库 | [运行日志](hangar.log) · [逐项操作结果](flow.json) · [设置页截图](settings.png) · [返港截图](return.png) |
| 用相同成品运行第一/第三人称交战及浮游炮检查 | [各场发射、命中、回收和胜负](native-check.json) · [官方引擎运行日志](combat.log) |

两项运行均在有图形窗口的游戏场景中完成。诊断输入由程序回放，画面质量、操作手感仍需人工试玩。
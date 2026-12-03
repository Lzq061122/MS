# R05 取证入口与复跑

[返回机设报告](../MECHA_DESIGN_REVIEW.md)

| 原始记录 | 阅读方式 |
|---|---|
| [Godot 节点与几何](native-geometry.json) | groups 为胸局部坐标中可见顶点的最小点、最大点、三轴尺寸；pivots 为实际节点轴心和三根局部轴；ports 为喷口层级；fleet 为同装配姿势下的单位宽高深。全部长度为米。共享变换原点的部件，以网格范围而非节点原点定位。 |
| [肘与膝销轴](bearing-native.json) · [原生放大图](elbow-axes.jpg) | 由两圈端面顶点的平均位置求出实物轴向，再与程序的局部 X 比较；每件 64 个可见点。 |
| [力学对照](mapping.json) | 关节轴心误差及杆长、逐块质量与中点、整机质心、已卸挂载荷、随动质心、网格口沿测量及三个纯肢体极限工况。release 中 mesh_world_error_m 是把二者表达在机体局部后比较的原点差，t=0 有解锁前后两条记录。 |
| [运行状态](motion.jsonl) | 每行一个 0.05 秒图形帧。frame 从 0 起，part 为输入段；t 为当前出击游戏时间，重置后重新计时。body 含位置与四元数，位置单位米；关节局部欧拉角单位弧度；muzzle_axis 为胸系方向；guard 为举盾行程。对应影片时刻等于 frame/20。 |
| [材质清单](finishes.json) | 每个 GLB 的指纹、网格表面数量和全部材质记录。颜色为线性 RGBA，金属度及粗糙度范围为 0–1，按配装和索引区分重名。 |
| [后台几何检查·步枪](clearance-rifle.txt) · [肩筒](clearance-bazooka.txt) · [针对性既有测试](component-tests.txt) | 模型与手把、部位及装备状态的取样补证。日志打印的小数位决定显示精度。[自碰检查入口](../references/tools/check-contact.mjs) · [原生造型测试](../references/tests/armamentArt.test.js) · [握持出入行程](../references/tests/handClearance.test.js)。 |
| [原版正面](hull-front.png) · [右侧](hull-side.png) · [背面](hull-back.png) · [斜视](hull-quarter.png) | Godot 直接写出的透明 PNG。其它同尺度原帧以 fleet-front、fleet-quarter 结尾，构图中心取每型可见几何中心。材料对照采用同一斜视相机。 |

### 复跑条件

使用与[本地 Godot 指纹](../evidence/build-inputs.sha256)匹配的开发树，安装项目锁定的 Node 依赖。公开审查分支含报告、证据和引用摘录，尚不承载完整开发版。设置 R05_OUT 为本目录的绝对路径、R05_FRAMES 为新建的临时帧目录。用原生图形驱动运行，不启用无图形模式。

```text
godot --path godot --rendering-method gl_compatibility --resolution 640x400 --max-fps 90 --script <capture.gd 的绝对路径>
node docs/design-review/mecha-evidence/bearings.mjs
godot --path godot --rendering-method gl_compatibility --script <bearing-native.gd 的绝对路径>
node docs/design-review/mecha-evidence/compare.mjs
python docs/design-review/mecha-evidence/finishes.py
python docs/design-review/mecha-evidence/plates.py
python docs/design-review/mecha-evidence/alternatives.py
python docs/design-review/mecha-evidence/motion-film.py <临时帧目录> <ffmpeg可执行文件>
node tools/check-airframe-fit.mjs
node tools/check-contact.mjs --body --armament=close/rifle
node tools/check-contact.mjs --body --armament=remote/bazooka
```

Godot 输出完成标记为 R05 MOTION complete 816。合成图和字幕工具使用 Python、NumPy、Pillow 和本机微软雅黑。正常录像每秒 20 帧、40.80 秒；慢放从正常片抽取背架换刀、挥刀、放锤、浮游展开四段，以每秒 8 帧播放。两片均为机械动作无声诊断。原机镜头、横滚和武器姿态均由游戏产生。若需与驾驶舱声画对照，见[上一轮有声原生驾驶](../cockpit-evidence/drive-with-sound.mp4)。

原生录像逐帧 PNG 是编码中间文件，保存在本机临时目录。Git 中保留逐帧状态、两部影片、代表帧、每个静态比较的原图及独立工具。改型草图由体块脚本产生，无需写入正式资产。

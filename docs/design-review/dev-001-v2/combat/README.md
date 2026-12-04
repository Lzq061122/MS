# 第二版外部视角与武器反馈

从当前游戏菜单实际出击，近肩与远战术两种构图都可操作。Tab 在座舱和外部视角之间切换，F8 在两种外部构图之间切换；设置页可以选择构图与距离。近肩让砾鸥偏向画面左侧，保留武器与肩背的近距离参照。远战术能同时看见全身、僚机、目标和场景。两个布局都使用实际发射口、原飞控输入和本机观测。机体遮蔽或者空间不足时先换较窄的机位，必要时收回座舱。

## 建议的查看顺序

1. [完整有声游玩 · 17.5 秒](flow/combat-flight.mp4)。启动机库、平板选挂载和任务、登机、第一人称步枪、切近肩、浮游炮离架自主射击、切远战术、召回、获胜和返港均在同一运行里完成。[平板菜单](flow/menu.jpg) · [返港战报](flow/returned-report.jpg) · [运行输入检查与事件时间表](flow/movie-timeline.json)。
2. [七个实机工况 · 常速 33.9 秒](feedback/combat-flight.mp4) · [相同源帧与实录音轨 · 0.4 倍速](feedback/slow-40pct.mp4)。顺序为站区近距离掠过、近肩中距离、远战术中距离、远距离筒弹、座舱断环交战、近肩断环交战、玩家胸甲受损。慢放保留原始采样率所能捕获的动作，中间帧来自重复采样。
3. [三版同机位对照](fixed-camera/comparison.jpg)。提取自[原版](fixed-camera/original.png)、[首版可玩包](fixed-camera/first.png)、[第二版](fixed-camera/second.png)各自运行时的 1440 × 900 原帧。站区同一时间点、相对机体安装点、焦距、分辨率及目标设定相同。取证相机独立于游戏 HUD，原版玩家没有这个可玩相机。新腿姿引起安装点世界坐标约 0.19 米的变化，各版本日志保留相机坐标。
4. [逐次发射、命中、伤害、截图时间与距离](feedback/movie-timeline.json) · [视频编解码、立体声音轨与峰值检查](media-check.json)。

## 具有判读价值的原帧

| 工况 | 可检查的内容 |
|---|---|
| [近肩掠过，约 18 米](feedback/near-pass-close.png) | 敌我轮廓接近时，中央保留目标角标与两个瞄准符号。仪表显示漂移、武器、观测距离与接近速度。 |
| [61.5 米，近肩](feedback/medium-shoulder-view.png) · [同一帧时刻，远战术](feedback/medium-tactical-view.png) | 两种正常游戏构图在同一距离、机体输入和分辨率下的区别。 |
| [筒弹出膛](feedback/far-rocket-muzzle.png) · [飞行](feedback/far-rocket-flight.png) · [远端接触](feedback/far-rocket-enemy-contact.png) | 内外两层喷焰连在实际弹体上，短尾迹沿前后两次真实弹体位置绘制。命中事件由表面碰撞产生。 |
| [座舱见敌胸甲受损](feedback/close-pilot-damage.png) · [再次受击失能](feedback/close-pilot-disable.png) | 第一人称下连续两次真实胸伤，第一片护板先掉落。 |
| [近肩见同次胸伤](feedback/close-shoulder-damage.png) · [失能原帧](feedback/close-shoulder-disable.png) | 局部短光、火花、加热痕和有限碎片集中在首次接触附近，检修盖沿机体当时的动量分离。 |
| [玩家胸甲受损](feedback/pilot-hurt-damage.png) | 折肩的实际发射器射中玩家胸部；对应视频最后一段。 |

## 判定与限制

- 座舱、近肩、远战术和开火中切换四次站区对阵逐发核对了发射口位置和射向，四次均由 16 发取得 9 次命中，游戏时间 9.25 秒结束。[同输入运行数据](native-check.json)
- 正式流程通过当前锁定释放三台单元，玩家松开扳机时自主射击，再通过 J 回收。专门的原生测试另记录了 9 发浮游命中和回收。对过期观测、舱外遮挡、低电、断链及换锁的验证保留在[逻辑回归](flight-regressions.log)中。
- 自由漂浮时两膝约为 −16.6°、−29.2°。主推、制动、横滚、双手持械驱动同一套关节和质量块。直线飞行没有新增无目的循环摆动。[实测关节及质心](leg-states.json)
- 外部机位、粒子与推进反馈均使用有限采样。远距离护板外形仍很小，宜结合常速和慢放查看。录像保留 Godot 实际混音；声音质感、摄像舒适性和艺术完成度仍需真人试玩评价。

## 复现

从开发工作树生成并导入 Godot 资源。定义 `REGZ_COMBAT_EVIDENCE` 作为证据目录、`REGZ_COMBAT_FRAMES` 作为临时帧目录，二者先建立。通过游戏项目运行 `tools/record-playtest-flow.gd`、`tools/record-playtest-feedback.gd`，分别使用不同证据目录。随后使用 `tools/encode-combat-view.py` 对齐读取的窗口帧和 Godot 音频总线录音。`tools/check-combat-view.gd` 可无画面完成等枪线、视角、近障、横滚、失能、浮游验证，`tools/check-zero-g-stance.mjs` 采集腿姿。三版对照使用相同的 `tools/compare-zero-g-view.gd`。

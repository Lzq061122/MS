# 砾鸥驾驶舱录音来源

下列现场录音均以 CC0 发布。游戏素材由原录音截取、调音和混合。测距、确认和告警的仪表提示音为本项目制作。

| 游戏里的用途 | 原录音 |
| --- | --- |
| 舱内及整备舱通风底声。整备舱循环由现有舱内录音滤除 55 Hz 以下、1850 Hz 以上频率，转为 22.05 kHz 单声道 PCM | [Utility room rear，blaukreuz](https://freesound.org/people/blaukreuz/sounds/212780/) |
| 主推、反推和舱体冲击的低频（早期筒弹发射音也使用这一录音） | [Rocket Launch Rumble，felix.blume](https://freesound.org/people/felix.blume/sounds/613617/) |
| 主推运转声 | [Jet Engine Start Cart，C-V](https://freesound.org/people/C-V/sounds/704945/) |
| 喷口、阀门和短排气 | [Valve_1(air, release)，o_ciz](https://freesound.org/people/o_ciz/sounds/475427/) |
| 关节执行机构 | [Electric Drill，stomachache](https://freesound.org/people/stomachache/sounds/262213/) |
| 仪表按键和挂架卡扣 | [Steel Switches and Buttons，SoundsofTheMachine](https://freesound.org/people/SoundsofTheMachine/sounds/844544/) |
| 金属冲击和挂载振动 | [Metal Plate Hit 1，loganzsound](https://freesound.org/people/loganzsound/sounds/784152/) |
| 浮游炮的电弧 | [high-voltage-discharge-2，follytowers](https://freesound.org/people/follytowers/sounds/415962/) |
| 流星锤放索和回收 | [winch and metallic chain，vestibule-door](https://freesound.org/people/vestibule-door/sounds/669695/) |

光束步枪开火、军刀亮刃、下劈和命中均为本项目原创合成音，可用 [音效生成脚本](../../tools/render-beam-audio.py) 重新生成。军刀的声音分段参考[万代光束军刀说明](https://www.bandai.co.jp/releases/images/3/45160.pdf)。步枪以《机动战士高达 UC》的光束马格南为听感参考，四个游戏音频文件均未采样高达的录音。

当前筒形武器的发射声 `bazooka.ogg` 和表面接触声 `shell-contact.ogg` 由本项目合成。发射声叠加短促起音、低频壳体振动和压力释放尾声。命中声使用宽频起音和不同衰减时间的金属共振。两者均由频率曲线、确定性噪声和包络生成，采样率 48 kHz。生成函数分别是 `launcher()` 与 `shell_contact()`。[音效生成脚本](../../tools/render-beam-audio.py)

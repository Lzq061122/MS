# DD-004 · 技术栈选型预研（尚未批准）
负责人要求先确定游戏引擎、技术栈和建模工具，再进入机体资产详细设计。没有确认更换Godot。

## 初步结论
Godot 4.7系列能够支持首阶段驾驶与打靶，Jolt、IK、GLTF资产管线及大世界坐标可用。V1视觉体验不足不能归因于引擎本身。考虑V2写实座舱、人物和机械动画、可破坏装甲、电影化演出、未来全环境，优先验证UE5 + Blender，而非立即迁移。Unity 6也是可行备选，但本项目没有足够理由优先引入第三套引擎。比较为定性判断，未实测。
- UE5候选：C++负责飞控/组件/武器及可测试逻辑；Blueprint/Animation Blueprint、Control Rig、IK Rig用于展示与动作；Chaos用于刚体与局部破坏，Niagara用于特效，Sequencer用于演出，UMG/Widget Component用于座舱交互；Lumen/Nanite按实际性能及资产适用性启用。工程功能损伤仍需自研。Python仅用于编辑器自动化，不作为运行时语言。
- Blender为建模、拆甲、UV、骨骼与动画母资产；Python脚本负责导入、检查、批量处理；FBX作为UE骨骼动画候选交换格式，glTF/GLB作为Godot交换格式；可选Substance 3D Painter用于PBR贴图，免费起步使用Blender及Krita。Houdini、Maya等不列入首阶段必备。
- UE二进制uasset/umap、编辑器依赖、编译及着色器开销会降低Agent自动迭代效率；Git LFS和文件锁、可重复执行的Python导入脚本、文本化配置及C++代码、打包实机录像验证是候选缓解手段。未经授权的高达或第三方模型不得上传公共仓库或分发；引擎许可与IP许可分开。
- 先用同一具合法可用的机械样板资产（分甲、骨骼、相同基础动画、PBR贴图）、同等场景和相同目标PC在Godot Forward+与UE5做小型A/B验证；对比高质量持枪/飞行动作、座舱灯光及屏幕、局部破坏及真实功能故障、编译导入/自动迭代、打包帧时间与显存。记录硬件、渲染设置、实录及实际制作投入，优先玩家体验与可维护性；不以空场景跑分、功能勾选或单帧截图代替。无需敌AI，不需要完整母舰，先不迁移V1。具体目标硬件、版本、测试资产、资源预算未确认。

## 参考官方资料
- Godot 4.6 Jolt及IK更新：https://godotengine.org/article/godot-4-6-all-about-your-flow/
- Godot大世界：https://docs.godotengine.org/en/stable/tutorials/physics/large_world_coordinates.html
- Godot资产格式：https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/available_formats.html
- UE5 Control Rig：https://dev.epicgames.com/documentation/en-us/unreal-engine/rigging-with-control-rig-in-unreal-engine
- UE5 Chaos：https://dev.epicgames.com/documentation/en-us/unreal-engine/destruction-overview
- UE5 Lumen：https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-global-illumination-and-reflections-in-unreal-engine
- UE5编辑器Python：https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python
- UE5二进制资产：https://dev.epicgames.com/documentation/en-us/unreal-engine/using-perforce-as-source-control-for-unreal-engine
- Blender Studio Godot资产流程：https://studio.blender.org/blog/our-workflow-with-blender-and-godot/
当前仅记录选型建议；没有运行引擎基准，没有新建游戏工程、修改V1或发开发派单。
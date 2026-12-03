# KuroCat Customization Studio 全维度客制化指南

本文档汇总 KuroCat Customization Studio 的声明式数据结构、MCP 工具契约、跨组件校验边界与离线命令行工具。全仓架构约束与权限红线以根目录唯一必读入口 `AGENTS.md` 为准。

## 1. 角色原型与 2D SpritePack（Character Archetypes & Sprite Packs）

在 `CatSkinConfig`（`src/catSkins.ts` 与 `src-tauri/src/cats.rs`）中支持通过 `upsert_cat` / `patch_cat` 配置任意物种原型、耳朵二级弹簧与声明式 2D 图集包：

- `speciesArchetype`：`'cat' | 'bunny' | 'bear' | 'shiba' | 'frog' | 'penguin' | 'robot'`（默认 `'cat'`），由 `src/studio/characterArchetypes.ts` 自动推导头宽、吻部/鸟喙/护目镜天线、耳型比例与尾巴形态。
- `earSpring`：`{ stiffness: 0.0..=4.0, dragForce: 0.0..=1.0, gravityPower: 0.0..=2.0, center: 'head' | 'world' }`。遵循 VRM SpringBone 阻尼边界，默认 `center: 'head'` 将整宠上下跳跃位移与耳朵摆动解耦，防止跳跃时耳朵失控乱甩。
- `spritePack`：`{ idle, leftPaw?, rightPaw?, bothPaws?, blink?, happy?, sleep?, anchor?: [0..1, 0..1], slots? }`，由 `src/studio/spritePackRenderer.ts` 在 2D Canvas 与 3D 弹性呼吸透明平面同步渲染；仅允许合法 `data:image/(png|webp|jpeg|gif|svg+xml);base64,...` 或安全的站内相对资源路径。

## 2. 声明式动作时间轴（Declarative Action Timelines）

持久化于配置目录 `studio.json`（支持环境变量 `KUROCAT_STUDIO_PATH` 覆盖路径以便测试隔离，落盘前执行暂存校验与原子重命名）：

- `CustomActionDef`：`{ id, name, durationMs: 100..=30000, loop?: boolean, maxCycles?: 1..=60, priority?: 0..=100, tracks, events? }`。当 `loop: true` 时必须显式提供整数 `maxCycles`（`1..=60`），防止无限循环卡死。
- 15 条标准通道 `ActionChannel`：`bodyPosX | bodyPosY | bodyPosZ | bodyRotX | bodyRotY | bodyRotZ | headRotX | headRotY | headRotZ | earLRotZ | earRRotZ | pawLPress | pawRPress | tailWag | eyeSquint`，支持 `linear | easeIn | easeOut | easeInOut` 缓动与安全关节区间钳制，由 `ActionTimelinePlayer` 按纯帧增量 `dt` 求值（零 `setTimeout` 链）。
- 事件轨道 `events`：粒子 `heart | sparkle | steam | anger-vein | music-note`；音效 `chirp | purr | yowl | tap`。
- 内置 6 款动作预设：`cheer-jump`、`coffee-sip`、`proud-nod`、`rage-typing`、`wave-hello`、`headbang`，可直接通过 MCP `trigger_action` 触发。

## 3. 五槽位互斥配件与桌面道具（Accessories & Desk Props）

由 `src/studio/accessories.ts` 与 `src-tauri/src/studio.rs` 管理：

- 5 个互斥槽位 `AccessorySlotId`：
  - 角色绑定槽位：`head_top`、`eyes`、`neck`（随物种头部/颈部比例自动缩放与跟随运动）；
  - 桌面固定槽位：`desk_left`、`desk_right`（锚定于桌面坐标系，宠物跃起时咖啡杯、盆栽等道具稳立桌面不飞起）。
- 内置 19 款程序化 3D/2D 配件预设：
  - `head_top`：`top-hat`、`wizard-hat`、`party-crown`、`beret`、`propeller-cap`、`straw-hat`
  - `eyes`：`round-glasses`、`pixel-shades`、`cyber-visor`、`monocle`、`heart-glasses`
  - `neck`：`bow-tie`、`cozy-scarf`、`pearl-collar`
  - `desk_left` / `desk_right`：`coffee-mug`、`boba-tea`、`succulent-plant`、`mini-bongo`、`rubber-duck`
- 自定义几何原语 `primitives`：支持 `cylinder | sphere | box | cone | torus`，单个道具严格限制 `1..=24` 个原语（`MAX_ACCESSORY_PRIMITIVES = 24`）。

## 4. 全角色通用双宠互动与对峙换班（Universal Duo Interactions）

由 `src/studio/duoInteraction.ts` 实现基于角色肩宽归一化单位 `w_unit` 与三阶段状态机（`approach -> climax -> settle`）的程序化双角色编排：

- 5 种互动模式：`confrontation`（通用互凶对峙换班）、`high-five`（中点默契击掌）、`sync-dance`（双宠同频律动）、`whisper`（凑近咬耳朵）、`buddy`（通过 `companionSkinId` 常驻第二只伙伴陪打字）。
- 路由规则：3D 默认视角下两只内置 `CastId` 猫咪切换保留原版高精度离线烘焙 `CastHandover`；凡任一方为自定义皮肤、非猫物种原型、`spritePack` 角色、2D 模式或主动调用 `trigger_duo_interaction`，均自动进入通用双宠互动引擎并复用 `HandoverStage` 拓宽舞台。

## 5. 参数化键盘建模与按键动效（Parametric Keyboard & Keystroke VFX）

由 `src/keyboardLayout.ts`、`src/studio/keyboardStudio.ts` 与 `src/keyboard3d.ts` 驱动：

- 6 种键盘配列 `KeyboardLayoutId`：`65 | 98 | 108 | macbook | split-ergo | compact-40`。`KeySpec` 支持旋转角 `r` 与显式支点 `rx`、`ry`；严格遵循 `keymap-drawer` 几何硬约束：**任何 `r != 0` 的按键必须显式提供有限数值 `rx` 与 `ry` 旋转支点，否则校验拒绝**。
- 5 种建模外观 `KeyboardProfileId`：`classic-mech`、`low-chiclet`、`retro-typewriter`、`crystal-pudding`、`split-ergo`。
- 4 种按键动效 `KeyboardVfxId`：`none`、`ripple-shockwave`（环形缓冲上限 `MAX_RIPPLE_WAVES = 12`）、`sparkle-burst`（固定对象池上限 `MAX_VFX_PARTICLES = 128`）、`combo-heatmap`（按指数半衰期 `exp(-dt / halfLife)` 衰减的四阶热力渐变）。

## 6. MCP 工具清单与跨端校验入口

全部 Studio 工具复用单一本地 MCP 服务（HTTP `127.0.0.1:27420/mcp` 或 `--mcp` Stdio）：

- 角色与外观：`list_cats`、`get_cat_schema`、`upsert_cat`、`patch_cat`、`switch_cat`、`delete_cat`
- Studio 目录与动作/配件/双宠/键盘：`get_studio_schema`、`list_studio_catalog`、`upsert_custom_action`、`delete_custom_action`、`trigger_action`、`upsert_accessory`、`equip_accessory`、`trigger_duo_interaction`、`set_keyboard_theme`
- 全局设置与状态：`get_settings`、`update_settings`、`set_agent_status`
- 离线 CLI 与跨端桥接校验：
  - 构建工具 CLI：`node scripts/validate-studio-pack.mjs <pack.json | --stdin>`（上限 `MAX_STUDIO_PACK_BYTES = 65536`，超限或缺文件退出码 `2`，结构或边界非法退出码 `1`，通过退出码 `0`）。
  - 麒麟本地桥接：`POST /api/studio/validate`（`src-kylin/src/bridge_server.rs`，校验 `X-Kuro-Token` 与 `65536` 字节上限）。
  - Android 规则层：`KuroStudioSchema.kt` + `KuroPrefs.kt`（零框架依赖归一化与五槽位互斥校验）。


## V2 次世代商业级渲染与骨骼管线（SDF + VRM MToon + 2-Bone IK + 2.5D ArtMesh）

针对高精度潮玩软胶（如 `IMG_7646` 连续梨形曲面与渐变分指蛙手）及商业二游桌宠渲染需求，仓库内置以下次世代模块：
- `src/studio/sdfCharacterCompiler.ts`：双分辨率多项式平滑并集（`smin`）有符号距离场（SDF）等值面提取器，含两步 Newton-Raphson 零等值面投影与解析梯度法线（`∇SDF`），支持零接缝躯干与高精四指渐变手掌。
- `src/studio/animeMToonShader.ts`：遵循 `VRMC_materials_mtoon-1.0` 规范的三阶赛璐璐着色器（含暖色暗部补偿、菲涅尔边缘光、可变粗细反法线外描边）与 `Studio Soft-SSS` 次表面软胶双模实时切换，以及 GPU 顶点级 `VRMLookAt` 转头与 `SpringBone` 肚皮弹性形变。
- `src/studio/ikRigSolver.ts`：余弦定理双骨解析逆运动学（`solveTwoBoneIK`）与半隐式欧拉弹簧阻尼器（`SpringScalar`），支持任意角色手掌实时贴合 3D 机械键帽坐标。
- `src/studio/gltfVrmBridge.ts`：原生支持加载外部 `.glb` / `.vrm`（兼容 VRM 0.x / 1.0 与 Mixamo 人形骨骼命名自动映射），自动升级卡通着色并接入双骨敲键 IK。
- `src/studio/live2dMeshRig.ts`：2.5D 类 Live2D 控制点 `WarpDeformer` 与保体积 `RotationDeformer` 渲染器。

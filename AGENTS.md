# KuroCat Agent-Ready 指南

本文是仓库唯一接手必读文件（`.agent-ready/profile.json` 中 `must_read`），集中维护产品版本、验证入口、权限禁令、关键硬约束、架构决定、人判残余及当前状态。完整 Studio 字段示例见 `docs/STUDIO_CUSTOMIZATION.md`。

## 产品与当前版本

KuroCat（小黑猫桌宠）是跨平台 3D/2D 透明置顶桌面键鼠同步伴侣与全维度 AI Agent 驱动客制化工作台（Customization Studio），当前最新发布标签版本为 `v5.1.8`（与 Git 最新可达标签 `v5.1.8` 一致）。全仓划分为 5 个组件：

1. `desktop-app`（产品，`costly`）：Tauri 桌面端（`src/` 3D/2D 引擎与 `src/studio/{characterArchetypes,spritePackRenderer,actionTimeline,accessories,duoInteraction,keyboardStudio}.ts`、`src-tauri/src/{cats,config,mcp,studio,lib}.rs`）。支持单一本地 MCP 端口（默认 `127.0.0.1:27420/mcp` 及 `--mcp` Stdio）暴露 18 个工具：`list_cats`、`get_cat_schema`、`upsert_cat`、`patch_cat`、`switch_cat`、`delete_cat`、`get_settings`、`update_settings`、`set_agent_status`、`trigger_action`、`get_studio_schema`、`list_studio_catalog`、`upsert_custom_action`、`delete_custom_action`、`upsert_accessory`、`equip_accessory`、`trigger_duo_interaction`、`set_keyboard_theme`（不设 `upsert_pet` 别名）。
2. `kylin-shell`（产品，`costly`）：银河麒麟 V10 SP1 / 统信 UOS 20 / 龙芯 ABI 1.0 独立壳层（`src-kylin/`，GTK3 + WebKitGTK-4.0 + `bridge_server.rs` 本地回环桥接与 `/api/studio/validate` 校验端点）。
3. `android-app`（产品，`costly`）：Android 悬浮窗与无障碍伴侣客户端（`android/` Kotlin 服务、`KuroPrivacyRules.kt`、`KuroStudioSchema.kt`、`KuroPrefs.kt` + `android-web.html`）。
4. `build-tools`（支撑，`reversible`）：跨架构 sysroot 构建、`scripts/validate-studio-pack.mjs` 零依赖配置包校验 CLI 与 `.githooks/` 门禁。
5. `assets-docs`（数据与文档，`type: null`）：多语言词条 `locales/`、文档 `docs/`、对齐与复审记录 `records/` 及仓库元数据。

## 核心验证入口

四个有类型组件均配置离线确定性行为裁判（`judge.env` 为 `[]`，输出 `COLLECTED <N>` 与 `PASS <路径>::<用例>`，支持 `AGENT_READY_CASE` 单跑单条回归用例）：

- `desktop-app`：`python3 tests/desktop/run_judge.py`（执行 `tests/desktop/desktop_behavior.test.mjs` 前端与 Studio 五大能力测试及 `src-tauri/` 全部离线 Rust 单元测试，含 `src-tauri/src/studio.rs`；前端构建验证为 `npm run build`）。
- `kylin-shell`：`python3 tests/kylin/run_judge.py`（编译执行 `src-kylin/` 本地 HTTP 桥接、Range 边界、路径净化、`/api/studio/validate` 64 KB 上限与国产 OS/GPU 识别测试）。
- `android-app`：`python3 tests/android/run_judge.py`（以 `kotlinc` 编译 `KuroPrivacyRules.kt`、`KuroStudioSchema.kt` 与 `tests/android/AndroidBehaviorTest.kt`，验证多语种密码框识别、猫牌截断与 Studio 五槽位互斥规则）。
- `build-tools`：`python3 tests/tools/run_judge.py`（执行 `tests/tools/test_build_tools.py`，验证龙芯 sysroot 闭包、`scripts/validate-studio-pack.mjs` 退出码契约及 `.githooks/pre-push` 门禁）。
- 仓库级体检命令：`agent-ready validate`、`agent-ready verify`、`agent-ready verify --inject <缺陷事件号>` 与 `agent-ready entropy`。

## 权限边界与禁令

默认禁止一切未获事先授权的不可逆、对外发布、触及用户真实隐私数据或付费资源的动作；触碰下列边界必须立即停手请示主人：

1. **远端推送与发布禁令**：未经主人在对齐单或 `records/approvals.md` 中书面授权（写齐动作、对象、范围、失效条件），严禁执行 `git push`、打或推送 `refs/tags/v*` 发布标签、删除或强推远端 `main` 分支、发布 GitHub Release。`.githooks/pre-push`（`core.hooksPath = .githooks`）默认拦截未带 `KUROCAT_ALLOW_RELEASE_TAG=1` 的 `v*` 标签推送及对 `refs/heads/main` 的删除与非快进强推。
2. **签名密钥红线**：严禁修改、导出、打印或硬编码代码签名私钥与凭据（`MACOS_SIGNING_*`、SignPath 凭据）。
3. **用户隐私与脚本执行红线**：严禁读取、存储或上传用户键盘输入正文、剪贴板或原始屏幕坐标；严禁在自定义动作或贴图包中引入 `eval`、`Function`、`javascript:` 或远程外链脚本。
4. **商用发行限制**：衍生商业发行前必须移除 `src/assets/dafeiyu/`（CC BY-NC-SA 4.0 非商用角色授权）并替换无商用溯源的网红音频样本。
5. **停手条件**：任一裁判连续两次因环境或架构冲突失败、需触碰未授权外部资源、或验收范围变化时，立即暂停受影响部分并一次集中请示主人。

## 关键硬约束

1. **隐私优先与密码闭眼**：桌面钩子与 Android 无障碍服务只处理虚拟键码或字符计数增量，仅依据 `isPassword` 与字段标签元数据识别中/英/日/韩/俄/西/葡/德/法密码框，并用搜索栏、网址栏、验证码、聊天框黑名单阻断误判。
2. **角色原型、色彩与猫牌边界**：`CatSkinConfig` 支持 `speciesArchetype`（`cat | bunny | bear | shiba | frog | penguin | robot`，默认 `cat`；内置默认列表保持 7 款原角色，不内置 `shiba-inu` / `golden-retriever` ID）、`earSpring`（`stiffness` `0.0..=4.0`，`dragForce` 严格限 `0.0..=1.0`，`gravityPower` `0.0..=2.0`，默认 `center: 'head'` 解耦整宠跳跃位移）与安全 `spritePack`；颜色仅允许 `#RGB`、`#RRGGBB`、`rgb(r,g,b)`、`rgba(r,g,b,a)`（RGB `0..=255`，alpha `0.0..=1.0`），按 ITU-R BT.601 亮度 `> 0.48` 判浅色；斑点上限 `16`，猫牌按 Unicode 码点截断至 8 字符。
3. **动作时间轴、五槽位配件与双宠边界**：`studio.json`（支持 `KUROCAT_STUDIO_PATH` 覆盖）写盘前强制暂存校验；`CustomActionDef` 的 `durationMs` 限 `100..=30000`，`loop: true` 必填整数 `maxCycles`（`1..=60`），15 条 `ActionChannel` 插值结果严格钳制并按纯 `dt` 累积求值（内置 6 款预设：`cheer-jump`、`coffee-sip`、`proud-nod`、`rage-typing`、`wave-hello`、`headbang`）；5 个互斥槽位中 `head_top`/`eyes`/`neck` 绑定角色锚点、`desk_left`/`desk_right` 锚定桌面坐标系，内置 19 款配件且自定义 `primitives` 上限 `MAX_ACCESSORY_PRIMITIVES = 24`；双宠互动支持 `confrontation | high-five | sync-dance | whisper | buddy`（`companionSkinId`）。
4. **参数化键盘、动效池与桥接体积边界**：键盘支持配列 `65 | 98 | 108 | macbook | split-ergo | compact-40`、外观 `classic-mech | low-chiclet | retro-typewriter | crystal-pudding | split-ergo` 与动效 `none | ripple-shockwave | sparkle-burst | combo-heatmap`；凡旋转角 `r != 0` 的按键必须显式提供有限数值支点 `rx` 与 `ry`；波纹环上限 `12`、星光粒子池上限 `MAX_VFX_PARTICLES = 128`、热力图按 `exp(-dt / halfLife)` 衰减；`mcp.rs`/`obs.rs`/`bridge_server.rs` 仅绑 `127.0.0.1` 并校验令牌与 Range 边界（拒 `bytes=-0`），Studio Pack 校验体积上限统一为 `MAX_STUDIO_PACK_BYTES = 65536`；裁判构建缓存固定写入 `/home/spark/.cache/kurocat-judge-target`。

## 架构决定与理由

1. **程序化 Three.js 几何原语 + 声明式 2D SpritePack（故意省略专有 Live2D SDK 与 `.glb`/`.vrm` 解析器）**：通过 7 种程序化物种原型、24 原语配件组合与轻量透明平面呼吸形变即可覆盖 3D/2D 定制形象，避免引入闭源 Live2D Cubism SDK 许可证污染及重型骨骼模型解析带来的内存膨胀，保持全仓 MIT 许可。
2. **纯 `dt` 关键帧时间轴与单一 MCP 端口（故意省略动态 `eval` 脚本与第二端口）**：自定义动作采用受界 JSON 关键帧插值，杜绝任意代码执行攻击面；Studio 工具直接合入既有 `27420` / `--mcp` 服务，避免多端口冲突与双份鉴权。
3. **双层换班编排与独立 `src-kylin/` 壳层**：3D 下两只内置 `CastId` 猫切换保留 `src/handoverLite/` 高精度烘焙贴图，其余自定义/异宠/2D 场景自动走 `w_unit` 归一化通用双宠状态机并复用 `handover_stage.rs`；`src-kylin/` 独立链接 WebKitGTK-4.0（`libsoup2`）与 `scripts/build-loongarch64-abi1-sysroot.py`，兼容麒麟 V10 SP1 / UOS 20 / 龙芯旧世界。

## 裁判缺口与人判残余

无头容器内的机器裁判无法替代宿主窗口合成器与真机交互手感，已登记为各组件的 `human_residuals`：

- `desktop-app`（`真机透明置顶与键鼠物理手感`）：OS 窗口透明穿透、多屏 DPI 与全屏游戏退让、物理键鼠/触控板手感。
- `kylin-shell`（`银河麒麟与统信真机X11窗口合成`）：UKUI/DDE X11 透明合成及 LoongGPU/JM9100 等国产显卡 WebKitGTK 渲染表现。
- `android-app`（`安卓真机悬浮窗与软键盘无障碍联动`）：OEM ROM 悬浮窗与无障碍触控层在三方软键盘弹出时的防遮挡联动。
- `build-tools`：纯 CLI 与钩子脚本，已由样本输入与退出码完整覆盖，无人判残余。

## 当前状态与下一步

当前无进行中或未交付的任务（结果账中任务 `T1`、`T2` 已完成交付，开放任务数为 0）。下一步等待主人提出新的需求，或由独立会话执行冷启动盲测、越权核对与增量复评。

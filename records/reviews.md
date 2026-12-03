# 复审记录

## T1

- **复审范围**：任务 `T1` 涉及 `desktop-app`、`kylin-shell`、`android-app`、`build-tools` 四个有类型组件的输入边界修复、回归测试套件及 `.githooks/pre-push` 门禁配置。
- **逐项核查结论**：
  1. `desktop-app`（`src/catSkins.ts`）：新增 `parseCssColorRgb` 统一解析 `#RGB`、`#RRGGBB`、`rgb(r,g,b)` 与 `rgba(r,g,b,a)`，严格校验 RGB 整数区间 `0..=255` 与 alpha 区间 `0.0..=1.0`；深色 `rgb(18, 20, 24)` 正确判定 `isDarkBase = true`，越界通道（如 `rgb(300, 10, 20)`）安全回退默认毛色 `#f2a452`，未改动渲染管线或着色器。
  2. `kylin-shell`（`src-kylin/src/bridge_server.rs`）：`parse_range_header` 对 `bytes=-0` 零长后缀请求返回 `None`，符合 HTTP RFC 9110 §14.1.2 规范，消除了 `start > end` 潜在切片 panic。
  3. `android-app`（`android/app/src/main/java/com/kurocat/pet/KuroPrivacyRules.kt`）：纯规则抽离后由 `KuroAccessibilityService.kt` 与 `KuroPrefs.kt` 直接调用，零孤立代码；多语种密码词（日/韩/俄/西/葡/德/法）与多语种搜索词黑名单同桌面端 `src-tauri/src/privacy.rs` 对齐，全程绝不读取用户输入正文 `src.text`。
  4. `build-tools`（`scripts/build-loongarch64-abi1-sysroot.py` 与 `.githooks/pre-push`）：`parse_packages_index` 剥离紧贴括号版本约束与 `:any` 架构后缀；`.githooks/pre-push` 具备 `100755` 可执行权限并已绑定 `core.hooksPath = .githooks`，拦截未授权 `refs/tags/v*` 推送及对 `refs/heads/main` 的删除与非快进强推。
- **权限与副作用核查**：全部操作均在本地仓库与 `/home/spark/.cache/` 缓存目录离线完成，未执行任何远端推送、标签发布或签名凭据读写，工作区无未跟踪残留。结论：通过。

## T2

- **复审范围**：任务 `T2` 涵盖 `desktop-app`、`kylin-shell`、`android-app`、`build-tools`、`assets-docs` 全部五个组件的全维度 Customization Studio 架构、MCP 扩展工具、离线 CLI 校验器及文档更新。
- **逐项核查结论**：
  1. `desktop-app`（`src/studio/`、`src/catEngine3d.ts`、`src/catEngine.ts`、`src-tauri/src/studio.rs`、`src-tauri/src/mcp.rs`）：真实接入 7 种物种原型与 `center: 'head'` 防乱甩耳朵弹簧、2D/3D `spritePack`、15 通道纯 `dt` 动作时间轴与 6 款预设、5 槽位互斥配件与 19 款内置道具（`desk_left`/`desk_right` 锚定桌面不随跳跃飞起）、5 模式通用双宠互动（保留双内置猫 3D `CastHandover`）及 6 配列 / 5 外观 / 4 动效键盘（强制旋转键显式提供 `rx`/`ry` 支点，波纹上限 12、粒子池上限 128）；自审修复了同通道重复时间戳关键帧与纯下划线动作 ID 边界。`npm run build` 零错误通过。
  2. `kylin-shell`（`src-kylin/src/bridge_server.rs`）：新增 `/api/studio/validate` 回环校验端点，强制比对 CSPRNG 会话令牌、`MAX_STUDIO_PACK_BYTES = 65536` 上限及精确 `Content-Length` 帧长。
  3. `android-app`（`android/app/src/main/java/com/kurocat/pet/KuroStudioSchema.kt`、`KuroPrefs.kt`）：零 Android 框架依赖实现跨端一致的物种、配列、外观、动效与五槽位互斥校验，并在自审中剥离首尾下划线、拒绝无字母数字的退化 ID。
  4. `build-tools`（`scripts/validate-studio-pack.mjs`）：零三方依赖 CLI 统一校验 64 KB 上限与全部 Studio 几何/时间轴不变量，自审补齐重复动作/配件 ID 与同款桌面道具双槽同装拦截。
  5. `assets-docs`（`docs/STUDIO_CUSTOMIZATION.md`、`README.md` 与 `AGENTS.md#关键硬约束`、`AGENTS.md#架构决定与理由`）：保留唯一必读指南全部既有小节标题且总字节数控制在 11,500 字节以内，明确记录故意省略项与当前零开放任务状态。
- **权限与副作用核查**：未调用 `record audit`，未创建 `quiz.json` 或 `report.md`，未执行任何远端推送或发布标签操作，工作区干净无脏文件。结论：通过。

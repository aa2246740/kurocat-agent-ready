# KuroCat 本地 2D 伴侣插件规范（Schema v1）

KuroCat 支持**可选开启（默认关闭）**的本地 2D 伴侣插件机制，方便社区创作者在不重新编译 Rust / Tauri 原生安装包的前提下，制作并热重载包含独立立绘、程序化 Canvas 动画、自定义表情与待机动作的 2D 桌面伴侣。

内置角色 **大肥鱼（`dafeiyu`）** 与外部 2D 伴侣插件共用 `src/companionPlugin.ts` 中的同一套 `CompanionRenderer` 接口。

---

## 1. 安全模型与信任边界

由于 2D 伴侣插件会在 WebView 的 Canvas 渲染循环中运行本地 JavaScript，宿主强制执行以下安全边界：

1. **默认关闭**：`companionPluginsEnabled` 默认为 `false`。在用户在控制面板或系统托盘手动开启 **「本地伴侣插件」** 之前，KuroCat 不会扫描 `companions/` 目录，且所有插件资源请求统一返回 `403 Forbidden`。
2. **仅限本机用户目录**：只从本机 `companions/` 目录加载，不拉取任何远程 URL。
3. **与 MCP / `cats.json` 严格隔离**：
   - 内置 MCP 服务无法写入或修改插件脚本，也无法修改 `companionPluginsEnabled` 开关；
   - `cats.json` 读取与校验会剥离 `kind` / `capabilities` / `plugin` 字段，且禁止覆盖已安装的伴侣插件 ID。
4. **文件系统防穿越校验**：
   - 插件 ID 仅允许 `^[a-z0-9][a-z0-9_-]{0,35}$`，且禁止与内置皮肤 ID（`black`、`ragdoll`、`orange-tabby`、`calico`、`tuxedo`、`siamese`、`dafeiyu`）冲突；
   - 所有入口与资源路径都会经过净化与 `fs::canonicalize` 规范化，严格限制在插件自身目录内（拦截 `..`、反斜杠、`.` 隐藏路径段及指向目录外的软链接）；
   - 单文件大小上限 16 MB，`manifest.json` 上限 256 KB。
5. **故障隔离与降级**：插件加载失败或运行期抛出异常时，宿主会记录错误并自动降级回默认小黑猫，不阻塞主渲染循环。

---

## 2. 插件目录位置与结构

将插件包放在 KuroCat 数据目录下的 `companions/` 文件夹中：

- **macOS**：`~/Library/Application Support/kuro-cat-pet/companions/<plugin-id>/`
- **Windows**：`%APPDATA%\kuro-cat-pet\companions\<plugin-id>\`
- **Linux**：`~/.config/kuro-cat-pet/companions/<plugin-id>/`
- **开发调试覆盖**：可通过环境变量 `KUROCAT_COMPANIONS_DIR=/path/to/companions` 指定目录

```text
companions/my-companion/
├── manifest.json       # 必填：插件清单与能力声明（schemaVersion: 1）
├── renderer.mjs        # 必填：导出 createCompanion(ctx) 的 ES Module
└── assets/             # 可选：图片/音频素材，通过 ctx.loadAssetBlobUrl() 读取
    └── idle.png
```

---

## 3. `manifest.json` 清单规范（`schemaVersion: 1`）

```json
{
  "schemaVersion": 1,
  "id": "my-companion",
  "name": "我的伴侣",
  "localizedNames": {
    "zh-CN": "我的伴侣",
    "en-US": "My Companion",
    "ja-JP": "マイコンパニオン"
  },
  "emoji": "✨",
  "version": "1.0.0",
  "author": "Author Name",
  "description": "自定义 2D 桌面伴侣插件",
  "kind": "companion-2d",
  "entry": "renderer.mjs",
  "furColor": "#f6b6c4",
  "eyeColorTop": "#4a2f27",
  "accentColor": "#ff9ebb",
  "accentSideColor": "#d96288",
  "capabilities": {
    "render3d": false,
    "collar": false,
    "nameTag": false,
    "treat": false,
    "headphones": false,
    "tablet": false,
    "gamepad": false
  }
}
```

| 字段 | 必填 | 说明 |
| :--- | :---: | :--- |
| `schemaVersion` | 是 | 固定为 `1`。 |
| `id` | 是 | 小写规范标识 `[a-z0-9][a-z0-9_-]{0,35}`，不能与内置皮肤 ID 冲突。 |
| `name` | 是 | 默认显示名称（最多 40 字符）。 |
| `localizedNames` | 否 | 按语言码（`zh-CN`、`en-US`、`ja-JP` 等）提供的本地化名称，菜单与托盘会自动匹配。 |
| `emoji` | 否 | 角色列表与托盘前显示的 Emoji 图标。 |
| `kind` | 否 | 默认 `"companion-2d"`（Schema v1 仅支持 2D 伴侣）。 |
| `entry` | 是 | 插件目录内的相对 `.mjs` / `.js` 入口文件路径。 |
| `accentColor` / `accentSideColor` | 否 | 按下键帽与鼠标点击高亮的主题配色。 |
| `capabilities` | 否 | 声明猫咪专属能力开关（2D 伴侣默认全为 `false`）。 |

---

## 4. ES Module 入口协议（`renderer.mjs`）

入口模块需导出 `createCompanion(ctx)`（命名导出或默认导出均可），同步或异步返回符合 `CompanionRenderer` 接口的实例：

```js
export async function createCompanion(ctx) {
  // 若需在离屏 Canvas 上调用 getImageData() 提取像素，请优先使用 loadAssetBlobUrl()
  const idleUrl = await ctx.loadAssetBlobUrl('assets/idle.png');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = idleUrl;

  return {
    releaseSprites() { img.src = ''; },
    onPrivacyModeChanged(active) {},
    onPrivacyTyping() {},
    resetLeftHandForMouse() {},
    onMouseAction(now) {},
    getHandBusyState(now) { return { leftHeld: 0, rightHeld: 0, rightBusy: false }; },
    triggerTailPreview(pt, layout) {},
    onKeyDown(vk, keyPt, layout, repeat, useTail) {},
    onKeyUp(vk) {},
    update(dt, now, layout) {},
    renderBody(ctx2d, now, layout, peekAmount) {
      // Layer 1：绘制在键盘与鼠标后方（身体立绘、表情、后层衣服等）
    },
    renderForeground(ctx2d, dt, now, layout) {
      // Layer 3：绘制在键盘与鼠标前方（手臂、袖子、花边、道具与粒子等）
    },
    // 可选扩展钩子（不实现时自动沿用宿主默认逻辑）：
    // renderEdgePeekHands(ctx2d, edgeX, midY, isLeft, peekP, now) {} // Layer 4：贴边偷看小手
    // getDesiredFrameMs(now) { return 33; }                          // 动态帧率调度
    // getActiveMoodInfo(privacyMode, petEnergy) { ... }              // 当前状态文案（tier 为任意数字）
    // triggerSleepDemo() {}                                          // 触发打瞌睡演示
    // onAction({ kind, durationMs, now }) { return true; }           // 接收全部本体情绪/待机/彩蛋动作（返回 true 接管默认回退）
    // onInteraction({ kind, zone, energy, now }) { return true; }    // 接收 nose/chin/tail/head/body 分区点击与抚摸
    // onDragState({ dragging, velX, velY, landed, now }) {}          // 接收窗口拎起/拖拽速度/落地事件
    // onGamepadState(state) {}                                       // 接收游戏手柄实时输入
    // onTabletState(state) {}                                        // 接收手绘数位板状态
    // onTreatState(state) {}                                         // 接收喂食状态
    // dispose() {}                                                   // 卸载清理
  };
}
```

### 资源供给与热重载机制

- **桌面端 WebView**：通过自定义协议 `kuro-plugin://localhost/<id>/<path>`（Windows 为 `http://kuro-plugin.localhost/<id>/<path>`）提供静态文件，并附带 `read_companion_plugin_file` IPC 兜底；未开启 OBS 时**零开放 TCP 端口**。
- **OBS 透明直播源**：通过 `http://127.0.0.1:<obsPort>/obs/plugins/<id>/<path>` 复用同一套安全文件读取逻辑，桌面与 OBS 行为一致。
- **实时热重载**：宿主监听 `manifest.json` 与入口脚本指纹变化，重新打包 `renderer.mjs` 后桌面与 OBS 会自动热更新，无需重启 KuroCat。

# Cocos MCP 操作参考

## 工具分工

| 目标 | 入口 |
|---|---|
| 列出活跃编辑器 | `gateway_list_editors` |
| 启动、等待、重启、关闭编辑器 | `editor_spawn` / `editor_wait_ready` / `editor_restart` / `editor_kill` |
| 查询、创建或批量修改 Prefab / Scene | `prefab_query` / `prefab_create` / `prefab_edit` / `prefab_batch`（均支持 `dryRun: true`） |
| 查询场景运行态节点 | `<shortName>__scene_query_node_tree` / `<shortName>__scene_query_node` |
| 修改运行态属性或执行组件方法 | `<shortName>__scene_set_property` / `<shortName>__scene_execute_component_method` |
| 查询和重导资源 | `<shortName>__asset_query_*` / `<shortName>__asset_reimport` |
| 获取或刷新预览 | `<shortName>__preview_query_url` / `<shortName>__preview_refresh_and_reload` |

## 离线 Prefab / Scene 编辑常用 op 速查表

节点定位（适用于 `node` / `parent` / `target` / `source` / `refNode`）：
`"NodeName"`、`{ "id": 12 }` 或 `{ "path": "Canvas/Window/Btn_Close" }`。

| op | 必填字段 | 可选字段 / 说明 |
|---|---|---|
| `add-node` | `parent`, `node`（对象：`{ name, lpos?, active?, components? }`） | `node.components` 支持 `["UITransform"]`；`.scene` 自动设 `_prefab: null` |
| `remove-node` | `node` 或 `target` | 删除指定节点 |
| `clone-node` | `source`, `parent`, `name` | 深拷贝节点及子树 |
| `rename-node` | `node`, `name` | 重命名节点 |
| `reparent` | `node`, `parent` | `index?` |
| `reorder-children` | `node`, `order` | 调整子节点渲染顺序 |
| `add-component` | `node`, `componentType` | `props?`；`componentType` 支持内置类、`@ccclass` 名、原始 UUID 或压缩 classId |
| `remove-component` | `node`, `componentType` | 移除指定组件 |
| `set-component-field` | `node`, `componentType`, `property`, `value` | `property` 可为字符串或嵌套路径数组 |
| `set-component-ref` | `node`, `componentType`, `property`, `refNode` | `refType?`（如 `"cc.Label"`、`"cc.Button"`，不填则引用 `cc.Node`）、`refSubNode?` |
| `set-component-enabled` | `node`, `componentType`, `enabled` | `subNode?` |
| `set-position` / `adjust-position` | `node`, `x`/`y`（或 `dx`/`dy`） | `z?` / `dz?` |
| `set-size` / `set-anchor` | `node` | `width?`, `height?` / `x?`, `y?`, `compensatePosition?` |
| `set-active` | `node`, `active` | 开关节点激活态 |
| `set-sprite-frame` / `set-sprite` | `node`, `uuid`（换图） | `set-sprite`: `sizeMode?`, `type?`(0=SIMPLE 1=SLICED), `grayscale?`, `trim?` |
| `set-label` / `set-label-text` | `node`（`set-label-text` 必填 `text`） | `text?`, `fontSize?`, `lineHeight?`, `horizontalAlign?`, `verticalAlign?`, `overflow?` |
| `set-button` | `node` | `interactable?`, `transition?`(3=SCALE), `zoomScale?`, `duration?` |
| `set-editbox` | `node` | `inputMode?`(6=SINGLE_LINE), `maxLength?`, `placeholder?`, `string?`, `inputFlag?`, `fontSize?` |
| `set-node-color` | `node` + 至少一个 `r`/`g`/`b`/`a`（0-255） | 写入节点渲染组件（`cc.Sprite`/`cc.Label`/`cc.RichText`/`cc.Graphics` 等）的 `_color` |
| `set-opacity` | `node`, `opacity`（0-255） | 写入节点 `cc.UIOpacity._opacity`（不存在时自动挂载） |
| `ensure-meta` | `path` | 为新建 `.ts`/`.json` 生成 `.meta`（v4 UUID） |
| `unpack-nested-prefab` | `node` | 解开一层嵌套 Prefab 并保留 overrides 与跨层引用 |

## 项目识别

优先用当前工作区的真实绝对路径匹配注册项的 `projectPath`。符号链接路径需先规范化。同名项目或多个 worktree 不能只用 `shortName`。

编辑器未启动时：

1. 确认 Creator 版本为 3.8.x，且项目存在 `extensions/cc-3-8-x-mcp`。缺失时运行 `cocos-mcp-connect <项目绝对路径>`，该命令不会覆盖已有扩展。非 3.8.x 项目停止安装。
2. 从 `package.json` 读取 `creator.version`。
3. 调用 `editor_spawn`，传入绝对 `projectPath` 和版本。
4. 启动超时但检测到进程时，用 `editor_wait_ready` 等待，不重复启动。

## 常见失败

- 没有项目注册：编辑器未启动，或项目侧扩展未启用。
- 注册存在但 `/bridge` 不通：等待扩展完成启动；仍失败时由用户决定是否重启扩展或编辑器。不要把 Bridge 当成 MCP endpoint 直接调用。
- offline 修改后界面不变：直接写盘不会自动触发 Cocos 导入，必须重导资源并按项目约定刷新预览。
- 工具前缀变化：重新调用 `gateway_list_editors`，以当前返回的 `shortName` 为准。
- Prefab 修改报结构错误：停止修改，先查询节点、stub 和 override；禁止直接文本编辑 JSON 数组。

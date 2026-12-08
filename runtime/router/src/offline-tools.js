'use strict';

/**
 * router/src/offline-tools.js
 *
 * Router 级 offline prefab / scene tool 定义。
 * 这些 tool 直接调用 cli/src/index.js 的 editPrefab / queryPrefab / createPrefab，
 * 同进程执行，无需 Cocos 编辑器运行。
 *
 * [offline] tool 命名不加 shortName 前缀（router 全局工具）。
 */

var fs = require('fs');
var path = require('path');

var resolveCliRoot = require('../../cli/src/cli-root.js').resolveCliRoot;

function getCli() {
    return require(path.join(resolveCliRoot(), 'src', 'index.js'));
}

// ── 工具：绝对路径校验 ──────────────────────────────────────────

/**
 * 校验 filePath 是否为绝对路径，否则抛错。
 * 原因：router 以 stdio 方式运行，cwd 不确定，相对路径有歧义。
 *
 * @param {string} filePath
 * @param {string} toolName
 */
function requireAbsolutePath(filePath, toolName) {
    if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) {
        throw new Error(
            '[' + toolName + '] filePath 必须是绝对路径，收到: ' + JSON.stringify(filePath) +
            '\n原因：router 以 stdio 模式运行，cwd 不确定，相对路径会产生歧义。'
        );
    }
}

// ── Tool 定义 ───────────────────────────────────────────────────

/**
 * offline tool 定义列表（与 router 自身 buildAggregatedToolList 合并）
 * 格式与编辑器 tool 相同，供 handleOfflineToolCall 分发。
 */
var OFFLINE_TOOLS = [
    {
        name: 'prefab_query',
        description: '[offline] 不需要 Cocos 编辑器运行。查询 .prefab 或 .scene 文件节点树、单节点详情或组件字段。\n' +
            'selector.type 可选：\n' +
            '  tree（默认）→ 精简节点树（withComps=true 展开组件字段）\n' +
            '  node → { name, withComps? } 按名称查单节点详情\n' +
            '  find → { nodeType } 返回所有匹配 __type__ 的元素 id 列表\n' +
            '  field → { name, comp, field } 查单组件单字段\n' +
            '  overrides → 列 stub 节点 overrides',
        inputSchema: {
            type: 'object',
            properties: {
                filePath: {
                    type: 'string',
                    description: '.prefab 或 .scene 文件的绝对路径，如 /path/to/HomeUI.prefab',
                },
                selector: {
                    type: 'object',
                    description: '查询选择器，不传时默认 type="tree"',
                    properties: {
                        type: { type: 'string', enum: ['tree', 'node', 'find', 'field', 'overrides'] },
                        name: { type: 'string', description: 'selector.type="node"/"field" 时必填' },
                        nodeType: { type: 'string', description: 'selector.type="find" 时必填，如 "cc.Label"' },
                        comp: { type: 'string', description: 'selector.type="field" 时必填，如 "cc.UITransform"' },
                        field: { type: 'string', description: 'selector.type="field" 时必填，如 "_anchorPoint"' },
                        withComps: { type: 'boolean', description: 'tree/node 模式下是否展开组件字段详情' },
                    },
                },
            },
            required: ['filePath'],
        },
    },
    {
        name: 'prefab_edit',
        description: '[offline] 不需要 Cocos 编辑器运行。声明式批量编辑 .prefab 或 .scene 文件，全部 op 成功后一次性落盘。\n' +
            '支持 dryRun=true 预演（不写盘，返回字段级 diff）。\n' +
            '常用 op：add-node({parent,node:{name,lpos?,components?}}), add-component({node,componentType,props?}), ' +
            'set-component-ref({node,componentType,property,refNode,refType?}), set-component-field({node,componentType,property,value}), ' +
            'set-size/set-position/set-anchor/set-label/set-sprite/set-sprite-frame/set-button/set-editbox/set-node-color/set-opacity。\n' +
            '节点定位支持名称字符串、{ id: N } 或 { path: "A/B/C" }。',
        inputSchema: {
            type: 'object',
            properties: {
                filePath: {
                    type: 'string',
                    description: '.prefab 或 .scene 文件的绝对路径',
                },
                ops: {
                    type: 'array',
                    description: 'op 描述数组，参考 skills/cocos-mcp-control/references/operations.md',
                    items: {
                        type: 'object',
                        properties: {
                            op: { type: 'string' },
                            node: {},
                        },
                        required: ['op'],
                    },
                },
                dryRun: {
                    type: 'boolean',
                    description: '可选：true 时不写盘，仅返回模拟结果与字段级 diff',
                },
                projectRoot: {
                    type: 'string',
                    description: '可选：项目根目录绝对路径（filePath 不在项目目录内时必填）',
                },
            },
            required: ['filePath', 'ops'],
        },
    },
    {
        name: 'prefab_batch',
        description: '[offline] 不需要 Cocos 编辑器运行。从 JSON 文件读取 ops 后批量编辑 .prefab 或 .scene。\n' +
            '支持 dryRun=true 预演（不写盘，返回字段级 diff）。\n' +
            'opsJsonPath 指向一个 JSON 文件，内容为 op 数组（与 prefab_edit 的 ops 格式相同）。\n' +
            '两个路径均必须为绝对路径。',
        inputSchema: {
            type: 'object',
            properties: {
                filePath: {
                    type: 'string',
                    description: '.prefab 或 .scene 文件的绝对路径',
                },
                opsJsonPath: {
                    type: 'string',
                    description: 'ops JSON 文件的绝对路径',
                },
                dryRun: {
                    type: 'boolean',
                    description: '可选：true 时不写盘，仅返回模拟结果与字段级 diff',
                },
                projectRoot: {
                    type: 'string',
                    description: '可选：项目根目录绝对路径（filePath 不在项目目录内时必填）',
                },
            },
            required: ['filePath', 'opsJsonPath'],
        },
    },
    {
        name: 'prefab_create',
        description: '[offline] 不需要 Cocos 编辑器运行。从零创建空白 CC3 prefab（root 节点 + UITransform，可选 sp.Skeleton）及配套 .prefab.meta。\n' +
            '支持 dryRun=true 预览生成的 prefab 与 meta JSON 而不写盘。',
        inputSchema: {
            type: 'object',
            properties: {
                filePath: {
                    type: 'string',
                    description: '目标 .prefab 文件的绝对路径（无 .prefab 后缀会自动补全）',
                },
                name: {
                    type: 'string',
                    description: '可选：根节点名（默认取文件名去 .prefab）',
                },
                width: {
                    type: 'number',
                    description: '可选：根节点 UITransform 宽度（默认普通 750，含 spine 100）',
                },
                height: {
                    type: 'number',
                    description: '可选：根节点 UITransform 高度（默认普通 200，含 spine 100）',
                },
                addSpine: {
                    type: 'string',
                    description: '可选：在根节点挂载 sp.Skeleton 并指向指定的 .skel 资产 UUID',
                },
                dryRun: {
                    type: 'boolean',
                    description: '可选：true 时不写盘，返回生成的 prefab 与 meta 预览',
                },
            },
            required: ['filePath'],
        },
    },
];

// ── Tool 名称集合（用于快速判断是否是 offline tool）──────────────

var OFFLINE_TOOL_NAMES = new Set(OFFLINE_TOOLS.map(function (t) { return t.name; }));

/**
 * 判断 name 是否是 offline tool
 * @param {string} name
 * @returns {boolean}
 */
function isOfflineTool(name) {
    return OFFLINE_TOOL_NAMES.has(name);
}

// ── Tool 调用处理 ───────────────────────────────────────────────

/**
 * 处理 offline tool 调用，返回 MCP content 对象。
 *
 * @param {string} name   tool 名称
 * @param {object} args   tool 参数
 * @returns {{ content: Array }}
 */
async function handleOfflineToolCall(name, args) {
    var cli = getCli();

    if (name === 'prefab_query') {
        requireAbsolutePath(args.filePath, 'prefab_query');
        var result = cli.queryPrefab(args.filePath, args.selector);
        return {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
    }

    if (name === 'prefab_edit') {
        requireAbsolutePath(args.filePath, 'prefab_edit');
        if (!Array.isArray(args.ops) || args.ops.length === 0) {
            throw new Error('[prefab_edit] ops 必须是非空数组');
        }
        var editOpts = {
            dryRun: !!args.dryRun,
            projectRoot: args.projectRoot,
        };
        var editResult = cli.editPrefab(args.filePath, args.ops, editOpts);
        return {
            content: [{ type: 'text', text: JSON.stringify(editResult, null, 2) }],
        };
    }

    if (name === 'prefab_batch') {
        requireAbsolutePath(args.filePath, 'prefab_batch');
        requireAbsolutePath(args.opsJsonPath, 'prefab_batch');
        var opsRaw = fs.readFileSync(args.opsJsonPath, 'utf-8');
        var ops;
        try {
            ops = JSON.parse(opsRaw);
        } catch (e) {
            throw new Error('[prefab_batch] opsJsonPath 解析失败: ' + e.message);
        }
        if (!Array.isArray(ops) || ops.length === 0) {
            throw new Error('[prefab_batch] opsJsonPath 文件内容必须是非空数组');
        }
        var batchOpts = {
            dryRun: !!args.dryRun,
            projectRoot: args.projectRoot,
        };
        var batchResult = cli.editPrefab(args.filePath, ops, batchOpts);
        return {
            content: [{ type: 'text', text: JSON.stringify(batchResult, null, 2) }],
        };
    }

    if (name === 'prefab_create') {
        requireAbsolutePath(args.filePath, 'prefab_create');
        var createResult = cli.createPrefab(args.filePath, {
            name: args.name,
            width: args.width,
            height: args.height,
            addSpine: args.addSpine,
            dryRun: !!args.dryRun,
        });
        return {
            content: [{ type: 'text', text: JSON.stringify(createResult, null, 2) }],
        };
    }

    throw new Error('offline-tools: 未知 tool "' + name + '"');
}

module.exports = {
    OFFLINE_TOOLS: OFFLINE_TOOLS,
    isOfflineTool: isOfflineTool,
    handleOfflineToolCall: handleOfflineToolCall,
    requireAbsolutePath: requireAbsolutePath,
};

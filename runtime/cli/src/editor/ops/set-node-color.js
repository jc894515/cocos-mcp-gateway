// set-node-color: 设置节点渲染组件（UIRenderer）的 _color
// Cocos Creator 3.x 中颜色属于渲染组件（cc.Sprite / cc.Label / cc.RichText / cc.Graphics / sp.Skeleton 等）而非 cc.Node。
// op: {
//   op: 'set-node-color',
//   node,
//   r?: number (0-255)
//   g?: number (0-255)
//   b?: number (0-255)
//   a?: number (0-255)
// }
//
// 示例：{ op:'set-node-color', node:'btnClose', a:0 }   // 渲染组件全透明
//       { op:'set-node-color', node:'bg', r:255, g:200, b:100, a:255 }

'use strict';

const { resolveNode, isStub, findComponent } = require('../helpers.js');

const RENDERER_COMPONENT_TYPES = [
  'cc.Sprite',
  'cc.Label',
  'cc.RichText',
  'cc.Graphics',
  'cc.Mask',
  'sp.Skeleton',
  'dragonBones.ArmatureDisplay',
];

function _findColorTargetComponent(elements, node) {
  for (const type of RENDERER_COMPONENT_TYPES) {
    const comp = findComponent(elements, node, type);
    if (comp) return comp;
  }
  // 兼容自定义 UIRenderer 子类（如挂载了序列化 _color 字段的组件）
  if (Array.isArray(node._components)) {
    for (const compRef of node._components) {
      if (typeof compRef.__id__ !== 'number') continue;
      const comp = elements[compRef.__id__];
      if (comp && comp._color && typeof comp._color === 'object') {
        return comp;
      }
    }
  }
  return null;
}

function execSetNodeColor(prefabData, op) {
  const { elements } = prefabData;
  const { node: nodeSelector, r, g, b, a } = op;

  if (r === undefined && g === undefined && b === undefined && a === undefined) {
    throw new Error(`editPrefab [set-node-color]: 至少提供一个分量（r/g/b/a）`);
  }

  const { node, nodeId } = resolveNode(prefabData, nodeSelector, 'set-node-color');
  if (isStub(elements, node)) {
    throw new Error(`editPrefab [set-node-color]: 节点是 stub，请用 set-nested-component-field 改组件颜色分量`);
  }

  const targetComp = _findColorTargetComponent(elements, node);
  if (!targetComp) {
    throw new Error(
      `editPrefab [set-node-color]: 节点 "${node._name}" 上未找到渲染组件（cc.Sprite / cc.Label / cc.RichText / cc.Graphics / sp.Skeleton 等）。` +
      `Cocos Creator 3.x 颜色位于渲染组件 _color 上；若需整棵子树透明，请使用 cc.UIOpacity 的 _opacity`
    );
  }

  if (!targetComp._color || typeof targetComp._color !== 'object') {
    targetComp._color = { __type__: 'cc.Color', r: 255, g: 255, b: 255, a: 255 };
  }
  if (r !== undefined) targetComp._color.r = r;
  if (g !== undefined) targetComp._color.g = g;
  if (b !== undefined) targetComp._color.b = b;
  if (a !== undefined) targetComp._color.a = a;

  return nodeId;
}

module.exports = { execSetNodeColor };

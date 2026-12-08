// set-opacity: 设置节点 cc.UIOpacity._opacity（控制整棵子树透明度，0-255）
// 若节点尚未挂载 cc.UIOpacity 组件，自动为其添加（兼容 .prefab 与 .scene）。
// op: {
//   op: 'set-opacity',
//   node,
//   opacity: number (0-255)
// }

'use strict';

const { ref, makeCompPrefabInfo } = require('../../primitives.js');
const { resolveNode, isStub, findComponent } = require('../helpers.js');
const { collectExistingFileIds, uniqueFileId } = require('../id-utils.js');

function execSetOpacity(prefabData, op) {
  const { elements } = prefabData;
  const { node: nodeSelector, opacity } = op;

  if (typeof opacity !== 'number' || !Number.isFinite(opacity) || opacity < 0 || opacity > 255) {
    throw new Error(`editPrefab [set-opacity]: opacity 必须是 0-255 之间的数字，收到: ${JSON.stringify(opacity)}`);
  }

  const { node, nodeId } = resolveNode(prefabData, nodeSelector, 'set-opacity');
  if (isStub(elements, node)) {
    throw new Error(`editPrefab [set-opacity]: 节点是 stub，请用 set-nested-component-field 改 cc.UIOpacity 的 _opacity`);
  }

  let comp = findComponent(elements, node, 'cc.UIOpacity');
  if (!comp) {
    let seed = 'unknown';
    if (node._prefab && typeof node._prefab.__id__ === 'number') {
      const pi = elements[node._prefab.__id__];
      if (pi && pi.fileId) seed = pi.fileId;
    } else if (node._id) {
      seed = node._id;
    }
    const existingFileIds = collectExistingFileIds(elements);
    const compFileId = uniqueFileId(`${seed}#addComp#cc.UIOpacity`, existingFileIds);

    const isSceneComp = !!prefabData.isScene && !node._prefab;
    const compId = elements.length;
    const cpiId = compId + 1;

    comp = {
      __type__: 'cc.UIOpacity',
      _name: '',
      _objFlags: 0,
      __editorExtras__: {},
      node: ref(nodeId),
      _enabled: true,
      __prefab: isSceneComp ? null : ref(cpiId),
      _opacity: Math.round(opacity),
      _id: isSceneComp ? compFileId : '',
    };

    elements.push(comp);
    if (!isSceneComp) {
      elements.push(makeCompPrefabInfo(compFileId));
    }

    if (!Array.isArray(node._components)) {
      node._components = [];
    }
    node._components.push(ref(compId));
  } else {
    comp._opacity = Math.round(opacity);
  }

  return nodeId;
}

module.exports = { execSetOpacity };

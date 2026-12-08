// ============================================================
// create-prefab.js — 创建空白 CC3 prefab（root + UITransform，可选 sp.Skeleton）+ .prefab.meta
// 供 CLI create-cmd.js 与 MCP offline tool prefab_create 共同复用。
// ============================================================

'use strict';

const fs = require('fs');
const path = require('path');
const { deterministicUUID, deterministicFileId } = require('./id.js');
const {
  makePrefabRoot,
  makeNode,
  makeUITransform,
  makePrefabInfo,
  makeCompPrefabInfo,
  makeSpSkeleton,
} = require('./primitives.js');

/**
 * 创建最小 CC3 prefab 及配套 .prefab.meta
 *
 * @param {string} outputPath
 * @param {object} [options]
 * @param {string} [options.name]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @param {string} [options.addSpine]
 * @param {boolean} [options.dryRun]
 * @returns {{ created: boolean, dryRun: boolean, prefabPath: string, metaPath: string, name: string, width: number, height: number, uuid: string, data?: object[], meta?: object }}
 */
function createPrefab(outputPath, options) {
  if (typeof outputPath !== 'string' || outputPath.length === 0) {
    throw new Error('createPrefab: outputPath 必须是非空字符串');
  }
  const opts = options || {};
  const prefabPath = outputPath.endsWith('.prefab') ? outputPath : outputPath + '.prefab';
  const metaPath = prefabPath + '.meta';
  const name = opts.name || path.basename(prefabPath, '.prefab');
  const spineSkelUuid = opts.addSpine || null;

  const width = typeof opts.width === 'number' && Number.isFinite(opts.width)
    ? opts.width
    : (spineSkelUuid ? 100 : 750);
  const height = typeof opts.height === 'number' && Number.isFinite(opts.height)
    ? opts.height
    : (spineSkelUuid ? 100 : 200);
  const dryRun = !!opts.dryRun;

  const seed = `create-prefab:${name}`;
  const prefabUuid = deterministicUUID(`${seed}:uuid`);
  const rootFileId = deterministicFileId(`${seed}:root:fid`);
  const uitransformFileId = deterministicFileId(`${seed}:uitransform:fid`);

  let data;
  if (spineSkelUuid) {
    const spineFileId = deterministicFileId(`${seed}:sp.Skeleton:fid`);
    data = [
      makePrefabRoot({ name, rootId: 1 }),
      makeNode({ name, componentIds: [2, 4], prefabId: 6 }),
      makeUITransform({ nodeId: 1, width, height, prefabInfoId: 3 }),
      makeCompPrefabInfo(uitransformFileId),
      makeSpSkeleton({ nodeId: 1, skeletonUuid: spineSkelUuid, prefabInfoId: 5 }),
      makeCompPrefabInfo(spineFileId),
      makePrefabInfo({ rootId: 1, fileId: rootFileId, assetId: 0 }),
    ];
  } else {
    data = [
      makePrefabRoot({ name, rootId: 1 }),
      makeNode({ name, componentIds: [2], prefabId: 4 }),
      makeUITransform({ nodeId: 1, width, height, prefabInfoId: 3 }),
      makeCompPrefabInfo(uitransformFileId),
      makePrefabInfo({ rootId: 1, fileId: rootFileId, assetId: 0 }),
    ];
  }

  const meta = {
    ver: '1.1.50',
    importer: 'prefab',
    imported: true,
    uuid: prefabUuid,
    files: ['.json'],
    subMetas: {},
    userData: { syncNodeName: name },
  };

  if (dryRun) {
    return {
      created: false,
      dryRun: true,
      prefabPath,
      metaPath,
      name,
      width,
      height,
      uuid: prefabUuid,
      data,
      meta,
    };
  }

  const dir = path.dirname(prefabPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(prefabPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');

  return {
    created: true,
    dryRun: false,
    prefabPath,
    metaPath,
    name,
    width,
    height,
    uuid: prefabUuid,
  };
}

module.exports = { createPrefab };

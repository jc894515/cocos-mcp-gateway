'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const { resolveClassIdByName, clearCache } = require(path.join(root, 'runtime', 'cli', 'src', 'classid-resolver.js'));
const { compressUuid } = require(path.join(root, 'runtime', 'cli', 'src', 'id.js'));
const offline = require(path.join(root, 'runtime', 'router', 'src', 'offline-tools.js'));
const { createEditorBridge } = require(path.join(root, 'extension', 'server', 'editor-bridge.js'));

test('#1 ClassIdResolver scans all assets/ subdirectories even when assets/Scripts exists', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-all-assets-'));
  t.after(() => {
    clearCache();
    fs.rmSync(temp, { recursive: true, force: true });
  });

  const scriptsDir = path.join(temp, 'assets', 'Scripts');
  const kitDir = path.join(temp, 'assets', 'MapleStarKit', 'Scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(kitDir, { recursive: true });
  fs.writeFileSync(path.join(temp, 'package.json'), JSON.stringify({ name: 'multi-dir' }));

  const uuidMain = 'aaaaaaaa-1111-4222-8333-444444444444';
  const uuidKit = 'bbbbbbbb-1111-4222-8333-444444444444';
  fs.writeFileSync(path.join(scriptsDir, 'Main.ts'), '@ccclass(`MainComp`)\nexport class MainComp {}\n');
  fs.writeFileSync(path.join(scriptsDir, 'Main.ts.meta'), JSON.stringify({ uuid: uuidMain }));
  fs.writeFileSync(path.join(kitDir, 'Kit.ts'), '@ccclass(`KitComp`)\nexport class KitComp {}\n');
  fs.writeFileSync(path.join(kitDir, 'Kit.ts.meta'), JSON.stringify({ uuid: uuidKit }));

  clearCache();
  assert.equal(resolveClassIdByName('MainComp', scriptsDir), compressUuid(uuidMain));
  assert.equal(resolveClassIdByName('KitComp', scriptsDir), compressUuid(uuidKit));
});

test('#3 & #4 & #6 MCP offline tools support prefab_create, dryRun (no disk write), and set-opacity', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-offline-enh-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));

  const prefabPath = path.join(temp, 'NewPanel.prefab');

  // #4 prefab_create dryRun -> does not touch disk
  const dryCreate = await offline.handleOfflineToolCall('prefab_create', {
    filePath: prefabPath,
    width: 600,
    height: 400,
    dryRun: true,
  });
  const dryCreateJson = JSON.parse(dryCreate.content[0].text);
  assert.equal(dryCreateJson.dryRun, true);
  assert.equal(dryCreateJson.created, false);
  assert.equal(fs.existsSync(prefabPath), false);

  // #4 prefab_create actual write
  const created = await offline.handleOfflineToolCall('prefab_create', {
    filePath: prefabPath,
    width: 600,
    height: 400,
  });
  const createdJson = JSON.parse(created.content[0].text);
  assert.equal(createdJson.created, true);
  assert.equal(fs.existsSync(prefabPath), true);
  assert.equal(fs.existsSync(prefabPath + '.meta'), true);

  const beforeDisk = fs.readFileSync(prefabPath, 'utf8');

  // #3 prefab_edit dryRun=true -> returns diff and leaves disk byte-for-byte identical
  const dryEdit = await offline.handleOfflineToolCall('prefab_edit', {
    filePath: prefabPath,
    ops: [{ op: 'set-opacity', node: 'NewPanel', opacity: 128 }],
    dryRun: true,
  });
  const dryEditJson = JSON.parse(dryEdit.content[0].text);
  assert.equal(dryEditJson.dryRun, true);
  assert.equal(dryEditJson.changed, false);
  assert.ok(Array.isArray(dryEditJson.diff) && dryEditJson.diff.length > 0);
  assert.equal(fs.readFileSync(prefabPath, 'utf8'), beforeDisk);

  // #3 prefab_batch dryRun=true -> returns diff and leaves disk identical
  const opsPath = path.join(temp, 'ops.json');
  fs.writeFileSync(opsPath, JSON.stringify([{ op: 'set-opacity', node: 'NewPanel', opacity: 180 }]));
  const dryBatch = await offline.handleOfflineToolCall('prefab_batch', {
    filePath: prefabPath,
    opsJsonPath: opsPath,
    dryRun: true,
  });
  const dryBatchJson = JSON.parse(dryBatch.content[0].text);
  assert.equal(dryBatchJson.dryRun, true);
  assert.equal(dryBatchJson.changed, false);
  assert.equal(fs.readFileSync(prefabPath, 'utf8'), beforeDisk);

  // #6 set-opacity actual write: attaches cc.UIOpacity, then updates existing cc.UIOpacity
  await offline.handleOfflineToolCall('prefab_edit', {
    filePath: prefabPath,
    ops: [
      { op: 'set-opacity', node: 'NewPanel', opacity: 180 },
      { op: 'set-opacity', node: 'NewPanel', opacity: 90 },
    ],
  });
  const saved = JSON.parse(fs.readFileSync(prefabPath, 'utf8'));
  const uiOpacities = saved.filter(el => el && el.__type__ === 'cc.UIOpacity');
  assert.equal(uiOpacities.length, 1);
  assert.equal(uiOpacities[0]._opacity, 90);
});

test('#5 offline prefab_query and prefab_edit support .scene files with null _prefab/__prefab', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-scene-edit-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));

  const scenePath = path.join(temp, 'Test.scene');
  const sceneData = [
    { __type__: 'cc.SceneAsset', _name: 'Test', scene: { __id__: 1 } },
    { __type__: 'cc.Scene', _name: 'Test', _parent: null, _children: [{ __id__: 2 }], _active: true, _components: [], _prefab: null },
    { __type__: 'cc.Node', _name: 'Canvas', _parent: { __id__: 1 }, _children: [], _active: true, _components: [], _prefab: null, _id: 'canvas01' },
  ];
  fs.writeFileSync(scenePath, JSON.stringify(sceneData, null, 2));

  const treeRes = await offline.handleOfflineToolCall('prefab_query', { filePath: scenePath });
  const tree = JSON.parse(treeRes.content[0].text);
  assert.equal(tree.name, 'Test');
  assert.equal(tree.type, 'cc.Scene');
  assert.equal(tree.children[0].name, 'Canvas');

  await offline.handleOfflineToolCall('prefab_edit', {
    filePath: scenePath,
    ops: [
      { op: 'add-node', parent: 'Canvas', node: { name: 'HudRoot', components: ['UITransform'] } },
      { op: 'set-opacity', node: 'HudRoot', opacity: 200 },
    ],
  });

  const saved = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
  const hud = saved.find(el => el && el.__type__ === 'cc.Node' && el._name === 'HudRoot');
  assert.ok(hud);
  assert.equal(hud._prefab, null);
  assert.ok(typeof hud._id === 'string' && hud._id.length > 0);
  const uiOpacity = saved.find(el => el && el.__type__ === 'cc.UIOpacity');
  assert.ok(uiOpacity);
  assert.equal(uiOpacity.__prefab, null);
  assert.equal(uiOpacity._opacity, 200);
  // No PrefabInfo or CompPrefabInfo created in .scene
  assert.equal(saved.filter(el => el && (el.__type__ === 'cc.PrefabInfo' || el.__type__ === 'cc.CompPrefabInfo')).length, 0);
});

test('#8 EditorBridge returns clear parameter validation error listing missing, received, and known keys', async () => {
  const bridge = createEditorBridge({
    tools: [
      {
        name: 'asset_query_info',
        inputSchema: {
          type: 'object',
          properties: { urlOrUUID: { type: 'string' } },
          required: ['urlOrUUID'],
        },
        handler: async () => {
          throw new Error('should not reach handler');
        },
      },
    ],
  });

  const resp = await bridge.dispatch({
    jsonrpc: '2.0',
    id: 1,
    method: 'bridge/invoke',
    params: {
      name: 'asset_query_info',
      arguments: { url: 'db://assets/foo.png' },
    },
  });

  assert.equal(resp.result.isError, true);
  const text = resp.result.content[0].text;
  assert.match(text, /缺少必填字段 "urlOrUUID"/);
  assert.match(text, /已传入: \[url\]/);
  assert.match(text, /已知参数: \[urlOrUUID\]/);
});

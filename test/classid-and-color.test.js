'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const { resolveClassIdByName, clearCache } = require(path.join(root, 'runtime', 'cli', 'src', 'classid-resolver.js'));
const { editPrefab } = require(path.join(root, 'runtime', 'cli', 'src', 'editor', 'index.js'));
const { compressUuid } = require(path.join(root, 'runtime', 'cli', 'src', 'id.js'));

test('ClassIdResolver scans .ts cross-platform without shell find and supports single/double/backtick @ccclass', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-classid-'));
  t.after(() => {
    clearCache();
    fs.rmSync(temp, { recursive: true, force: true });
  });

  const scriptsDir = path.join(temp, 'assets', 'Scripts', 'Panel');
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.writeFileSync(path.join(temp, 'package.json'), JSON.stringify({ name: 'test-proj' }));

  const uuidSingle = '11111111-2222-4333-8444-555555555555';
  const uuidDouble = '22222222-3333-4444-8555-666666666666';
  const uuidBacktick = '33333333-4444-4555-8666-777777777777';
  const uuidDts = '44444444-5555-4666-8777-888888888888';

  fs.writeFileSync(path.join(scriptsDir, 'Single.ts'), "@ccclass('SinglePanel')\nexport class SinglePanel {}\n");
  fs.writeFileSync(path.join(scriptsDir, 'Single.ts.meta'), JSON.stringify({ uuid: uuidSingle }));

  fs.writeFileSync(path.join(scriptsDir, 'Double.ts'), '@ccclass("DoublePanel")\nexport class DoublePanel {}\n');
  fs.writeFileSync(path.join(scriptsDir, 'Double.ts.meta'), JSON.stringify({ uuid: uuidDouble }));

  fs.writeFileSync(path.join(scriptsDir, 'Backtick.ts'), '@ccclass(`BacktickPanel`)\nexport class BacktickPanel {}\n');
  fs.writeFileSync(path.join(scriptsDir, 'Backtick.ts.meta'), JSON.stringify({ uuid: uuidBacktick }));

  fs.writeFileSync(path.join(scriptsDir, 'Ignored.d.ts'), "@ccclass('IgnoredDts')\nexport declare class IgnoredDts {}\n");
  fs.writeFileSync(path.join(scriptsDir, 'Ignored.d.ts.meta'), JSON.stringify({ uuid: uuidDts }));

  clearCache();
  assert.equal(resolveClassIdByName('SinglePanel', scriptsDir), compressUuid(uuidSingle));
  assert.equal(resolveClassIdByName('DoublePanel', scriptsDir), compressUuid(uuidDouble));
  assert.equal(resolveClassIdByName('BacktickPanel', scriptsDir), compressUuid(uuidBacktick));
  assert.equal(resolveClassIdByName('IgnoredDts', scriptsDir), null);
});

test('set-node-color writes _color to UIRenderer component (cc.Sprite / cc.Label) instead of cc.Node', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-color-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));

  const prefabPath = path.join(temp, 'Sample.prefab');
  const prefab = [
    { __type__: 'cc.Prefab', _name: 'Sample', data: { __id__: 1 } },
    {
      __type__: 'cc.Node',
      _name: 'Sample',
      _parent: null,
      _children: [{ __id__: 2 }, { __id__: 4 }, { __id__: 6 }],
      _components: [],
      _prefab: { __id__: 7 }
    },
    {
      __type__: 'cc.Node',
      _name: 'BgSprite',
      _parent: { __id__: 1 },
      _children: [],
      _components: [{ __id__: 3 }],
      _prefab: { __id__: 8 }
    },
    { __type__: 'cc.Sprite', node: { __id__: 2 }, _enabled: true },
    {
      __type__: 'cc.Node',
      _name: 'Txt_Title',
      _parent: { __id__: 1 },
      _children: [],
      _components: [{ __id__: 5 }],
      _prefab: { __id__: 9 }
    },
    { __type__: 'cc.Label', node: { __id__: 4 }, _enabled: true, _color: { __type__: 'cc.Color', r: 255, g: 255, b: 255, a: 255 } },
    {
      __type__: 'cc.Node',
      _name: 'EmptyGroup',
      _parent: { __id__: 1 },
      _children: [],
      _components: [],
      _prefab: { __id__: 10 }
    },
    { __type__: 'cc.PrefabInfo', root: { __id__: 1 }, asset: { __id__: 0 }, fileId: 'root' },
    { __type__: 'cc.PrefabInfo', root: { __id__: 1 }, asset: { __id__: 0 }, fileId: 'c1' },
    { __type__: 'cc.PrefabInfo', root: { __id__: 1 }, asset: { __id__: 0 }, fileId: 'c2' },
    { __type__: 'cc.PrefabInfo', root: { __id__: 1 }, asset: { __id__: 0 }, fileId: 'c3' }
  ];
  fs.writeFileSync(prefabPath, JSON.stringify(prefab, null, 2));

  const res = editPrefab(prefabPath, [
    { op: 'set-node-color', node: 'BgSprite', r: 10, g: 20, b: 30, a: 180 },
    { op: 'set-node-color', node: 'Txt_Title', r: 255, g: 200, b: 80 }
  ]);
  assert.equal(res.opsApplied, 2);

  const saved = JSON.parse(fs.readFileSync(prefabPath, 'utf8'));
  // cc.Node itself should NOT receive _color
  assert.equal(saved[2]._color, undefined);
  assert.equal(saved[4]._color, undefined);
  // cc.Sprite & cc.Label components SHOULD receive _color
  assert.deepEqual(saved[3]._color, { __type__: 'cc.Color', r: 10, g: 20, b: 30, a: 180 });
  assert.deepEqual(saved[5]._color, { __type__: 'cc.Color', r: 255, g: 200, b: 80, a: 255 });

  // Node without any renderer component throws a clear error
  assert.throws(
    () => editPrefab(prefabPath, [{ op: 'set-node-color', node: 'EmptyGroup', a: 128 }]),
    /未找到渲染组件/
  );
});

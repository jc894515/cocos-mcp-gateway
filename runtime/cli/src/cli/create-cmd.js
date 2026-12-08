// ============================================================
// cli/create-cmd.js — create-prefab 子命令
//
// 用法：
//   cocos-mcp-cli create-prefab <output-path>
//     [--name <name>] [--width <w>] [--height <h>]
//     [--add-spine <skel-uuid>] [--dry-run]
// ============================================================

'use strict';

const { createPrefab } = require('../create-prefab.js');

function die(msg) {
  process.stderr.write('Error: ' + msg + '\n');
  process.exit(1);
}

function cmdCreatePrefab(argv) {
  let outputPath = null;
  let name = null;
  let width = undefined;
  let height = undefined;
  let dryRun = false;
  let spineSkelUuid = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--name') {
      name = argv[++i];
      if (!name) die('--name 需要一个值');
    } else if (arg === '--width') {
      width = Number(argv[++i]);
      if (isNaN(width)) die('--width 必须是数字');
    } else if (arg === '--height') {
      height = Number(argv[++i]);
      if (isNaN(height)) die('--height 必须是数字');
    } else if (arg === '--add-spine') {
      spineSkelUuid = argv[++i];
      if (!spineSkelUuid) die('--add-spine 需要一个 .skel 资产 UUID');
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (!arg.startsWith('--')) {
      if (outputPath !== null) die('多余的位置参数: ' + arg);
      outputPath = arg;
    } else {
      die(`未知参数 "${arg}"`);
    }
  }

  if (!outputPath) {
    die('用法: create-prefab <output-path> [--name <name>] [--width <w>] [--height <h>] [--add-spine <skel-uuid>] [--dry-run]');
  }

  const res = createPrefab(outputPath, {
    name,
    width,
    height,
    addSpine: spineSkelUuid,
    dryRun,
  });

  if (dryRun) {
    process.stdout.write('=== PREFAB ===\n');
    process.stdout.write(JSON.stringify(res.data, null, 2) + '\n');
    process.stdout.write('\n=== META ===\n');
    process.stdout.write(JSON.stringify(res.meta, null, 2) + '\n');
    return;
  }

  process.stdout.write(`created: ${res.prefabPath}\n`);
  process.stdout.write(`created: ${res.metaPath}\n`);
}

module.exports = { cmdCreatePrefab };

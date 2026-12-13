'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const portalToken = require('../../app/util/portalToken.js');
const { detectGpus, describeGpus } = require('../../app/util/linuxGpu.js');

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the screen-sharing token lives beside options.ini and the old one moves there once', (t) => {
  const userData = tempDir(t, 'aw-ud-');
  const home = tempDir(t, 'aw-home-');
  fs.writeFileSync(path.join(home, portalToken.LEGACY_NAME), 'restore-me');
  const file = portalToken.prepare(userData, { home });
  assert.equal(file, path.join(userData, 'cfg', 'portal-restore-token'));
  assert.equal(fs.readFileSync(file, 'utf8'), 'restore-me');
  assert.equal(fs.existsSync(path.join(home, portalToken.LEGACY_NAME)), false);

  fs.writeFileSync(path.join(home, portalToken.LEGACY_NAME), 'older');
  portalToken.prepare(userData, { home });
  assert.equal(fs.readFileSync(file, 'utf8'), 'restore-me', 'a token already in place wins');
});

test('only our own small token file is ever deleted', (t) => {
  const dir = tempDir(t, 'aw-tok-');
  const file = path.join(dir, 'portal-restore-token');
  assert.equal(portalToken.forget(file), false, 'nothing there');
  fs.mkdirSync(file);
  assert.equal(portalToken.forget(file), false, 'a folder stays');
  fs.rmdirSync(file);
  fs.writeFileSync(file, 'x'.repeat(5000));
  assert.equal(portalToken.forget(file), false, 'not a token');
  fs.writeFileSync(file, 'token');
  assert.equal(portalToken.forget(file), true);
  assert.equal(fs.existsSync(file), false);
});

test('render nodes are described by vendor, product, PCI id and driver', (t) => {
  const sys = tempDir(t, 'aw-drm-');
  const node = (name, files) => {
    const device = path.join(sys, name, 'device');
    fs.mkdirSync(device, { recursive: true });
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(device, file), `${text}\n`);
  };
  node('renderD129', { vendor: '0x10de', device: '0x2684', uevent: 'DRIVER=nvidia\nPCI_ID=10DE:2684' });
  node('renderD128', { vendor: '0x1002', device: '0x73BF', uevent: 'DRIVER=amdgpu', product_name: 'Radeon RX 6800' });
  fs.mkdirSync(path.join(sys, 'card0'));
  const gpus = detectGpus({ sysDrm: sys });
  assert.deepEqual(
    gpus.map((gpu) => [gpu.node, gpu.vendor, gpu.pciId, gpu.driver]),
    [
      ['renderD128', 'amd', '1002:73bf', 'amdgpu'],
      ['renderD129', 'nvidia', '10de:2684', 'nvidia'],
    ]
  );
  assert.equal(describeGpus(gpus), 'amd Radeon RX 6800 1002:73bf amdgpu (renderD128); nvidia 10de:2684 nvidia (renderD129)');
  assert.equal(describeGpus(detectGpus({ sysDrm: path.join(sys, 'missing') })), 'no GPU render node found');
});

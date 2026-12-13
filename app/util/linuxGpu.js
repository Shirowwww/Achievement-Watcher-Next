'use strict';

const fs = require('fs');
const path = require('path');

/*
  The GPUs the kernel exposes as render nodes, for the log when a recording engine is chosen: which
  vendor encodes (VA-API on AMD and Intel, NVENC on NVIDIA) is the first question when a clip fails.
  Read from sysfs only; nothing is opened on the device.
*/

const VENDORS = { '0x1002': 'amd', '0x8086': 'intel', '0x10de': 'nvidia' };

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

function driverOf(deviceDir) {
  const fromUevent = /^DRIVER=(.+)$/m.exec(readText(path.join(deviceDir, 'uevent')));
  if (fromUevent) return fromUevent[1].trim();
  try {
    return path.basename(fs.readlinkSync(path.join(deviceDir, 'driver')));
  } catch {
    return '';
  }
}

function detectGpus({ sysDrm = '/sys/class/drm' } = {}) {
  let names;
  try {
    names = fs.readdirSync(sysDrm).filter((name) => /^renderD\d+$/.test(name));
  } catch {
    return [];
  }
  return names
    .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)))
    .map((name) => {
      const device = path.join(sysDrm, name, 'device');
      const vendorId = readText(path.join(device, 'vendor')).toLowerCase();
      const deviceId = readText(path.join(device, 'device')).toLowerCase();
      // amdgpu names the product on recent boards; elsewhere the PCI id stands in.
      const product = readText(path.join(device, 'product_name'));
      return {
        node: name,
        vendor: VENDORS[vendorId] || 'unknown',
        pciId: vendorId && deviceId ? `${vendorId.replace(/^0x/, '')}:${deviceId.replace(/^0x/, '')}` : '',
        driver: driverOf(device),
        name: product,
      };
    });
}

function describeGpus(gpus) {
  if (!gpus.length) return 'no GPU render node found';
  return gpus.map((gpu) => [gpu.vendor, gpu.name, gpu.pciId, gpu.driver, `(${gpu.node})`].filter(Boolean).join(' ')).join('; ');
}

module.exports = { detectGpus, describeGpus };

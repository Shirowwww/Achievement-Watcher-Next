'use strict';

/*
  Tiny read-only PE helpers: exeArch() → 'x64'|'x86'|null, isExecutableImage() and detectSteamStub()
  → boolean. Pure header reads shared by the auto-fix, the right-click fix and exe detection.
*/

const crypto = require('crypto');
const fs = require('fs');

// Read a PE executable's machine type from its COFF header → 'x64' | 'x86' | null. Used to pick the
// matching GBE Fork steam_api DLL architecture. Pure header read, no execution.
function exeArch(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const head = Buffer.alloc(64);
    fs.readSync(fd, head, 0, 64, 0);
    if (head.readUInt16LE(0) !== 0x5a4d) return null; // 'MZ'
    const peOff = head.readUInt32LE(0x3c); // e_lfanew
    const coff = Buffer.alloc(6);
    fs.readSync(fd, coff, 0, 6, peOff);
    if (coff.readUInt32LE(0) !== 0x00004550) return null; // 'PE\0\0'
    const machine = coff.readUInt16LE(4);
    if (machine === 0x8664) return 'x64';
    if (machine === 0x014c) return 'x86';
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

const IMAGE_FILE_EXECUTABLE_IMAGE = 0x0002;
const IMAGE_FILE_DLL = 0x2000;

// True only for a Windows program: a `.exe` that is empty, a renamed DLL or plain bytes is not one.
// null when the file exists but cannot be read right now (locked, no access): nothing is known.
function isExecutableImage(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const head = Buffer.alloc(64);
    if (fs.readSync(fd, head, 0, 64, 0) !== 64 || head.readUInt16LE(0) !== 0x5a4d) return false;
    const peOff = head.readUInt32LE(0x3c);
    if (peOff < 64 || peOff > 1024 * 1024) return false;
    const coff = Buffer.alloc(24);
    if (fs.readSync(fd, coff, 0, 24, peOff) !== 24 || coff.readUInt32LE(0) !== 0x00004550) return false;
    const characteristics = coff.readUInt16LE(22);
    return (characteristics & IMAGE_FILE_EXECUTABLE_IMAGE) !== 0 && (characteristics & IMAGE_FILE_DLL) === 0;
  } catch (err) {
    return err && err.code !== 'ENOENT' && err.code !== 'EISDIR' ? null : false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

/*
  SteamStub runs first because the entry point, or in some variants a TLS callback, points into its
  ".bind" section. An exe unpacked with that section kept (Steamless' "keep bind section", some scene
  releases) starts in its own code again, and calling it protected asked about a DRM that never runs.
*/
function detectSteamStub(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const image = readImageLayout(fd);
    const bind = image && image.sections.find((section) => section.name === '.bind');
    if (!bind) return false;
    const inBind = (rva) => rva >= bind.virtualAddress && rva < bind.virtualAddress + bind.span;
    return inBind(image.entryPoint) || tlsCallbackRvas(fd, image).some(inBind);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

const MAX_TLS_CALLBACKS = 16;

// The section table and the header fields the stub check needs; null when the file is not a PE.
// A field the optional header is too short to hold reads as 0.
function readImageLayout(fd) {
  const head = Buffer.alloc(64);
  fs.readSync(fd, head, 0, 64, 0);
  if (head.readUInt16LE(0) !== 0x5a4d) return null; // 'MZ'
  const peOff = head.readUInt32LE(0x3c);
  const coff = Buffer.alloc(24);
  fs.readSync(fd, coff, 0, 24, peOff);
  if (coff.readUInt32LE(0) !== 0x00004550) return null; // 'PE\0\0'
  const numSections = coff.readUInt16LE(6);
  const sizeOptHdr = coff.readUInt16LE(20);
  if (numSections <= 0 || numSections > 96) return null;
  const opt = Buffer.alloc(Math.max(sizeOptHdr, 32));
  fs.readSync(fd, opt, 0, sizeOptHdr, peOff + 24);
  const is64 = opt.readUInt16LE(0) === 0x20b;
  const dirsAt = is64 ? 112 : 96;
  const tlsAt = dirsAt + 9 * 8; // IMAGE_DIRECTORY_ENTRY_TLS
  const table = Buffer.alloc(numSections * 40);
  fs.readSync(fd, table, 0, table.length, peOff + 24 + sizeOptHdr);
  const sections = [];
  for (let i = 0; i < numSections; i++) {
    const at = i * 40;
    const virtualSize = table.readUInt32LE(at + 8);
    const rawSize = table.readUInt32LE(at + 16);
    sections.push({
      name: table.toString('latin1', at, at + 8).replace(/\0+$/, ''),
      virtualAddress: table.readUInt32LE(at + 12),
      span: Math.max(virtualSize, rawSize),
      rawPointer: table.readUInt32LE(at + 20),
    });
  }
  return {
    is64,
    entryPoint: opt.readUInt32LE(16),
    imageBase: is64 ? opt.readBigUInt64LE(24) : BigInt(opt.readUInt32LE(28)),
    tlsRva: sizeOptHdr >= tlsAt + 8 ? opt.readUInt32LE(tlsAt) : 0,
    sections,
  };
}

function fileOffsetOfRva(image, rva) {
  const section = image.sections.find((s) => rva >= s.virtualAddress && rva < s.virtualAddress + s.span);
  return section ? section.rawPointer + (rva - section.virtualAddress) : -1;
}

// The RVAs of the image's TLS callbacks, read from its TLS directory; [] when it has none.
function tlsCallbackRvas(fd, image) {
  if (!image.tlsRva) return [];
  const dirOffset = fileOffsetOfRva(image, image.tlsRva);
  if (dirOffset < 0) return [];
  const width = image.is64 ? 8 : 4;
  const dir = Buffer.alloc(4 * width);
  fs.readSync(fd, dir, 0, dir.length, dirOffset);
  const arrayVa = image.is64 ? dir.readBigUInt64LE(3 * width) : BigInt(dir.readUInt32LE(3 * width));
  if (arrayVa <= image.imageBase) return [];
  const arrayOffset = fileOffsetOfRva(image, Number(arrayVa - image.imageBase));
  if (arrayOffset < 0) return [];
  const slots = Buffer.alloc(MAX_TLS_CALLBACKS * width);
  fs.readSync(fd, slots, 0, slots.length, arrayOffset);
  const rvas = [];
  for (let i = 0; i < MAX_TLS_CALLBACKS; i++) {
    const va = image.is64 ? slots.readBigUInt64LE(i * width) : BigInt(slots.readUInt32LE(i * width));
    if (va === 0n) break;
    if (va > image.imageBase) rvas.push(Number(va - image.imageBase));
  }
  return rvas;
}

// The section names of a PE image, in table order; [] when the file is not one or cannot be read.
function readSectionNames(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const image = readImageLayout(fd);
    return image ? image.sections.map((section) => section.name) : [];
  } catch {
    return [];
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

const MAX_EXPORT_NAME = 128;

/*
  The file name a DLL was linked under, from its export directory ("steam_api.dll"). A steam_api dll
  that was built under another name is some other program in its place, such as a mod's own runtime.
  '' when the file is not a PE, exports nothing, or the name is not plain text (a packed build).
*/
function readExportName(dllPath) {
  let fd;
  const read = (length, position) => {
    const buf = Buffer.alloc(length);
    return fs.readSync(fd, buf, 0, length, position) === length ? buf : null;
  };
  try {
    fd = fs.openSync(dllPath, 'r');
    const head = read(64, 0);
    if (!head || head.readUInt16LE(0) !== 0x5a4d) return '';
    const peOff = head.readUInt32LE(0x3c);
    const coff = read(24, peOff);
    if (!coff || coff.readUInt32LE(0) !== 0x00004550) return '';
    const numSections = coff.readUInt16LE(6);
    const sizeOptHdr = coff.readUInt16LE(20);
    if (numSections <= 0 || numSections > 96) return '';
    const optional = read(sizeOptHdr, peOff + 24);
    if (!optional || optional.length < 104) return '';
    const dirOff = optional.readUInt16LE(0) === 0x20b ? 112 : 96;
    if (optional.length < dirOff + 8) return '';
    const exportRva = optional.readUInt32LE(dirOff);
    const table = read(numSections * 40, peOff + 24 + sizeOptHdr);
    if (!exportRva || !table) return '';
    const fileOffset = (rva) => {
      for (let i = 0; i < numSections; i++) {
        const at = i * 40;
        const va = table.readUInt32LE(at + 12);
        const span = Math.max(table.readUInt32LE(at + 8), table.readUInt32LE(at + 16));
        if (rva >= va && rva < va + span) return rva - va + table.readUInt32LE(at + 20);
      }
      return -1;
    };
    const dirAt = fileOffset(exportRva);
    const dir = dirAt >= 0 ? read(16, dirAt) : null;
    const nameAt = dir ? fileOffset(dir.readUInt32LE(12)) : -1;
    if (nameAt < 0) return '';
    const raw = Buffer.alloc(MAX_EXPORT_NAME);
    const got = fs.readSync(fd, raw, 0, MAX_EXPORT_NAME, nameAt);
    const end = raw.subarray(0, got).indexOf(0);
    const name = raw.toString('latin1', 0, end < 0 ? got : end);
    return /^[\x21-\x7e]+$/.test(name) ? name : '';
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

const MAX_IMPORTS = 512;
const IMPORT_DESCRIPTOR_SIZE = 20;

/*
  The DLLs a program loads as it starts, from its import directory ("steam_api64.dll", ...).
  Delay-loaded ones are not listed: Unreal delay-loads steam_api and preloads the engine's copy.
  [] when the file is not a PE or cannot be read.
*/
function readImportNames(exePath) {
  let fd;
  const read = (length, position) => {
    const buf = Buffer.alloc(length);
    return position >= 0 && fs.readSync(fd, buf, 0, length, position) === length ? buf : null;
  };
  try {
    fd = fs.openSync(exePath, 'r');
    const head = read(64, 0);
    if (!head || head.readUInt16LE(0) !== 0x5a4d) return [];
    const peOff = head.readUInt32LE(0x3c);
    const coff = read(24, peOff);
    if (!coff || coff.readUInt32LE(0) !== 0x00004550) return [];
    const numSections = coff.readUInt16LE(6);
    const sizeOptHdr = coff.readUInt16LE(20);
    if (numSections <= 0 || numSections > 96) return [];
    const optional = read(sizeOptHdr, peOff + 24);
    const dirOff = optional && optional.readUInt16LE(0) === 0x20b ? 112 : 96;
    if (!optional || optional.length < dirOff + 16) return [];
    const importRva = optional.readUInt32LE(dirOff + 8);
    const table = read(numSections * 40, peOff + 24 + sizeOptHdr);
    if (!importRva || !table) return [];
    const fileOffset = (rva) => {
      for (let i = 0; i < numSections; i++) {
        const at = i * 40;
        const va = table.readUInt32LE(at + 12);
        const span = Math.max(table.readUInt32LE(at + 8), table.readUInt32LE(at + 16));
        if (rva >= va && rva < va + span) return rva - va + table.readUInt32LE(at + 20);
      }
      return -1;
    };
    const names = [];
    const first = fileOffset(importRva);
    for (let i = 0; first >= 0 && i < MAX_IMPORTS; i++) {
      const descriptor = read(IMPORT_DESCRIPTOR_SIZE, first + i * IMPORT_DESCRIPTOR_SIZE);
      const nameRva = descriptor ? descriptor.readUInt32LE(12) : 0;
      if (!nameRva) break;
      const nameAt = fileOffset(nameRva);
      const raw = Buffer.alloc(MAX_EXPORT_NAME);
      const got = nameAt >= 0 ? fs.readSync(fd, raw, 0, MAX_EXPORT_NAME, nameAt) : 0;
      const end = raw.subarray(0, got).indexOf(0);
      const name = raw.toString('latin1', 0, end < 0 ? got : end);
      if (/^[\x21-\x7e]+$/.test(name)) names.push(name);
    }
    return names;
  } catch {
    return [];
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

// Read FileDescription / ProductName from a PE's VS_VERSIONINFO resource. Repacks frequently
// rename the install folder ("Game123", "0xdeadbeef"), so the exe's own metadata is the most
// reliable display name for an unconfigured install. Pure read-only header/resource parsing,
// capped to the resource section; returns '' when there is no usable version string.
function readExeProductName(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const head = Buffer.alloc(64);
    fs.readSync(fd, head, 0, 64, 0);
    if (head.readUInt16LE(0) !== 0x5a4d) return ''; // 'MZ'
    const peOff = head.readUInt32LE(0x3c);
    const coff = Buffer.alloc(24);
    fs.readSync(fd, coff, 0, 24, peOff);
    if (coff.readUInt32LE(0) !== 0x00004550) return ''; // 'PE\0\0'
    const numSections = coff.readUInt16LE(6);
    const sizeOptHdr = coff.readUInt16LE(20);
    if (numSections <= 0 || numSections > 96) return '';

    // Optional header: data directory 2 = resource table (RVA + size).
    const magicBuf = Buffer.alloc(2);
    fs.readSync(fd, magicBuf, 0, 2, peOff + 24);
    const magic = magicBuf.readUInt16LE(0);
    const ddOffset = magic === 0x20b ? 112 : magic === 0x10b ? 96 : -1; // PE32+ / PE32
    if (ddOffset < 0) return '';
    const dd = Buffer.alloc(8);
    fs.readSync(fd, dd, 0, 8, peOff + 24 + ddOffset + 2 * 8); // entry index 2
    const rsrcRva = dd.readUInt32LE(0);
    const rsrcSize = dd.readUInt32LE(4);
    if (!rsrcRva || rsrcSize <= 0 || rsrcSize > 16 * 1024 * 1024) return '';

    // Map the resource RVA onto the .rsrc section's file offset.
    const tableOff = peOff + 24 + sizeOptHdr;
    const table = Buffer.alloc(numSections * 40);
    fs.readSync(fd, table, 0, table.length, tableOff);
    let fileOff = -1;
    let avail = 0;
    for (let i = 0; i < numSections; i++) {
      const va = table.readUInt32LE(i * 40 + 12);
      const rawSize = table.readUInt32LE(i * 40 + 16);
      const rawPtr = table.readUInt32LE(i * 40 + 20);
      if (va <= rsrcRva && rsrcRva < va + rawSize) {
        fileOff = rawPtr + (rsrcRva - va);
        avail = Math.min(rawSize - (rsrcRva - va), rsrcSize);
        break;
      }
    }
    if (fileOff < 0 || avail <= 0) return '';

    const res = Buffer.alloc(Math.min(avail, 8 * 1024 * 1024));
    fs.readSync(fd, res, 0, res.length, fileOff);

    // Walk the resource directory: RT_VERSION (16) → id 1 → any language → data entry.
    let leafDataEntry = -1;
    const findLeaf = (dirOff, depth) => {
      if (depth > 2 || dirOff + 16 > res.length) return;
      const numNamed = res.readUInt16LE(dirOff + 12);
      const numId = res.readUInt16LE(dirOff + 14);
      const count = numNamed + numId;
      let base = dirOff + 16;
      for (let i = 0; i < count; i++) {
        if (base + 8 > res.length) return;
        const name = res.readUInt32LE(base);
        const offset = res.readUInt32LE(base + 4);
        const isDir = (offset & 0x80000000) !== 0;
        const target = offset & 0x7fffffff;
        if (name >= 0x80000000) {
          // Named resource entries (icons etc.) - not the version block we are after.
          base += 8;
          continue;
        }
        if (depth < 2) {
          const want = depth === 0 ? 16 : 1; // RT_VERSION type / version id levels
          if ((name & 0xffff) !== want) {
            base += 8;
            continue;
          }
        }
        if (isDir) {
          findLeaf(target, depth + 1);
        } else if (depth === 2) {
          leafDataEntry = target;
          return;
        }
        if (leafDataEntry >= 0) return;
        base += 8;
      }
    };
    findLeaf(0, 0);
    if (leafDataEntry < 0 || leafDataEntry + 8 > res.length) return '';

    const dataRva = res.readUInt32LE(leafDataEntry);
    const dataSize = res.readUInt32LE(leafDataEntry + 4);
    const dataStart = dataRva - rsrcRva;
    if (dataStart < 0 || dataStart + 6 > res.length || dataSize <= 0) return '';
    const dataEnd = Math.min(res.length, dataStart + dataSize);

    // VS_VERSIONINFO root: wLength, wValueLength, wType, "VS_VERSION_INFO", pad, fixed info.
    let pos = dataStart;
    const blockKey = (p) => {
      if (p + 6 > dataEnd) return null;
      const wValueLength = res.readUInt16LE(p + 2);
      let keyEnd = p + 6;
      while (keyEnd + 1 < dataEnd) {
        if (res.readUInt16LE(keyEnd) === 0) {
          keyEnd += 2;
          break;
        }
        keyEnd += 2;
      }
      return { wValueLength, valuePos: (keyEnd + 3) & ~3 };
    };
    const root = blockKey(pos);
    if (!root) return '';
    let childPos = root.valuePos + 52; // VS_FIXEDFILEINFO
    childPos = (childPos + 3) & ~3;

    const readString = (p, maxEnd) => {
      let end = p;
      while (end + 1 < maxEnd) {
        if (res.readUInt16LE(end) === 0) break;
        end += 2;
      }
      return res.toString('utf16le', p, end);
    };

    let found = '';
    const scanBlocks = (blockPos, blockEnd) => {
      while (blockPos + 6 <= blockEnd) {
        const wLength = res.readUInt16LE(blockPos);
        if (wLength < 6 || blockPos + wLength > blockEnd) return;
        const wValueLength = res.readUInt16LE(blockPos + 2);
        let keyEnd = blockPos + 6;
        while (keyEnd + 1 < blockEnd) {
          if (res.readUInt16LE(keyEnd) === 0) {
            keyEnd += 2;
            break;
          }
          keyEnd += 2;
        }
        const key = res.toString('utf16le', blockPos + 6, keyEnd - 2).toLowerCase();
        const valuePos = (keyEnd + 3) & ~3;
        // StringFileInfo → StringTable → strings. The StringTable block's key is the 8-hex-digit
        // language id ("040904b0"), not the literal "stringtable", so both forms recurse.
        if (key === 'stringfileinfo' || key === 'stringtable' || /^[0-9a-f]{8}$/.test(key)) {
          scanBlocks(valuePos, blockPos + wLength);
        } else if (wValueLength > 0 && (key === 'filedescription' || key === 'productname')) {
          const value = readString(valuePos, Math.min(blockEnd, valuePos + wValueLength * 2)).trim();
          if (value) {
            found = value;
            return;
          }
        }
        // Siblings start on a DWORD boundary that wLength does not count.
        blockPos = (blockPos + wLength + 3) & ~3;
      }
    };
    scanBlocks(childPos, dataEnd);
    return found;
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

// The linker's stamp in the COFF header, which tells two builds of a program apart; null when the file is no PE.
function readBuildStamp(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const head = Buffer.alloc(64);
    fs.readSync(fd, head, 0, 64, 0);
    if (head.readUInt16LE(0) !== 0x5a4d) return null; // 'MZ'
    const coff = Buffer.alloc(12);
    fs.readSync(fd, coff, 0, 12, head.readUInt32LE(0x3c));
    return coff.readUInt32LE(0) === 0x00004550 ? coff.readUInt32LE(8) : null; // 'PE\0\0'
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// Reads a PE's VS_FIXEDFILEINFO FileVersion (the numeric quad, e.g. "1.152.6.0") rather than the
// localized StringFileInfo table readExeProductName() reads - needed to match a GOG Galaxy SDK dll
// against the UniverseLAN release that supports it. Deliberately a standalone read, not sharing
// readExeProductName's internals, so this addition cannot change that function's behavior.
function readExeFileVersion(exePath) {
  let fd;
  try {
    fd = fs.openSync(exePath, 'r');
    const head = Buffer.alloc(64);
    fs.readSync(fd, head, 0, 64, 0);
    if (head.readUInt16LE(0) !== 0x5a4d) return ''; // 'MZ'
    const peOff = head.readUInt32LE(0x3c);
    const coff = Buffer.alloc(24);
    fs.readSync(fd, coff, 0, 24, peOff);
    if (coff.readUInt32LE(0) !== 0x00004550) return ''; // 'PE\0\0'
    const numSections = coff.readUInt16LE(6);
    const sizeOptHdr = coff.readUInt16LE(20);
    if (numSections <= 0 || numSections > 96) return '';

    const magicBuf = Buffer.alloc(2);
    fs.readSync(fd, magicBuf, 0, 2, peOff + 24);
    const magic = magicBuf.readUInt16LE(0);
    const ddOffset = magic === 0x20b ? 112 : magic === 0x10b ? 96 : -1;
    if (ddOffset < 0) return '';
    const dd = Buffer.alloc(8);
    fs.readSync(fd, dd, 0, 8, peOff + 24 + ddOffset + 2 * 8);
    const rsrcRva = dd.readUInt32LE(0);
    const rsrcSize = dd.readUInt32LE(4);
    if (!rsrcRva || rsrcSize <= 0 || rsrcSize > 16 * 1024 * 1024) return '';

    const tableOff = peOff + 24 + sizeOptHdr;
    const table = Buffer.alloc(numSections * 40);
    fs.readSync(fd, table, 0, table.length, tableOff);
    let fileOff = -1;
    let avail = 0;
    for (let i = 0; i < numSections; i++) {
      const va = table.readUInt32LE(i * 40 + 12);
      const rawSize = table.readUInt32LE(i * 40 + 16);
      const rawPtr = table.readUInt32LE(i * 40 + 20);
      if (va <= rsrcRva && rsrcRva < va + rawSize) {
        fileOff = rawPtr + (rsrcRva - va);
        avail = Math.min(rawSize - (rsrcRva - va), rsrcSize);
        break;
      }
    }
    if (fileOff < 0 || avail <= 0) return '';

    const res = Buffer.alloc(Math.min(avail, 8 * 1024 * 1024));
    fs.readSync(fd, res, 0, res.length, fileOff);

    let leafDataEntry = -1;
    const findLeaf = (dirOff, depth) => {
      if (depth > 2 || dirOff + 16 > res.length) return;
      const numNamed = res.readUInt16LE(dirOff + 12);
      const numId = res.readUInt16LE(dirOff + 14);
      const count = numNamed + numId;
      let base = dirOff + 16;
      for (let i = 0; i < count; i++) {
        if (base + 8 > res.length) return;
        const name = res.readUInt32LE(base);
        const offset = res.readUInt32LE(base + 4);
        const isDir = (offset & 0x80000000) !== 0;
        const target = offset & 0x7fffffff;
        if (name >= 0x80000000) {
          base += 8;
          continue;
        }
        if (depth < 2) {
          const want = depth === 0 ? 16 : 1; // RT_VERSION type / version id levels
          if ((name & 0xffff) !== want) {
            base += 8;
            continue;
          }
        }
        if (isDir) {
          findLeaf(target, depth + 1);
        } else if (depth === 2) {
          leafDataEntry = target;
          return;
        }
        if (leafDataEntry >= 0) return;
        base += 8;
      }
    };
    findLeaf(0, 0);
    if (leafDataEntry < 0 || leafDataEntry + 8 > res.length) return '';

    const dataRva = res.readUInt32LE(leafDataEntry);
    const dataSize = res.readUInt32LE(leafDataEntry + 4);
    const dataStart = dataRva - rsrcRva;
    if (dataStart < 0 || dataStart + 6 > res.length || dataSize <= 0) return '';
    const dataEnd = Math.min(res.length, dataStart + dataSize);

    // VS_VERSIONINFO root: wLength, wValueLength, wType, "VS_VERSION_INFO", pad, then the
    // wValueLength bytes of VS_FIXEDFILEINFO itself (52 bytes when present).
    const wValueLength = res.readUInt16LE(dataStart + 2);
    let keyEnd = dataStart + 6;
    while (keyEnd + 1 < dataEnd) {
      if (res.readUInt16LE(keyEnd) === 0) {
        keyEnd += 2;
        break;
      }
      keyEnd += 2;
    }
    const valuePos = (keyEnd + 3) & ~3;
    if (wValueLength < 52 || valuePos + 16 > dataEnd) return '';
    if (res.readUInt32LE(valuePos) !== 0xfeef04bd) return ''; // VS_FIXEDFILEINFO signature
    const fileVersionMS = res.readUInt32LE(valuePos + 8);
    const fileVersionLS = res.readUInt32LE(valuePos + 12);
    return [fileVersionMS >>> 16, fileVersionMS & 0xffff, fileVersionLS >>> 16, fileVersionLS & 0xffff].join('.');
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

const MAX_PE_FILE_BYTES = 64 * 1024 * 1024;
const SECURITY_DIRECTORY = 4;
const AUTHENTICODE_DIGESTS = ['sha256', 'sha1', 'md5'];

/*
  The Authenticode hash ranges of a PE image: everything but the checksum field, the certificate
  table's directory entry and the certificate table itself. Returns null for a file that is not a
  PE image, and { ranges: [], cert: null } for one that carries no signature.
*/
function authenticodeLayout(buf) {
  if (buf.length < 64 || buf.readUInt16LE(0) !== 0x5a4d) return null;
  const peOff = buf.readUInt32LE(0x3c);
  if (peOff + 24 + 96 > buf.length || buf.readUInt32LE(peOff) !== 0x00004550) return null;
  const opt = peOff + 24;
  const magic = buf.readUInt16LE(opt);
  if (magic !== 0x10b && magic !== 0x20b) return null;
  const countOff = opt + (magic === 0x20b ? 108 : 92);
  const entry = countOff + 4 + SECURITY_DIRECTORY * 8;
  if (entry + 8 > buf.length || buf.readUInt32LE(countOff) <= SECURITY_DIRECTORY) return { ranges: [], cert: null };
  const certOff = buf.readUInt32LE(entry);
  const certSize = buf.readUInt32LE(entry + 4);
  if (!certOff || !certSize || certOff < entry + 8 || certOff + certSize > buf.length) return { ranges: [], cert: null };
  const checksum = opt + 64;
  const ranges = [
    [0, checksum],
    [checksum + 4, entry],
    [entry + 8, certOff],
    [certOff + certSize, buf.length],
  ];
  return { ranges, cert: buf.subarray(certOff, certOff + certSize) };
}

/*
  Whether a PE image is the very file Valve signed: its certificate table names Valve and holds the
  Authenticode digest of these exact bytes. A crack keeps no signature, and one that patched a signed
  dll no longer matches its digest. This is not a trust-chain check (Windows does that); it only
  tells Valve's own dll from anything put in its place, offline and on every system.
*/
function isValveSignedImage(file) {
  try {
    if (fs.statSync(file).size > MAX_PE_FILE_BYTES) return false;
    const buf = fs.readFileSync(file);
    const layout = authenticodeLayout(buf);
    if (!layout || !layout.cert || !layout.cert.includes('Valve', 0, 'latin1')) return false;
    return AUTHENTICODE_DIGESTS.some((algorithm) => {
      const hash = crypto.createHash(algorithm);
      for (const [start, end] of layout.ranges) if (end > start) hash.update(buf.subarray(start, end));
      return layout.cert.includes(hash.digest());
    });
  } catch {
    return false;
  }
}

const MAX_EXPORTS = 8192;

// Every name a DLL exports, sorted; [] when the file is not a PE, exports nothing or is too large.
function readExportNames(file) {
  try {
    if (fs.statSync(file).size > MAX_PE_FILE_BYTES) return [];
    const buf = fs.readFileSync(file);
    if (buf.length < 64 || buf.readUInt16LE(0) !== 0x5a4d) return [];
    const peOff = buf.readUInt32LE(0x3c);
    if (peOff + 24 > buf.length || buf.readUInt32LE(peOff) !== 0x00004550) return [];
    const numSections = buf.readUInt16LE(peOff + 6);
    const opt = peOff + 24;
    const table = opt + buf.readUInt16LE(peOff + 20);
    const exportRva = buf.readUInt32LE(opt + (buf.readUInt16LE(opt) === 0x20b ? 112 : 96));
    const fileOffset = (rva) => {
      for (let i = 0; i < numSections; i++) {
        const at = table + i * 40;
        const va = buf.readUInt32LE(at + 12);
        const span = Math.max(buf.readUInt32LE(at + 8), buf.readUInt32LE(at + 16));
        if (rva >= va && rva < va + span) return rva - va + buf.readUInt32LE(at + 20);
      }
      return -1;
    };
    const dir = exportRva ? fileOffset(exportRva) : -1;
    if (dir < 0) return [];
    const count = Math.min(buf.readUInt32LE(dir + 24), MAX_EXPORTS);
    const namesAt = fileOffset(buf.readUInt32LE(dir + 32));
    if (namesAt < 0) return [];
    const names = [];
    for (let i = 0; i < count; i++) {
      const at = fileOffset(buf.readUInt32LE(namesAt + i * 4));
      const end = at < 0 ? -1 : buf.indexOf(0, at);
      if (end > at) names.push(buf.toString('latin1', at, end));
    }
    return names.sort();
  } catch {
    return [];
  }
}

/*
  How a DLL's exports are served: `total` exported functions, and per target module (lowercased, no
  extension) how many of them are forwarders into it. An export whose address lies inside the export
  directory is a forwarder string ("uplay_r164.UPLAY_Start"). { total: 0, modules: {} } when unreadable.
*/
function readExportForwarders(file) {
  const none = { total: 0, modules: {} };
  try {
    if (fs.statSync(file).size > MAX_PE_FILE_BYTES) return none;
    const buf = fs.readFileSync(file);
    if (buf.length < 64 || buf.readUInt16LE(0) !== 0x5a4d) return none;
    const peOff = buf.readUInt32LE(0x3c);
    if (peOff + 24 > buf.length || buf.readUInt32LE(peOff) !== 0x00004550) return none;
    const numSections = buf.readUInt16LE(peOff + 6);
    const opt = peOff + 24;
    const table = opt + buf.readUInt16LE(peOff + 20);
    const dirAt = opt + (buf.readUInt16LE(opt) === 0x20b ? 112 : 96);
    const exportRva = buf.readUInt32LE(dirAt);
    const exportEnd = exportRva + buf.readUInt32LE(dirAt + 4);
    const fileOffset = (rva) => {
      for (let i = 0; i < numSections; i++) {
        const at = table + i * 40;
        const va = buf.readUInt32LE(at + 12);
        const span = Math.max(buf.readUInt32LE(at + 8), buf.readUInt32LE(at + 16));
        if (rva >= va && rva < va + span) return rva - va + buf.readUInt32LE(at + 20);
      }
      return -1;
    };
    const dir = exportRva ? fileOffset(exportRva) : -1;
    if (dir < 0) return none;
    const count = Math.min(buf.readUInt32LE(dir + 20), MAX_EXPORTS);
    const functionsAt = fileOffset(buf.readUInt32LE(dir + 28));
    if (functionsAt < 0) return none;
    const modules = {};
    let total = 0;
    for (let i = 0; i < count; i++) {
      const rva = buf.readUInt32LE(functionsAt + i * 4);
      if (!rva) continue;
      total++;
      if (rva < exportRva || rva >= exportEnd) continue;
      const at = fileOffset(rva);
      const end = at < 0 ? -1 : buf.indexOf(0, at);
      const target = end > at ? buf.toString('latin1', at, end) : '';
      const dot = target.lastIndexOf('.');
      if (dot <= 0) continue;
      const module = target.slice(0, dot).toLowerCase();
      modules[module] = (modules[module] || 0) + 1;
    }
    return { total, modules };
  } catch {
    return none;
  }
}

module.exports = {
  exeArch,
  isExecutableImage,
  detectSteamStub,
  readExeProductName,
  readExeFileVersion,
  readBuildStamp,
  readExportName,
  readExportNames,
  readExportForwarders,
  readImportNames,
  isValveSignedImage,
  readSectionNames,
};

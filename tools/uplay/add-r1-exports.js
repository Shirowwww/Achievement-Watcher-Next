#!/usr/bin/env node
'use strict';

/*
  Adds six Uplay R1 exports the bundled emulator (demde's Mini_Uplay_API_Emu build) lacks and
  Far Cry 4's own scene loader has. Windows refuses a DLL missing any function the game imports, so
  such a game quits before the emulator writes a line of log.

  Three stubs go into the zero padding at the end of the code section, and a rebuilt export
  directory goes into an appended read-only .edata section. Every existing export keeps its ordinal
  and its code address, and the original code and data bytes are left as they were.

  Usage: node tools/uplay/add-r1-exports.js <in.dll> <out.dll>
*/

const fs = require('fs');

const EXPORT_SECTION_NAME = '.edata';
const SCN_DATA_READ = 0x40000040;
const SCN_MEM_EXECUTE = 0x20000000;
const PE32_PLUS = 0x20b;
const MACHINE = Object.freeze({ 0x14c: 'x86', 0x8664: 'x64' });

/*
  Return values follow the emulator's own siblings: UPLAY_StartCN and UPLAY_Startup call
  UPLAY_Start(0, 0) and return its result, UPLAY_SetLanguage and UPLAY_PRESENCE_SetPresence return 1,
  UPLAY_GetLastError returns 0. Every export is cdecl on x86 (undecorated names, caller cleans).
*/
const STUB = Object.freeze({
  returnZero: () => [0x31, 0xc0, 0xc3], // xor eax,eax ; ret
  returnOne: () => [0xb8, 1, 0, 0, 0, 0xc3], // mov eax,1 ; ret
  // x64: xor ecx,ecx ; xor edx,edx ; jmp UPLAY_Start (tail call keeps the caller's frame)
  // x86: push 0 ; push 0 ; call UPLAY_Start ; add esp,8 ; ret
  callStart: (arch, rel32) => (arch === 'x64' ? [0x31, 0xc9, 0x31, 0xd2, 0xe9, ...rel32] : [0x6a, 0, 0x6a, 0, 0xe8, ...rel32, 0x83, 0xc4, 8, 0xc3]),
});
const ADDED = Object.freeze([
  { name: 'UPLAY_GetInstallationError', stub: 'returnZero' },
  { name: 'UPLAY_PRESENCE_SetRichPresenceLine', stub: 'returnOne' },
  { name: 'UPLAY_PRESENCE_SetRichPresencePropertyInt32', stub: 'returnOne' },
  { name: 'UPLAY_PRESENCE_SetRichPresencePropertyString', stub: 'returnOne' },
  { name: 'UPLAY_SetLocale', stub: 'returnOne' },
  { name: 'UPLAY_StartPlatform', stub: 'callStart' },
]);

const align = (value, to) => Math.ceil(value / to) * to;

function readHeaders(buf) {
  if (buf.readUInt16LE(0) !== 0x5a4d) throw new Error('not an MZ image');
  const pe = buf.readUInt32LE(0x3c);
  if (buf.readUInt32LE(pe) !== 0x00004550) throw new Error('no PE signature');
  const arch = MACHINE[buf.readUInt16LE(pe + 4)];
  if (!arch) throw new Error('unsupported machine');
  const opt = pe + 24;
  const plus = buf.readUInt16LE(opt) === PE32_PLUS;
  if (plus !== (arch === 'x64')) throw new Error('optional header does not match the machine');
  const sectionCount = buf.readUInt16LE(pe + 6);
  const sectionTable = opt + buf.readUInt16LE(pe + 20);
  const sections = [];
  for (let i = 0; i < sectionCount; i++) {
    const at = sectionTable + i * 40;
    sections.push({
      header: at,
      virtualSize: buf.readUInt32LE(at + 8),
      virtualAddress: buf.readUInt32LE(at + 12),
      rawSize: buf.readUInt32LE(at + 16),
      rawPointer: buf.readUInt32LE(at + 20),
      flags: buf.readUInt32LE(at + 36),
    });
  }
  return {
    pe,
    arch,
    opt,
    sectionCount,
    sectionTable,
    dataDirs: opt + (plus ? 112 : 96),
    sections,
    sectionAlignment: buf.readUInt32LE(opt + 32),
    fileAlignment: buf.readUInt32LE(opt + 36),
    sizeOfHeaders: buf.readUInt32LE(opt + 60),
  };
}

function rvaToOffset(h, rva) {
  const s = h.sections.find((x) => rva >= x.virtualAddress && rva < x.virtualAddress + Math.max(x.virtualSize, x.rawSize));
  if (!s) throw new Error(`RVA 0x${rva.toString(16)} is outside every section`);
  return rva - s.virtualAddress + s.rawPointer;
}

function readCString(buf, offset) {
  return buf.toString('latin1', offset, buf.indexOf(0, offset));
}

function readExports(buf, h) {
  const dirRva = buf.readUInt32LE(h.dataDirs);
  if (!dirRva) throw new Error('no export directory');
  const dir = rvaToOffset(h, dirRva);
  const functionCount = buf.readUInt32LE(dir + 20);
  const nameCount = buf.readUInt32LE(dir + 24);
  const functionsAt = rvaToOffset(h, buf.readUInt32LE(dir + 28));
  const namesAt = rvaToOffset(h, buf.readUInt32LE(dir + 32));
  const ordinalsAt = rvaToOffset(h, buf.readUInt32LE(dir + 36));
  const functions = [];
  for (let i = 0; i < functionCount; i++) functions.push(buf.readUInt32LE(functionsAt + i * 4));
  const names = [];
  for (let i = 0; i < nameCount; i++) {
    const nameRva = buf.readUInt32LE(namesAt + i * 4);
    names.push({ name: readCString(buf, rvaToOffset(h, nameRva)), index: buf.readUInt16LE(ordinalsAt + i * 2) });
  }
  return {
    characteristics: buf.readUInt32LE(dir),
    timeDateStamp: buf.readUInt32LE(dir + 4),
    version: buf.readUInt32LE(dir + 8),
    dllName: readCString(buf, rvaToOffset(h, buf.readUInt32LE(dir + 12))),
    base: buf.readUInt32LE(dir + 16),
    functions,
    names,
  };
}

// Writes the three stubs into the code section's zero padding; returns the RVA of each added export.
function placeStubs(buf, h, startRva) {
  const text = h.sections.find((s) => s.flags & SCN_MEM_EXECUTE && startRva >= s.virtualAddress && startRva < s.virtualAddress + s.virtualSize);
  if (!text) throw new Error('UPLAY_Start is not in an executable section');
  const first = align(text.virtualAddress + text.virtualSize, 16);
  const stubs = {};
  const bytes = [];
  for (const kind of ['returnZero', 'returnOne', 'callStart']) {
    while (bytes.length % 4) bytes.push(0xcc);
    const rva = first + bytes.length;
    stubs[kind] = rva;
    if (kind !== 'callStart') {
      bytes.push(...STUB[kind]());
      continue;
    }
    const rel32 = Buffer.alloc(4);
    rel32.writeInt32LE(startRva - (rva + 9));
    bytes.push(...STUB.callStart(h.arch, [...rel32]));
  }
  const end = first + bytes.length;
  const next = Math.min(...h.sections.filter((s) => s.virtualAddress > text.virtualAddress).map((s) => s.virtualAddress));
  if (end > text.virtualAddress + text.rawSize || end > next) throw new Error('no room for the stubs in the code section padding');
  const at = rvaToOffset(h, text.virtualAddress) + (text.virtualSize > 0 ? text.virtualSize : 0);
  const padding = buf.subarray(at, at + (end - text.virtualAddress - text.virtualSize));
  if (padding.some((b) => b !== 0)) throw new Error('code section padding is not empty');
  Buffer.from(bytes).copy(buf, rvaToOffset(h, first));
  buf.writeUInt32LE(end - text.virtualAddress, text.header + 8); // VirtualSize now covers the stubs
  return new Map(ADDED.map((entry) => [entry.name, stubs[entry.stub]]));
}

function buildExportDirectory(old, rvas, dirRva) {
  const functions = [...old.functions, ...ADDED.map((entry) => rvas.get(entry.name))];
  const names = [
    ...old.names.map((n) => ({ name: n.name, index: n.index })),
    ...ADDED.map((entry, i) => ({ name: entry.name, index: old.functions.length + i })),
  ].sort((a, b) => Buffer.compare(Buffer.from(a.name, 'latin1'), Buffer.from(b.name, 'latin1')));

  const functionsOff = 40;
  const namesOff = functionsOff + functions.length * 4;
  const ordinalsOff = namesOff + names.length * 4;
  let stringsOff = align(ordinalsOff + names.length * 2, 4);
  const strings = [];
  const addString = (text) => {
    strings.push({ at: stringsOff, text });
    stringsOff += text.length + 1;
    return dirRva + strings[strings.length - 1].at;
  };
  const dllNameRva = addString(old.dllName);
  const nameRvas = names.map((n) => addString(n.name));
  const buf = Buffer.alloc(stringsOff);
  buf.writeUInt32LE(old.characteristics, 0);
  buf.writeUInt32LE(old.timeDateStamp, 4);
  buf.writeUInt32LE(old.version, 8);
  buf.writeUInt32LE(dllNameRva, 12);
  buf.writeUInt32LE(old.base, 16);
  buf.writeUInt32LE(functions.length, 20);
  buf.writeUInt32LE(names.length, 24);
  buf.writeUInt32LE(dirRva + functionsOff, 28);
  buf.writeUInt32LE(dirRva + namesOff, 32);
  buf.writeUInt32LE(dirRva + ordinalsOff, 36);
  functions.forEach((rva, i) => buf.writeUInt32LE(rva, functionsOff + i * 4));
  names.forEach((n, i) => {
    buf.writeUInt32LE(nameRvas[i], namesOff + i * 4);
    buf.writeUInt16LE(n.index, ordinalsOff + i * 2);
  });
  for (const s of strings) buf.write(s.text, s.at, 'latin1');
  return buf;
}

function addR1Exports(input) {
  const buf = Buffer.from(input);
  const h = readHeaders(buf);
  const old = readExports(buf, h);
  const existing = new Set(old.names.map((n) => n.name));
  const present = ADDED.filter((entry) => existing.has(entry.name)).map((entry) => entry.name);
  if (present.length) throw new Error(`already exports ${present.join(', ')}`);
  const start = old.names.find((n) => n.name === 'UPLAY_Start');
  if (!start) throw new Error('UPLAY_Start is not exported');

  const newHeaderAt = h.sectionTable + h.sectionCount * 40;
  const firstRaw = Math.min(...h.sections.map((s) => s.rawPointer).filter(Boolean));
  if (newHeaderAt + 40 > Math.min(h.sizeOfHeaders, firstRaw)) throw new Error('no room for another section header');
  if (buf.subarray(newHeaderAt, newHeaderAt + 40).some((b) => b !== 0)) throw new Error('section header slot is not empty');
  const lastRaw = Math.max(...h.sections.map((s) => s.rawPointer + s.rawSize));
  if (lastRaw !== buf.length || align(buf.length, h.fileAlignment) !== buf.length) {
    throw new Error('image does not end exactly on its last section; refusing to guess');
  }

  const rvas = placeStubs(buf, h, old.functions[start.index]);
  const last = h.sections.reduce((a, b) => (b.virtualAddress > a.virtualAddress ? b : a));
  const sectionRva = align(last.virtualAddress + Math.max(last.virtualSize, last.rawSize), h.sectionAlignment);
  const directory = buildExportDirectory(old, rvas, sectionRva);
  const rawSize = align(directory.length, h.fileAlignment);
  const section = Buffer.alloc(rawSize);
  directory.copy(section, 0);

  const header = Buffer.alloc(40);
  header.write(EXPORT_SECTION_NAME, 0, 'latin1');
  header.writeUInt32LE(directory.length, 8);
  header.writeUInt32LE(sectionRva, 12);
  header.writeUInt32LE(rawSize, 16);
  header.writeUInt32LE(buf.length, 20);
  header.writeUInt32LE(SCN_DATA_READ, 36);
  header.copy(buf, newHeaderAt);
  buf.writeUInt16LE(h.sectionCount + 1, h.pe + 6);
  buf.writeUInt32LE(buf.readUInt32LE(h.opt + 8) + rawSize, h.opt + 8); // SizeOfInitializedData
  buf.writeUInt32LE(align(sectionRva + directory.length, h.sectionAlignment), h.opt + 56); // SizeOfImage
  buf.writeUInt32LE(sectionRva, h.dataDirs);
  buf.writeUInt32LE(directory.length, h.dataDirs + 4);
  return Buffer.concat([buf, section]);
}

module.exports = { ADDED, addR1Exports, readHeaders, readExports, rvaToOffset };

if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error('usage: node tools/uplay/add-r1-exports.js <in.dll> <out.dll>');
    process.exit(2);
  }
  fs.writeFileSync(output, addR1Exports(fs.readFileSync(input)));
  console.log(`${output}: added ${ADDED.map((entry) => entry.name).join(', ')}`);
}

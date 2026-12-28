'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const recorderSource = fs.readFileSync(path.join(root, 'native', 'hdr-screenshot', 'src', 'bin', 'aw-next-clip', 'video.rs'), 'utf8');
const profileFile = path.join(root, 'app', 'util', 'clipProfile.js');
const profile = require(profileFile);

test('settings saved as text are read by value, and anything unknown falls back', () => {
  assert.deepEqual(profile.normalize({}), {
    clip: false,
    clipSeconds: 20,
    clipBefore: 10,
    clipCodec: 'h264',
    clipResolution: '1080',
    clipFps: 30,
    clipQuality: 'medium',
    clipAudio: 'game',
    clipMic: false,
    clipEngine: 'gpu',
    clipCapture: 'game',
    clipCombine: 'join',
    clipReplay: 'off',
    clipReplayDelete: false,
    clipReplayHistory: false,
    clipDir: '',
  });
  assert.equal(profile.normalize({ clipReplay: 'nvidia' }).clipReplay, 'nvidia');
  assert.equal(profile.normalize({ clipReplay: 'obs' }).clipReplay, 'off');
  assert.equal(profile.normalize({ clipReplayDelete: 'true', clipReplayHistory: 'true' }).clipReplayDelete, true);
  assert.deepEqual(profile.recorderArgs({ clipReplay: 'amd', clipReplayDelete: true }), profile.recorderArgs({}), 'the recorder arguments never change for them');
  assert.equal(profile.normalize({ clipEngine: 'software' }).clipEngine, 'software');
  assert.equal(profile.normalize({ clipEngine: 'obs' }).clipEngine, 'gpu');
  assert.equal(profile.normalize({ clipDir: '  D:\\Clips ' }).clipDir, 'D:\\Clips');
  const read = profile.normalize({ clip: 'true', clipSeconds: '75', clipFps: '60', clipCodec: 'av1', clipResolution: 'native', clipAudio: 'all' });
  assert.equal(read.clip, true);
  assert.equal(read.clipSeconds, 60, 'clips are capped at 60 s, the longest clip the recorder joins');
  assert.equal(profile.normalize({ clipSeconds: '4' }).clipSeconds, 10, 'and last at least 10 s');
  assert.equal(read.clipFps, 60);
  assert.equal(read.clipCodec, 'av1');
  assert.equal(read.clipResolution, 'native');
  assert.equal(read.clipAudio, 'all');
  assert.equal(profile.normalize({ clipCodec: 'vp9', clipFps: 144, clipQuality: 'ultra' }).clipCodec, 'h264');
});

test('the unlock sits in the middle of the clip until the user moves it', () => {
  const args = profile.recorderArgs({ clipSeconds: 16, clipResolution: 'native', hdr: 'off' }, 99);
  const value = (name) => args[args.indexOf(name) + 1];
  assert.equal(value('--before'), '8000');
  assert.equal(value('--after'), '8000');
  assert.equal(value('--height'), '0', 'native resolution is left to the recorder');
  assert.equal(value('--pid'), '99');
  assert.equal(value('--hdr'), 'off');
});

test('the recorder films the game window unless the whole screen is chosen', () => {
  const capture = (souvenir) => {
    const args = profile.recorderArgs(souvenir, 7);
    return args[args.indexOf('--capture') + 1];
  };
  assert.deepEqual(profile.CAPTURES, ['game', 'screen']);
  assert.equal(capture({}), 'game');
  assert.equal(capture({ clipCapture: 'screen' }), 'screen');
  assert.equal(capture({ clipCapture: 'graphics' }), 'game', 'development switches of the recorder are not settings');
  assert.equal(profile.normalize({ clipCapture: 'screen' }).clipCapture, 'screen');
});

// #215: achievements unlocked together, each with a video of its own named after it.
test('separate clips are asked of the recorder only when chosen', () => {
  assert.deepEqual(profile.COMBINE, ['join', 'separate']);
  assert.equal(profile.normalize({ clipCombine: 'separate' }).clipCombine, 'separate');
  assert.equal(profile.normalize({ clipCombine: 'apart' }).clipCombine, 'join');
  const args = profile.recorderArgs({ clipCombine: 'separate' }, 7);
  assert.equal(args[args.indexOf('--clips') + 1], 'separate');
  // A recorder from before the setting refuses an argument it does not know.
  assert.equal(profile.recorderArgs({}, 7).includes('--clips'), false, 'the default adds nothing');
  assert.equal(profile.normalize({ clipCapture: '' }).clipCapture, 'game');
});

test('the microphone is asked of the recorder only when turned on', () => {
  assert.equal(profile.normalize({ clipMic: 'true' }).clipMic, true, 'a setting saved from the page is text');
  assert.equal(profile.normalize({ clipMic: true }).clipMic, true);
  assert.equal(profile.normalize({ clipMic: 'yes' }).clipMic, false);
  const args = profile.recorderArgs({ clipMic: 'true' }, 7);
  assert.equal(args[args.indexOf('--mic') + 1], 'default');
  // A recorder from before the setting refuses an argument it does not know.
  assert.equal(profile.recorderArgs({ clipMic: false }, 7).includes('--mic'), false, 'off adds nothing');
  assert.equal(profile.recorderArgs({}, 7).includes('--mic'), false, 'nor does the default');
  const main = fs.readFileSync(path.join(root, 'native', 'hdr-screenshot', 'src', 'bin', 'aw-next-clip', 'main.rs'), 'utf8');
  assert.match(main, /"--mic" => config\.mic = value != "off"/, 'the recorder reads the flag');
});

test('every capture choice is one the recorder reads', () => {
  const main = fs.readFileSync(path.join(root, 'native', 'hdr-screenshot', 'src', 'bin', 'aw-next-clip', 'main.rs'), 'utf8');
  assert.match(main, /"--capture" =>/);
  assert.match(main, /matches!\(value\.as_str\(\), "screen" \| "graphics"\)/, 'screen must reach CaptureMode::Screen');
});

test('a clip can keep most of its seconds before a late notification', () => {
  const args = profile.recorderArgs({ clipSeconds: '30', clipBefore: '25' });
  const value = (name) => args[args.indexOf(name) + 1];
  assert.equal(value('--before'), '25000');
  assert.equal(value('--after'), '5000');
  assert.deepEqual(profile.split(profile.normalize({ clipSeconds: 30, clipBefore: 25 })), { beforeMs: 25000, afterMs: 5000 });
  assert.equal(profile.normalize({ clipSeconds: 20, clipBefore: 45 }).clipBefore, 20, 'never more than the whole clip');
  assert.equal(profile.normalize({ clipSeconds: 20, clipBefore: -3 }).clipBefore, 0);
  assert.equal(profile.normalize({ clipSeconds: 20, clipBefore: '' }).clipBefore, 10, 'unset is the middle');
  assert.equal(profile.normalize({ clipSeconds: 15, clipBefore: 'x' }).clipBefore, 8);
});

test('the size estimate follows the resolution, frame rate, codec and length', () => {
  const screen = { width: 2560, height: 1440 };
  const base = profile.estimateMegabytes({ clipSeconds: 30 }, screen);
  assert.ok(base > 28 && base < 33, `1080p30 medium for 30 s is about 31 MB, got ${base}`);
  assert.ok(profile.estimateMegabytes({ clipSeconds: 30, clipFps: 60 }, screen) > base * 1.4);
  assert.ok(profile.estimateMegabytes({ clipSeconds: 30, clipCodec: 'av1' }, screen) < base * 0.75);
  assert.ok(profile.estimateMegabytes({ clipSeconds: 10 }, screen) < base / 2.5);
  assert.equal(
    profile.estimateMegabytes({ clipSeconds: 30, clipResolution: '2160' }, screen),
    profile.estimateMegabytes({ clipSeconds: 30, clipResolution: '1440' }, screen),
    'a clip is never recorded above the screen resolution'
  );
});

test('the screen rate is a third choice next to 30 and 60', () => {
  assert.deepEqual(profile.FRAME_RATES, [30, 60, 'unlocked']);
  assert.equal(profile.normalize({ clipFps: 'unlocked' }).clipFps, 'unlocked');
  assert.equal(profile.normalize({ clipFps: 'fast' }).clipFps, 30);
  assert.equal(profile.recorderArgs({ clipFps: 'unlocked' }).at(profile.recorderArgs({}).indexOf('--fps') + 1), 'unlocked');
  assert.equal(profile.fixedFps(profile.normalize({ clipFps: 'unlocked' })), 60, 'Linux recorders take a number');
  assert.equal(profile.fixedFps(profile.normalize({ clipFps: 30 })), 30);
  const sixty = profile.estimateMegabytes({ clipSeconds: 30, clipFps: 60 });
  const unlocked = profile.estimateMegabytes({ clipSeconds: 30, clipFps: 'unlocked' });
  assert.ok(unlocked > sixty * 1.2 && unlocked < sixty * 1.4, `unlocked is estimated at twice the 30 FPS rate, got ${unlocked} against ${sixty}`);
});

test('the estimate uses the bitrates and frame rate steps the recorder encodes with', () => {
  // video.rs decides the real rate; the estimate on the Settings page mirrors it.
  const rust = (pattern) => Number(recorderSource.match(pattern)[1]);
  const bpp = { low: rust(/"low" => ([\d.]+),/), medium: rust(/_ => ([\d.]+),/), high: rust(/"high" => ([\d.]+),/) };
  const [, over60, over30] = recorderSource.match(/if fps > 60 \{\s*([\d.]+)\s*\} else if fps > 30 \{\s*([\d.]+)/).map(Number);
  const bits = (options) => (profile.estimateMegabytes({ clipSeconds: 10, ...options }) * 8e6) / 10;
  const pixels = 1920 * 1080 * 30;
  const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1, `${label}: ${actual} against ${expected}`);
  near(bits({ clipQuality: 'medium' }) - bits({ clipQuality: 'low' }), pixels * (bpp.medium - bpp.low), 'low and medium');
  near(bits({ clipQuality: 'high' }) - bits({ clipQuality: 'low' }), pixels * (bpp.high - bpp.low), 'low and high');
  near(bits({ clipFps: 60 }) - bits({}), pixels * bpp.medium * (over30 - 1), '60 FPS');
  near(bits({ clipFps: 'unlocked' }) - bits({}), pixels * bpp.medium * (over60 - 1), 'above 60 FPS');
});

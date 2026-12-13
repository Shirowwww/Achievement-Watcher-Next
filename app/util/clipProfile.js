'use strict';

// Clip settings for the Settings page and the Watchdog, which loads this same file through
// sharedAppModulePath (watchdog/notification/clip.js).

// 60 s is also the longest clip aw-next-clip joins unlocks into (LONGEST_CLIP in main.rs).
const SECONDS = { min: 10, max: 60, fallback: 20 };
const CODECS = ['h264', 'hevc', 'av1'];
const RESOLUTIONS = ['native', '2160', '1440', '1080', '720'];
// 'unlocked' follows the refresh rate of the screen being recorded (120, 144, 240 Hz...).
const FRAME_RATES = [30, 60, 'unlocked'];
const QUALITIES = ['low', 'medium', 'high'];
const AUDIO = ['game', 'all'];
// Linux only: gpu-screen-recorder when it is installed, or the app's own software encoder.
const ENGINES = ['gpu', 'software'];
// Windows only: the game's window alone, or the whole monitor showing it.
const CAPTURES = ['game', 'screen'];
// Unlocks close together: one clip holding them all, or a clip for each.
const COMBINE = ['join', 'separate'];
// Windows only: AW's own recorder, or the GPU driver's Instant Replay cut without re-encoding.
const REPLAYS = ['off', 'nvidia', 'amd'];

// Mirrors bitrate() in native/hdr-screenshot/src/bin/aw-next-clip/video.rs, which decides the real
// rate from the size it actually records at.
const BITS_PER_PIXEL = { low: 0.08, medium: 0.13, high: 0.22 };
const AUDIO_BITS = 160000;
// Linux recorders take a number; the screen rate is not followed there.
const LINUX_UNLOCKED_FPS = 60;

function pick(value, allowed, fallback) {
  const match = allowed.find((option) => String(option) === String(value));
  return match === undefined ? fallback : match;
}

// Settings saved from the page arrive as strings, so every field is read by value.
// The seconds kept before the unlock: half the clip until the user chooses, never more than all of it.
function secondsBefore(value, clipSeconds) {
  const before = value === '' || value == null ? NaN : Math.round(Number(value));
  return Number.isFinite(before) ? Math.min(clipSeconds, Math.max(0, before)) : Math.round(clipSeconds / 2);
}

function normalize(souvenir = {}) {
  const read = Math.round(Number(souvenir.clipSeconds));
  const seconds = Number.isFinite(read) ? Math.min(SECONDS.max, Math.max(SECONDS.min, read)) : SECONDS.fallback;
  return {
    clip: souvenir.clip === true || souvenir.clip === 'true',
    clipSeconds: seconds,
    clipBefore: secondsBefore(souvenir.clipBefore, seconds),
    clipCodec: pick(souvenir.clipCodec, CODECS, 'h264'),
    clipResolution: pick(souvenir.clipResolution, RESOLUTIONS, '1080'),
    clipFps: pick(souvenir.clipFps, FRAME_RATES, 30),
    clipQuality: pick(souvenir.clipQuality, QUALITIES, 'medium'),
    clipAudio: pick(souvenir.clipAudio, AUDIO, 'game'),
    // Windows only: the default recording device mixed into the sound.
    clipMic: souvenir.clipMic === true || souvenir.clipMic === 'true',
    clipEngine: pick(souvenir.clipEngine, ENGINES, 'gpu'),
    clipCapture: pick(souvenir.clipCapture, CAPTURES, 'game'),
    clipCombine: pick(souvenir.clipCombine, COMBINE, 'join'),
    clipReplay: pick(souvenir.clipReplay, REPLAYS, 'off'),
    // Both off by default: the driver's own files are kept, and each save serves its own unlocks.
    clipReplayDelete: souvenir.clipReplayDelete === true || souvenir.clipReplayDelete === 'true',
    clipReplayHistory: souvenir.clipReplayHistory === true || souvenir.clipReplayHistory === 'true',
    // Empty means Videos\Achievement Watcher Next.
    clipDir: typeof souvenir.clipDir === 'string' ? souvenir.clipDir.trim() : '',
  };
}

// The frame rate as a number, for the recorders that cannot follow the screen.
function fixedFps(clip) {
  return clip.clipFps === 'unlocked' ? LINUX_UNLOCKED_FPS : clip.clipFps;
}

// The milliseconds recorded before and after the unlock.
function split(clip) {
  return { beforeMs: clip.clipBefore * 1000, afterMs: (clip.clipSeconds - clip.clipBefore) * 1000 };
}

function recorderArgs(souvenir = {}, pid = 0) {
  const clip = normalize(souvenir);
  const { beforeMs, afterMs } = split(clip);
  return [
    '--pid', String(Number(pid) || 0),
    '--codec', clip.clipCodec,
    '--height', clip.clipResolution === 'native' ? '0' : clip.clipResolution,
    '--fps', String(clip.clipFps),
    '--quality', clip.clipQuality,
    '--before', String(beforeMs),
    '--after', String(afterMs),
    '--audio', clip.clipAudio,
    '--hdr', souvenir.hdr === 'off' ? 'off' : 'auto',
    '--capture', clip.clipCapture,
    // Only when asked: a recorder from before this setting refuses an argument it does not know.
    ...(clip.clipCombine === 'separate' ? ['--clips', 'separate'] : []),
    ...(clip.clipMic ? ['--mic', 'default'] : []),
  ];
}

// Largest size of one clip in megabytes for a screen of the given pixel size. A constant bitrate
// encoder never exceeds its rate, and a quiet scene comes out well under it.
function estimateMegabytes(souvenir = {}, screen = { width: 1920, height: 1080 }) {
  const clip = normalize(souvenir);
  const screenHeight = Math.max(1, Number(screen.height) || 1080);
  const screenWidth = Math.max(1, Number(screen.width) || Math.round((screenHeight * 16) / 9));
  const height = clip.clipResolution === 'native' ? screenHeight : Math.min(Number(clip.clipResolution), screenHeight);
  const width = (screenWidth * height) / screenHeight;
  let bits = width * height * 30 * BITS_PER_PIXEL[clip.clipQuality];
  // Same steps as bitrate() in video.rs; an unlocked rate is assumed to be a high-refresh screen.
  if (clip.clipFps === 'unlocked') bits *= 2;
  else if (clip.clipFps > 30) bits *= 1.5;
  if (clip.clipCodec !== 'h264') bits *= 0.7;
  bits = Math.min(150e6, Math.max(1e6, bits));
  return ((bits + AUDIO_BITS) * clip.clipSeconds) / 8 / 1e6;
}

module.exports = { SECONDS, CODECS, RESOLUTIONS, FRAME_RATES, QUALITIES, AUDIO, ENGINES, CAPTURES, COMBINE, REPLAYS, normalize, split, recorderArgs, estimateMegabytes, fixedFps };

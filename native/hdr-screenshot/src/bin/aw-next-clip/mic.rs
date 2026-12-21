// The default microphone (`--mic`), mixed into the clip's one sound track. Both sources are laid
// on a timeline of the performance counter, the video's clock, and mixed a little behind real
// time so the later of the two has arrived.
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::*;
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::*;
use windows::core::*;

use crate::audio::DefaultDevice;
use crate::ring::SECOND;
use crate::{log, now};

// The encoder's rate: the voice timeline must run at the same speed.
pub const RATE: i64 = crate::audio::RATE as i64;
// A packet further than this from where its timeline ends resynchronises it to the packet's time,
// so a device clock that drifts from the performance counter stays in step with the video.
const GAP: i64 = SECOND / 50;
// Sound nobody took within this long is dropped, which bounds memory if mixing stalls.
const KEEP: i64 = 2 * SECOND;
// The microphone at its recorded level, the level Windows' own settings and boost give it.
const MIC_GAIN: f32 = 1.0;
const RETRY: Duration = Duration::from_secs(5);
const REOPEN: Duration = Duration::from_millis(500);
const POLL: Duration = Duration::from_millis(10);
// The limiter holds the mix under -1 dBFS, the margin AAC needs, and lets go over about 200 ms.
pub const CEILING: f32 = 32767.0 * 0.891;
const RELEASE: f32 = 1.0 / (0.2 * RATE as f32);

pub struct Limiter {
    level: f32,
}

impl Limiter {
    pub fn new() -> Self {
        Limiter { level: 1.0 }
    }

    // The gain for a frame whose loudest side is `peak`: 1 until a frame would clip.
    pub fn gain(&mut self, peak: f32) -> f32 {
        let wanted = if peak > CEILING { CEILING / peak } else { 1.0 };
        self.level = if wanted < self.level { wanted } else { self.level + (wanted - self.level) * RELEASE };
        // Once all but let go, quiet sound passes bit for bit again.
        if self.level > 0.999 {
            self.level = 1.0;
        }
        self.level
    }
}

// Interleaved 16-bit samples at 48 kHz from `start` on, contiguous, with silence where a source
// sent nothing.
pub struct Timeline {
    channels: usize,
    // Time of the first frame ever kept since the timeline last emptied, and frames dropped since:
    // counting frames keeps the start exact where adding each drop's length would round.
    origin: i64,
    dropped: i64,
    samples: VecDeque<i16>,
}

impl Timeline {
    pub fn new(channels: usize) -> Self {
        Timeline { channels, origin: 0, dropped: 0, samples: VecDeque::new() }
    }

    fn frames(&self) -> i64 {
        (self.samples.len() / self.channels) as i64
    }

    fn start(&self) -> i64 {
        self.origin + self.dropped * SECOND / RATE
    }

    fn end(&self) -> i64 {
        self.origin + (self.dropped + self.frames()) * SECOND / RATE
    }

    pub fn first(&self) -> Option<i64> {
        (!self.samples.is_empty()).then(|| self.start())
    }

    fn drop_front(&mut self, frames: i64) {
        let frames = frames.clamp(0, self.frames());
        self.samples.drain(..frames as usize * self.channels);
        self.dropped += frames;
        if self.samples.is_empty() {
            self.origin = self.start();
            self.dropped = 0;
        }
    }

    pub fn push(&mut self, time: i64, samples: &[i16]) {
        let mut samples = samples;
        if self.samples.is_empty() {
            self.origin = time;
            self.dropped = 0;
        } else if time - self.end() > GAP {
            let missing = ((time - self.end()).min(KEEP) * RATE / SECOND) as usize * self.channels;
            self.samples.extend(std::iter::repeat_n(0, missing));
        } else if self.end() - time > GAP {
            // The timeline ran ahead of the device: the overlapping part is let go.
            let overlap = ((self.end() - time) * RATE / SECOND) as usize * self.channels;
            samples = &samples[overlap.min(samples.len())..];
        }
        self.samples.extend(samples);
        self.drop_front(self.frames() - KEEP * RATE / SECOND);
    }

    // `frames` frames from `time` on, silence where there is nothing; what came before is dropped.
    pub fn take(&mut self, time: i64, frames: usize) -> Vec<i16> {
        let mut out = vec![0; frames * self.channels];
        if self.samples.is_empty() {
            return out;
        }
        self.drop_front((time - self.start()) * RATE / SECOND);
        if self.samples.is_empty() {
            return out;
        }
        let lead = ((self.start() - time).max(0) * RATE / SECOND) as usize;
        if lead >= frames {
            return out;
        }
        let count = (frames - lead).min(self.frames() as usize);
        for (slot, sample) in out[lead * self.channels..].iter_mut().zip(self.samples.drain(..count * self.channels)) {
            *slot = sample;
        }
        self.dropped += count as i64;
        if self.samples.is_empty() {
            self.origin = self.start();
            self.dropped = 0;
        }
        out
    }
}

// Stereo game sound plus the mono microphone on both sides, held under the ceiling.
pub fn mix(game: &[i16], mic: &[i16], limiter: &mut Limiter) -> Vec<u8> {
    let mut out = Vec::with_capacity(game.len() * 2);
    for (frame, &voice) in game.chunks_exact(2).zip(mic.iter().chain(std::iter::repeat(&0))) {
        let voice = f32::from(voice) * MIC_GAIN;
        let (left, right) = (f32::from(frame[0]) + voice, f32::from(frame[1]) + voice);
        let gain = limiter.gain(left.abs().max(right.abs()));
        for side in [left, right] {
            out.extend_from_slice(&((side * gain).round().clamp(-32768.0, 32767.0) as i16).to_le_bytes());
        }
    }
    out
}

pub fn samples(pcm: &[u8]) -> Vec<i16> {
    pcm.chunks_exact(2).map(|pair| i16::from_le_bytes([pair[0], pair[1]])).collect()
}

fn reason(error: &Error) -> String {
    let code = error.code();
    if code == E_ACCESSDENIED {
        "Windows privacy settings do not let desktop apps use the microphone".into()
    } else if code == HRESULT::from_win32(ERROR_NOT_FOUND.0) {
        "no microphone is connected".into()
    } else if code == AUDCLNT_E_DEVICE_INVALIDATED {
        "the microphone was unplugged or turned off".into()
    } else {
        crate::audio::describe(error)
    }
}

// Records the default capture device until `stop`, without ever failing the clip: a missing,
// refused or unplugged microphone is logged once and asked for again every few seconds, and a
// new default device is followed.
pub fn run(timeline: &Mutex<Timeline>, stop: impl Fn() -> bool) {
    let mut last = String::new();
    while !stop() {
        let error = match capture(timeline, &stop, &mut last) {
            // Stopped, or the default device changed: the loop decides.
            Ok(()) => continue,
            Err(error) => reason(&error),
        };
        // A microphone lost while recording (`last` cleared on opening) is asked for again at once.
        let wait = if last.is_empty() { REOPEN } else { RETRY };
        if error != last {
            log(&format!("microphone left out of clips: {error}"));
            last = error;
        }
        let waited = Instant::now();
        while !stop() && waited.elapsed() < wait {
            std::thread::sleep(Duration::from_millis(100));
        }
    }
}

fn capture(timeline: &Mutex<Timeline>, stop: &impl Fn() -> bool, last: &mut String) -> Result<()> {
    unsafe {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let device = devices.GetDefaultAudioEndpoint(eCapture, eConsole)?;
        let mut follow = DefaultDevice::new(&devices, eCapture, &device)?;
        let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;
        // One channel at 48 kHz: Windows converts the device's own format.
        let reader = crate::audio::start(&client, crate::route::CENTRE, false)?;
        log("microphone: default recording device");
        last.clear();
        let mut moved = || {
            let moved = follow.moved();
            if moved {
                log("default recording device changed, following it");
            }
            moved
        };
        let result = read(&reader, timeline, || stop() || moved());
        let _ = client.Stop();
        result
    }
}

fn read(reader: &IAudioCaptureClient, timeline: &Mutex<Timeline>, mut stop: impl FnMut() -> bool) -> Result<()> {
    unsafe {
        while !stop() {
            std::thread::sleep(POLL);
            while reader.GetNextPacketSize()? > 0 {
                let mut data = std::ptr::null_mut();
                let (mut frames, mut flags, mut position) = (0u32, 0u32, 0u64);
                reader.GetBuffer(&mut data, &mut frames, &mut flags, None, Some(&mut position))?;
                let voice = if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null() {
                    vec![0; frames as usize]
                } else {
                    std::slice::from_raw_parts(data as *const i16, frames as usize).to_vec()
                };
                reader.ReleaseBuffer(frames)?;
                if frames == 0 {
                    continue;
                }
                let time = if position != 0 { position as i64 } else { now() - frames as i64 * SECOND / RATE };
                timeline.lock().unwrap().push(time, &voice);
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MS: i64 = SECOND / 1000;

    fn frames_at(timeline: &mut Timeline, time: i64, frames: usize) -> Vec<i16> {
        timeline.take(time, frames)
    }

    #[test]
    fn the_microphone_reaches_both_sides_over_the_game() {
        let mut limiter = Limiter::new();
        let out = samples(&mix(&[1000, -2000, 0, 0], &[500, -300], &mut limiter));
        assert_eq!(out, vec![1500, -1500, -300, -300]);
    }

    #[test]
    fn a_missing_microphone_leaves_the_game_untouched() {
        let mut limiter = Limiter::new();
        let out = samples(&mix(&[1200, -800], &[], &mut limiter));
        assert_eq!(out, vec![1200, -800]);
    }

    #[test]
    fn a_loud_game_and_voice_together_never_clip_then_quiet_sound_passes_whole() {
        let mut limiter = Limiter::new();
        let game = [30000i16, -30000].repeat(480);
        let voice = [20000i16; 480];
        let out = samples(&mix(&game, &voice, &mut limiter));
        let peak = out.iter().map(|sample| sample.unsigned_abs()).max().unwrap();
        assert!(f32::from(peak) <= CEILING + 1.0, "peak {peak}");
        // Two seconds of silence later, the limiter has let go.
        mix(&[0i16; 2].repeat(2 * RATE as usize), &[], &mut limiter);
        assert_eq!(samples(&mix(&[1000, 1000], &[100], &mut limiter)), vec![1100, 1100]);
    }

    #[test]
    fn a_timeline_gives_back_what_was_pushed_at_its_time() {
        let mut timeline = Timeline::new(1);
        timeline.push(1000 * MS, &[1, 2, 3, 4]);
        // 48 frames are a millisecond: asking from 1 ms earlier gives 48 frames of silence first.
        let out = frames_at(&mut timeline, 999 * MS, 52);
        assert_eq!(&out[..48], &[0; 48]);
        assert_eq!(&out[48..], &[1, 2, 3, 4]);
        assert_eq!(timeline.first(), None, "what was taken is gone");
    }

    #[test]
    fn a_timeline_drops_what_comes_before_the_time_asked_for() {
        let mut timeline = Timeline::new(2);
        let packet: Vec<i16> = (0..96 * 2).map(|n| n as i16).collect();
        timeline.push(0, &packet);
        // One millisecond in: the first 48 stereo frames are skipped.
        let out = frames_at(&mut timeline, MS, 48);
        assert_eq!(out, (96..192).map(|n| n as i16).collect::<Vec<_>>());
    }

    #[test]
    fn a_pause_in_a_source_is_kept_as_silence() {
        let mut timeline = Timeline::new(1);
        timeline.push(0, &[7; 48]);
        timeline.push(100 * MS, &[9; 48]);
        let out = frames_at(&mut timeline, 0, 4848);
        assert!(out[..48].iter().all(|&s| s == 7));
        assert!(out[48..4800].iter().all(|&s| s == 0));
        assert!(out[4800..].iter().all(|&s| s == 9));
    }

    #[test]
    fn a_device_clock_running_fast_is_pulled_back_to_the_counter() {
        let mut timeline = Timeline::new(1);
        timeline.push(0, &[1; 4800]);
        // The device says this packet starts 50 ms earlier than where the timeline ends.
        timeline.push(50 * MS, &[2; 4800]);
        let out = frames_at(&mut timeline, 0, 7200);
        assert!(out[..4800].iter().all(|&s| s == 1));
        assert!(out[4800..].iter().all(|&s| s == 2), "the overlap is dropped, the rest follows on");
    }

    #[test]
    fn a_timeline_nobody_reads_keeps_only_its_last_seconds() {
        let mut timeline = Timeline::new(1);
        for second in 0..10 {
            timeline.push(second * SECOND, &vec![second as i16; RATE as usize]);
        }
        assert_eq!(timeline.first(), Some(8 * SECOND));
        assert_eq!(timeline.frames(), 2 * RATE);
    }

    #[test]
    fn taking_in_small_steps_loses_no_frame_to_rounding() {
        let mut timeline = Timeline::new(1);
        let all: Vec<i16> = (0..RATE / 2).map(|n| n as i16).collect();
        timeline.push(0, &all);
        let mut got = Vec::new();
        let mut time = 0;
        // 10 ms steps, each 480 frames, timed like the encoder times them.
        for _ in 0..50 {
            got.extend(timeline.take(time, 480));
            time += 480 * SECOND / RATE;
        }
        assert_eq!(got, all);
    }
}

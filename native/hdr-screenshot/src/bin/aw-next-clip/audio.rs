// What the game plays (process loopback on its process tree, see route.rs for a game that plays to
// a pad) or everything the PC plays, encoded to AAC by Windows' own encoder and timed on the same
// clock as the video.
use std::mem::ManuallyDrop;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, mpsc};
use std::time::Duration;

use windows::Win32::Foundation::*;
use windows::Win32::Media::Audio::*;
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::StructuredStorage::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::Threading::AvSetMmThreadCharacteristicsW;
use windows::Win32::System::Variant::VT_BLOB;
use windows::core::*;

use crate::mic::{self, Limiter, Timeline};
use crate::ring::{Packet, SECOND};
use crate::route::{self, Route, Watch};
use crate::{AudioSource, Config, Shared, log, now};

pub const RATE: u32 = 48_000;
const FRAME_BYTES: usize = 4;
// Longer gaps than this in the loopback stream are filled with silence to keep the clock honest.
const GAP: i64 = SECOND / 50;
// With the microphone on, sound is mixed this far behind real time, so both sources have arrived.
const HOLD: i64 = SECOND / 10;
// Longest silence encoded in one go after the sound stopped, as for a gap in the loopback.
const LONGEST_FILL: i64 = 10 * SECOND;

// The game's sound and the microphone, laid on one timeline before they are encoded together.
struct Mixer<'a> {
    game: Timeline,
    mic: &'a Mutex<Timeline>,
    limiter: Limiter,
}

#[implement(IActivateAudioInterfaceCompletionHandler, IAgileObject)]
struct Activated(mpsc::Sender<()>);

impl IActivateAudioInterfaceCompletionHandler_Impl for Activated_Impl {
    fn ActivateCompleted(&self, _operation: Ref<IActivateAudioInterfaceAsyncOperation>) -> Result<()> {
        let _ = self.0.send(());
        Ok(())
    }
}

impl IAgileObject_Impl for Activated_Impl {}

fn process_client(pid: u32) -> Result<IAudioClient> {
    unsafe {
        let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
            ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
            Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
                ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS { TargetProcessId: pid, ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE },
            },
        };
        let mut variant = PROPVARIANT::default();
        (*variant.Anonymous.Anonymous).vt = VT_BLOB;
        (*variant.Anonymous.Anonymous).Anonymous.blob = BLOB { cbSize: size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32, pBlobData: &mut params as *mut _ as *mut u8 };
        let (sender, receiver) = mpsc::channel();
        let handler: IActivateAudioInterfaceCompletionHandler = Activated(sender).into();
        let operation = ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, &IAudioClient::IID, Some(&variant), &handler);
        // The blob points at `params`, which the variant does not own.
        std::mem::forget(variant);
        let operation = operation?;
        receiver.recv_timeout(Duration::from_secs(5)).map_err(|_| Error::new(E_FAIL, "process loopback did not answer"))?;
        let mut result = HRESULT(0);
        let mut client = None;
        operation.GetActivateResult(&mut result, &mut client)?;
        result.ok()?;
        client.ok_or_else(|| Error::new(E_FAIL, "no audio client"))?.cast()
    }
}

// An endpoint loopback, mixed down here when the endpoint is wider than stereo.
fn endpoint_client(id: Option<&str>) -> Result<(IAudioClient, Mix)> {
    unsafe {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let device = match id {
            Some(id) => devices.GetDevice(&HSTRING::from(id))?,
            None => devices.GetDefaultAudioEndpoint(eRender, eConsole)?,
        };
        let mask = route::mix_mask(&device);
        let mix = if route::folds(mask) { Mix::new(mask, mask, 0) } else { Mix::stereo() };
        Ok((device.Activate(CLSCTX_ALL, None)?, mix))
    }
}

fn aac_encoder() -> Result<IMFTransform> {
    unsafe {
        let input = MFT_REGISTER_TYPE_INFO { guidMajorType: MFMediaType_Audio, guidSubtype: MFAudioFormat_PCM };
        let output = MFT_REGISTER_TYPE_INFO { guidMajorType: MFMediaType_Audio, guidSubtype: MFAudioFormat_AAC };
        let mut list: *mut Option<IMFActivate> = std::ptr::null_mut();
        let mut count = 0;
        MFTEnumEx(MFT_CATEGORY_AUDIO_ENCODER, MFT_ENUM_FLAG_SYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER, Some(&input), Some(&output), &mut list, &mut count)?;
        let found = std::slice::from_raw_parts(list, count as usize).iter().flatten().next().cloned();
        for item in std::slice::from_raw_parts_mut(list, count as usize) {
            drop(item.take());
        }
        if !list.is_null() {
            CoTaskMemFree(Some(list as *const _));
        }
        let encoder: IMFTransform = found.ok_or_else(|| Error::new(E_FAIL, "no AAC encoder"))?.ActivateObject()?;
        let pcm = MFCreateMediaType()?;
        pcm.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
        pcm.SetGUID(&MF_MT_SUBTYPE, &MFAudioFormat_PCM)?;
        pcm.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
        pcm.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE)?;
        pcm.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, 2)?;
        pcm.SetUINT32(&MF_MT_AUDIO_BLOCK_ALIGNMENT, FRAME_BYTES as u32)?;
        pcm.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, RATE * FRAME_BYTES as u32)?;
        encoder.SetInputType(0, &pcm, 0)?;
        let aac = MFCreateMediaType()?;
        aac.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
        aac.SetGUID(&MF_MT_SUBTYPE, &MFAudioFormat_AAC)?;
        aac.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
        aac.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE)?;
        aac.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, 2)?;
        // 20000 bytes a second is 160 kb/s, one of the four rates this encoder accepts.
        aac.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, 20_000)?;
        aac.SetUINT32(&MF_MT_AAC_PAYLOAD_TYPE, 0)?;
        encoder.SetOutputType(0, &aac, 0)?;
        encoder.ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)?;
        Ok(encoder)
    }
}

struct Pipeline<'a> {
    encoder: IMFTransform,
    // Performance-counter time of the next PCM frame to encode.
    next: Option<i64>,
    mixer: Option<Mixer<'a>>,
}

impl Pipeline<'_> {
    // Encodes the mix of both timelines up to `until`.
    fn pull(&mut self, until: i64, shared: &Shared) -> Result<()> {
        let Some(mixer) = self.mixer.as_mut() else { return Ok(()) };
        let first = match self.next {
            Some(next) => Some(next.max(until - LONGEST_FILL)),
            None => [mixer.game.first(), mixer.mic.lock().unwrap().first()].into_iter().flatten().min(),
        };
        let Some(start) = first else { return Ok(()) };
        let frames = (until - start) * RATE as i64 / SECOND;
        if frames <= 0 {
            return Ok(());
        }
        let game = mixer.game.take(start, frames as usize);
        let voice = mixer.mic.lock().unwrap().take(start, frames as usize);
        let pcm = mic::mix(&game, &voice, &mut mixer.limiter);
        self.encode(&pcm, start, shared)
    }

    fn encode(&mut self, pcm: &[u8], time: i64, shared: &Shared) -> Result<()> {
        unsafe {
            let frames = (pcm.len() / FRAME_BYTES) as i64;
            let buffer = MFCreateMemoryBuffer(pcm.len() as u32)?;
            let mut target = std::ptr::null_mut();
            buffer.Lock(&mut target, None, None)?;
            std::ptr::copy_nonoverlapping(pcm.as_ptr(), target, pcm.len());
            buffer.Unlock()?;
            buffer.SetCurrentLength(pcm.len() as u32)?;
            let sample = MFCreateSample()?;
            sample.AddBuffer(&buffer)?;
            sample.SetSampleTime(time)?;
            sample.SetSampleDuration(frames * SECOND / RATE as i64)?;
            self.encoder.ProcessInput(0, &sample, 0)?;
            self.next = Some(time + frames * SECOND / RATE as i64);
            self.drain(shared)
        }
    }

    fn drain(&mut self, shared: &Shared) -> Result<()> {
        unsafe {
            let size = self.encoder.GetOutputStreamInfo(0)?.cbSize.max(8192);
            loop {
                let sample = MFCreateSample()?;
                sample.AddBuffer(&MFCreateMemoryBuffer(size)?)?;
                let mut buffers = [MFT_OUTPUT_DATA_BUFFER { dwStreamID: 0, pSample: ManuallyDrop::new(Some(sample)), dwStatus: 0, pEvents: ManuallyDrop::new(None) }];
                let mut status = 0;
                let result = self.encoder.ProcessOutput(0, &mut buffers, &mut status);
                let sample = ManuallyDrop::take(&mut buffers[0].pSample).unwrap();
                drop(ManuallyDrop::take(&mut buffers[0].pEvents));
                match result {
                    Ok(()) => {
                        let buffer = sample.ConvertToContiguousBuffer()?;
                        let mut data = std::ptr::null_mut();
                        let mut length = 0;
                        buffer.Lock(&mut data, None, Some(&mut length))?;
                        let bytes = std::slice::from_raw_parts(data, length as usize).to_vec();
                        buffer.Unlock()?;
                        let packet = Packet { time: sample.GetSampleTime()?, duration: sample.GetSampleDuration().unwrap_or(0), key: true, data: bytes };
                        shared.ring.lock().unwrap().push_audio(packet);
                    }
                    Err(error) if error.code() == MF_E_TRANSFORM_NEED_MORE_INPUT => return Ok(()),
                    Err(error) => return Err(error),
                }
            }
        }
    }
}

// Windows' gains (left, right) for each speaker position, lowest bit first, when it mixes an
// endpoint down to stereo, measured on 7.1, 5.1, 4.0, 3.0 and 2.1 endpoints within 1%. Windows then
// divides each side by its sum over the endpoint's positions, which leaves a stereo game on a 7.1
// headset 13.6 dB low; here the front pair stays whole and a limiter keeps the sum from clipping.
const DOWNMIX: [(f32, f32); 11] = [
    (1.0, 0.0),
    (0.0, 1.0),
    (0.707, 0.707),
    (0.3, 0.3),
    (0.854, 0.522),
    (0.522, 0.854),
    (0.924, 0.383),
    (0.383, 0.924),
    (0.707, 0.707),
    (0.913, 0.404),
    (0.404, 0.913),
];
// Positions past side right (the top speakers): centred.
const CENTRED: (f32, f32) = (0.707, 0.707);
// The positions a client is captured at, and the gains that turn them into the encoder's stereo,
// one pair a captured channel; none when the capture is already stereo.
struct Mix {
    mask: u32,
    gains: Option<Vec<(f32, f32)>>,
    limiter: Limiter,
}

impl Mix {
    fn stereo() -> Self {
        Mix { mask: route::FRONT, gains: None, limiter: Limiter::new() }
    }

    fn new(mask: u32, speakers: u32, drop: u32) -> Self {
        let gain = |bit: u32| match DOWNMIX.get(bit as usize) {
            // Mono speakers sit at the centre, and Windows gives them to both sides whole.
            Some(_) if 1 << bit == route::CENTRE && speakers == route::CENTRE => (1.0, 1.0),
            Some(&gains) => gains,
            None => CENTRED,
        };
        let gains = (0..32).filter(|bit| mask & (1 << bit) != 0).map(|bit| if drop & (1 << bit) != 0 { (0.0, 0.0) } else { gain(bit) }).collect();
        Mix { mask, gains: Some(gains), limiter: Limiter::new() }
    }

    fn channels(&self) -> usize {
        self.mask.count_ones() as usize
    }

    fn apply(&mut self, data: &[u8]) -> Vec<u8> {
        let Some(gains) = &self.gains else { return data.to_vec() };
        let mut out = Vec::with_capacity(data.len() / gains.len() * 2);
        for frame in data.chunks_exact(gains.len() * 2) {
            let (mut left, mut right) = (0.0f32, 0.0f32);
            for (sample, &(l, r)) in frame.chunks_exact(2).zip(gains) {
                let value = f32::from(i16::from_le_bytes([sample[0], sample[1]]));
                left += value * l;
                right += value * r;
            }
            let gain = self.limiter.gain(left.abs().max(right.abs()));
            for side in [left, right] {
                out.extend_from_slice(&((side * gain).round().clamp(-32768.0, 32767.0) as i16).to_le_bytes());
            }
        }
        out
    }
}

fn open(config: &Config, route: &Route) -> Result<(IAudioClient, String, Mix)> {
    if config.audio != AudioSource::Game || config.pid == 0 {
        let (client, mix) = endpoint_client(None)?;
        return Ok((client, "pc".into(), mix));
    }
    let opened = match route {
        Route::Game => process_client(config.pid).map(|client| (client, Mix::stereo())),
        Route::GameMix { mask, speakers, drop, .. } => process_client(config.pid).map(|client| (client, Mix::new(*mask, *speakers, *drop))),
        Route::Endpoint { id, .. } => endpoint_client(Some(id)),
    };
    match opened {
        Ok((client, mix)) => Ok((client, route::describe(route), mix)),
        Err(error) => {
            log(&format!("game audio unavailable ({}), recording the whole PC", error.message()));
            let (client, mix) = endpoint_client(None)?;
            Ok((client, "pc".into(), mix))
        }
    }
}

// 16-bit PCM (WAVE_FORMAT_EXTENSIBLE) at the speaker positions of `mask`, lowest bit first.
fn format(mask: u32) -> WAVEFORMATEXTENSIBLE {
    let channels = mask.count_ones() as u16;
    WAVEFORMATEXTENSIBLE {
        Format: WAVEFORMATEX {
            wFormatTag: 0xFFFE,
            nChannels: channels,
            nSamplesPerSec: RATE,
            nAvgBytesPerSec: RATE * channels as u32 * 2,
            nBlockAlign: channels * 2,
            wBitsPerSample: 16,
            cbSize: (size_of::<WAVEFORMATEXTENSIBLE>() - size_of::<WAVEFORMATEX>()) as u16,
        },
        Samples: WAVEFORMATEXTENSIBLE_0 { wValidBitsPerSample: 16 },
        dwChannelMask: mask,
        // KSDATAFORMAT_SUBTYPE_PCM.
        SubFormat: GUID::from_u128(0x00000001_0000_0010_8000_00aa00389b71),
    }
}

// Shared mode at 48 kHz 16-bit: Windows resamples and converts whatever the device runs at.
pub fn start(client: &IAudioClient, mask: u32, loopback: bool) -> Result<IAudioCaptureClient> {
    unsafe {
        let format = format(mask);
        let direction = if loopback { AUDCLNT_STREAMFLAGS_LOOPBACK } else { 0 };
        client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            direction | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
            2 * SECOND / 10,
            0,
            &format.Format,
            None,
        )?;
        let reader = client.GetService()?;
        client.Start()?;
        Ok(reader)
    }
}

// Reads one opened client until the recorder stops or the watch picks another route.
fn read(reader: &IAudioCaptureClient, mix: &mut Mix, pipeline: &mut Pipeline, shared: &Shared, changed: impl Fn() -> bool) -> Result<()> {
    unsafe {
        while !shared.stop.load(Ordering::Relaxed) && !changed() {
            std::thread::sleep(Duration::from_millis(10));
            while reader.GetNextPacketSize()? > 0 {
                let mut data = std::ptr::null_mut();
                let (mut frames, mut flags, mut position) = (0u32, 0u32, 0u64);
                reader.GetBuffer(&mut data, &mut frames, &mut flags, None, Some(&mut position))?;
                let bytes = frames as usize * FRAME_BYTES;
                let pcm = if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null() {
                    vec![0; bytes]
                } else {
                    mix.apply(std::slice::from_raw_parts(data, frames as usize * mix.channels() * 2))
                };
                reader.ReleaseBuffer(frames)?;
                if bytes == 0 {
                    continue;
                }
                let captured = if position != 0 { position as i64 } else { now() - frames as i64 * SECOND / RATE as i64 };
                if let Some(mixer) = pipeline.mixer.as_mut() {
                    mixer.game.push(captured, &mic::samples(&pcm));
                    continue;
                }
                let time = match pipeline.next {
                    Some(next) if captured - next > GAP => {
                        // Nothing was playing for a while: keep the timeline by encoding the silence.
                        let missing = ((captured - next).min(10 * SECOND) * RATE as i64 / SECOND) as usize;
                        pipeline.encode(&vec![0; missing * FRAME_BYTES], next, shared)?;
                        pipeline.next.unwrap()
                    }
                    // Never step back: the encoder and the MP4 need increasing times.
                    Some(next) => next,
                    None => captured,
                };
                pipeline.encode(&pcm, time, shared)?;
            }
            // The microphone keeps the track going while the game is silent and sends nothing.
            pipeline.pull(now() - HOLD, shared)?;
        }
        Ok(())
    }
}

fn capture(config: &Config, shared: &Shared, watch: Option<&Watch>, voice: Option<&Mutex<Timeline>>) -> Result<()> {
    unsafe {
        let mut task = 0;
        let _ = AvSetMmThreadCharacteristicsW(w!("Audio"), &mut task);
        let mixer = voice.map(|mic| Mixer { game: Timeline::new(2), mic, limiter: Limiter::new() });
        let mut pipeline = Pipeline { encoder: aac_encoder()?, next: None, mixer };
        *shared.audio_type.lock().unwrap() = Some(crate::type_blob(&pipeline.encoder.GetOutputCurrentType(0)?)?);
        // A new route reopens the client; the encoder and its timeline go on over the gap.
        while !shared.stop.load(Ordering::Relaxed) {
            let seen = watch.map_or(0, |watch| watch.version.load(Ordering::Acquire));
            let route = watch.map_or(Route::Game, Watch::route);
            let (client, source, mut mix) = open(config, &route)?;
            let reader = start(&client, mix.mask, true)?;
            log(&format!("audio: {source}{}", if mix.gains.is_some() { format!(", channels {:#x} mixed down here", mix.mask) } else { String::new() }));
            let changed = || watch.is_some_and(|watch| watch.version.load(Ordering::Acquire) != seen);
            let result = read(&reader, &mut mix, &mut pipeline, shared, changed);
            let _ = client.Stop();
            result?;
        }
        Ok(())
    }
}

pub fn run(config: &Config, shared: &Shared) {
    if config.audio == AudioSource::Off {
        return;
    }
    let watch = (config.audio == AudioSource::Game && config.pid != 0).then(|| Watch::new(config.pid));
    let voice = config.mic.then(|| Mutex::new(Timeline::new(1)));
    let done = AtomicBool::new(false);
    std::thread::scope(|scope| {
        if let Some(voice) = &voice {
            let done = &done;
            scope.spawn(move || {
                unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                }
                mic::run(voice, || done.load(Ordering::Relaxed) || shared.stop.load(Ordering::Relaxed));
            });
        }
        if let Some(watch) = &watch {
            let done = &done;
            scope.spawn(move || {
                unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                }
                watch.run(config.pid, || done.load(Ordering::Relaxed) || shared.stop.load(Ordering::Relaxed));
            });
        }
        if let Err(error) = capture(config, shared, watch.as_ref(), voice.as_ref()) {
            log(&format!("audio stopped, clips continue without sound: {}", error.message()));
        }
        done.store(true, Ordering::Relaxed);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mic::CEILING;

    fn pcm(samples: &[i16]) -> Vec<u8> {
        samples.iter().flat_map(|sample| sample.to_le_bytes()).collect()
    }

    fn left_gains(mix: &Mix) -> Vec<f32> {
        mix.gains.as_ref().unwrap().iter().map(|&(left, _)| left).collect()
    }

    #[test]
    fn stereo_speakers_beside_a_dualsense_keep_their_front_pair_untouched() {
        // Two quad frames: front left and right, then the back pair a DualSense uses for haptics.
        let mut mix = Mix::new(0x33, 0x3, 0x30);
        assert_eq!(mix.apply(&pcm(&[1000, -2000, 9000, 9001, 3, 4, 9002, 9003])), pcm(&[1000, -2000, 3, 4]));
        assert_eq!(Mix::stereo().apply(&pcm(&[1, 2])), pcm(&[1, 2]));
    }

    #[test]
    fn a_stereo_game_on_a_7_1_headset_keeps_its_full_level() {
        // Windows' own stereo capture gives the front pair 0.208 here: 13.6 dB low.
        let mut mix = Mix::new(0x63F, 0x63F, 0);
        let frame = pcm(&[12000, -8000, 0, 0, 0, 0, 0, 0]);
        assert_eq!(mix.apply(&frame), pcm(&[12000, -8000]));
    }

    #[test]
    fn surround_keeps_the_panning_windows_gives_it() {
        // Windows' left gains on a 7.1 endpoint, measured with one tone a channel.
        let measured = [0.208, 0.0, 0.147, 0.065, 0.177, 0.109, 0.190, 0.084];
        let gains = left_gains(&Mix::new(0x63F, 0x63F, 0));
        for (index, (gain, expected)) in gains.iter().zip(measured).enumerate() {
            assert!((gain * measured[0] - expected).abs() < 0.004, "channel {index}: {} against {expected}", gain * measured[0]);
        }
    }

    #[test]
    fn a_7_1_headset_beside_a_dualsense_loses_only_the_back_pair() {
        let dropped = left_gains(&Mix::new(0x63F, 0x63F, 0x30));
        let whole = left_gains(&Mix::new(0x63F, 0x63F, 0));
        for (index, (dropped, whole)) in dropped.iter().zip(&whole).enumerate() {
            let expected = if index == 4 || index == 5 { 0.0 } else { *whole };
            assert_eq!(*dropped, expected, "channel {index}");
        }
    }

    #[test]
    fn mono_speakers_reach_both_sides_whole() {
        let gains = Mix::new(0x37, 0x4, 0x30).gains.unwrap();
        assert_eq!(gains[2], (1.0, 1.0));
        // Beside other speakers, the centre is the usual 3 dB down.
        assert_eq!(Mix::new(0x63F, 0x63F, 0).gains.unwrap()[2], (0.707, 0.707));
    }

    #[test]
    fn the_limiter_stops_a_loud_mix_short_of_clipping_then_lets_go() {
        let mut mix = Mix::new(0x63F, 0x63F, 0);
        let loud = pcm(&[30000; 8].repeat(480));
        let out = mix.apply(&loud);
        let peak = out.chunks_exact(2).map(|sample| i16::from_le_bytes([sample[0], sample[1]]).unsigned_abs()).max().unwrap();
        assert!(f32::from(peak) <= CEILING + 1.0 && f32::from(peak) > CEILING - 100.0, "peak {peak}");
        // Two seconds later, the gain is back to 1 and quiet sound passes untouched.
        mix.apply(&pcm(&[0; 8].repeat(2 * RATE as usize)));
        assert_eq!(mix.apply(&pcm(&[1000, -1000, 0, 0, 0, 0, 0, 0])), pcm(&[1000, -1000]));
    }

    #[test]
    fn quiet_sound_is_never_touched_by_the_limiter() {
        let mut mix = Mix::new(0x63F, 0x63F, 0);
        let frame = pcm(&[1000, 1000, 1000, 0, 1000, 1000, 1000, 1000]);
        let expected = (1000.0f32 * (1.0 + 0.707 + 0.854 + 0.522 + 0.913 + 0.404)).round() as i16;
        assert_eq!(mix.apply(&frame), pcm(&[expected, expected]));
    }

    #[test]
    fn the_capture_format_lists_one_channel_per_speaker_position() {
        let quad = format(0x33);
        assert_eq!({ quad.Format.nChannels }, 4);
        assert_eq!({ quad.Format.nBlockAlign }, 8);
        assert_eq!({ quad.dwChannelMask }, 0x33);
        assert_eq!({ quad.Format.cbSize }, 22);
    }
}

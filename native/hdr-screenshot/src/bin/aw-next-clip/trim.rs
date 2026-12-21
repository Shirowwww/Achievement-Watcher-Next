// Cuts a stretch out of MP4 files another program recorded (the GPU driver's Instant Replay)
// without re-encoding: Media Foundation's MP4 source hands out the compressed samples and mux.rs
// writes them from the keyframe before the start, with an edit list that begins playback at the
// start itself (a driver may save one keyframe every 30 s). Several files saved one after another
// can be joined when each later one starts on a keyframe and all share one format.
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
use windows::Win32::System::Variant::VT_I8;
use windows::core::{GUID, HSTRING};

use crate::mux;
use crate::ring::{Clip, Packet, SECOND};

// A clip is at most 60 s and the history the Watchdog joins at most 145 s.
const MAX_SPAN: i64 = 180 * SECOND;
// Seeking lands on a keyframe at or before the position; this much earlier covers long groups.
const SEEK_MARGIN: i64 = 3 * SECOND;
const MAX_READ_BYTES: usize = 2 << 30;
// Two pieces may meet this far apart: the Watchdog places them from save times, not frame times.
const SEAM_TOLERANCE: i64 = SECOND / 2;

pub struct Source {
    pub path: String,
    // Where the file starts in the timeline of the first one.
    pub offset: i64,
}

pub struct Request {
    pub output: String,
    pub start: i64,
    pub end: i64,
    pub sources: Vec<Source>,
}

// One file's packets over the asked span, already moved onto the first file's timeline.
pub struct Piece {
    pub video: Vec<Packet>,
    pub audio: Vec<Packet>,
}

fn millis(value: &str, name: &str) -> Result<i64, String> {
    value.parse::<i64>().ok().filter(|v| *v >= 0).map(|v| v * SECOND / 1000).ok_or_else(|| format!("{name} needs a number of milliseconds"))
}

// `--trim <out> --start <ms> --duration <ms> --source <file> [--source <file> --offset <ms>]...`
pub fn parse(args: &[String]) -> Result<Request, String> {
    let mut output = String::new();
    let (mut start, mut duration) = (None, None);
    let mut sources: Vec<Source> = Vec::new();
    let mut i = 0;
    while i < args.len() {
        let value = args.get(i + 1).cloned().ok_or_else(|| format!("{} needs a value", args[i]))?;
        match args[i].as_str() {
            "--trim" => output = value,
            "--start" => start = Some(millis(&value, "--start")?),
            "--duration" => duration = Some(millis(&value, "--duration")?),
            "--source" => sources.push(Source { path: value, offset: 0 }),
            "--offset" => {
                let later = sources.len() > 1;
                let last = sources.last_mut().filter(|_| later).ok_or("--offset follows a second --source")?;
                last.offset = millis(&value, "--offset")?;
            }
            other => return Err(format!("unknown argument {other}")),
        }
        i += 2;
    }
    let (Some(start), Some(duration)) = (start, duration) else { return Err("--start and --duration are needed".into()) };
    if output.is_empty() || sources.is_empty() {
        return Err("--trim and --source are needed".into());
    }
    if duration <= 0 || duration > MAX_SPAN {
        return Err("--duration is out of range".into());
    }
    if sources.windows(2).any(|pair| pair[1].offset <= pair[0].offset) {
        return Err("each --offset comes after the one before".into());
    }
    Ok(Request { output, start, end: start + duration, sources })
}

// Joins the pieces at each later piece's first keyframe, then cuts [start, end] from the keyframe
// at or before start, rebased to zero, with playback beginning on the frame showing at start.
// Refuses what it cannot write faithfully: a gap between pieces, a later piece that opens on a
// non-keyframe, or frames stored out of display order.
pub fn join(pieces: Vec<Piece>, start: i64, end: i64) -> Result<Clip, String> {
    let mut video: Vec<Packet> = Vec::new();
    let mut audio: Vec<Packet> = Vec::new();
    let mut iter = pieces.into_iter().peekable();
    while let Some(piece) = iter.next() {
        let seam = match iter.peek() {
            Some(next) => {
                let first = next.video.first().ok_or("a later replay has no video")?;
                if !first.key {
                    return Err("a later replay does not start on a keyframe".into());
                }
                Some(first.time)
            }
            None => None,
        };
        let before_seam = |p: &Packet| seam.is_none_or(|s| p.time < s);
        video.extend(piece.video.into_iter().filter(before_seam));
        audio.extend(piece.audio.into_iter().filter(before_seam));
        if let (Some(s), Some(last)) = (seam, video.last()) {
            if last.time + last.duration.max(0) + SEAM_TOLERANCE < s {
                return Err("there is a gap between two replays".into());
            }
        }
    }
    if video.windows(2).any(|pair| pair[1].time <= pair[0].time) {
        return Err("the replay stores frames out of display order (B-frames), which cannot be copied as they are".into());
    }
    let first = video.iter().rposition(|p| p.key && p.time <= start).or_else(|| video.iter().position(|p| p.key && p.time <= end)).ok_or("the replay holds no keyframe in the asked stretch")?;
    let origin = video[first].time;
    let rebase = |p: Packet| Packet { time: p.time - origin, ..p };
    let video: Vec<Packet> = video.into_iter().skip(first).take_while(|p| p.time <= end).map(rebase).collect();
    // On the frame showing at start: players that only begin on a whole frame stay in sync.
    let showing = video.iter().map(|p| p.time).take_while(|&t| t <= start - origin).last().unwrap_or(0);
    audio.sort_by_key(|p| p.time);
    let audio = audio.into_iter().filter(|p| p.time >= origin && p.time <= end).map(rebase).collect();
    Ok(Clip { video, audio, start: showing })
}

// The most common frame length, for the last frame of the file.
pub fn frame_length(video: &[Packet]) -> i64 {
    let mut lengths: Vec<i64> = video.windows(2).map(|pair| pair[1].time - pair[0].time).filter(|d| *d > 0).collect();
    lengths.sort_unstable();
    lengths.get(lengths.len() / 2).copied().unwrap_or(SECOND / 30)
}

struct Reader {
    reader: IMFSourceReader,
}

const VIDEO: u32 = MF_SOURCE_READER_FIRST_VIDEO_STREAM.0 as u32;
const AUDIO: u32 = MF_SOURCE_READER_FIRST_AUDIO_STREAM.0 as u32;

impl Reader {
    fn open(path: &str) -> Result<Self, String> {
        unsafe { MFCreateSourceReaderFromURL(&HSTRING::from(path), None).map(|reader| Self { reader }).map_err(|e| format!("{path}: {}", e.message())) }
    }

    fn native_type(&self, stream: u32) -> Option<Vec<u8>> {
        unsafe { self.reader.GetNativeMediaType(stream, 0).ok().and_then(|t| crate::type_blob(&t).ok()) }
    }

    fn subtype(&self, stream: u32) -> Option<GUID> {
        unsafe { self.reader.GetNativeMediaType(stream, 0).ok()?.GetGUID(&MF_MT_SUBTYPE).ok() }
    }

    fn duration(&self) -> Option<i64> {
        unsafe {
            let value = self.reader.GetPresentationAttribute(MF_SOURCE_READER_MEDIASOURCE.0 as u32, &MF_PD_DURATION).ok()?;
            Some((*value.Anonymous.Anonymous).Anonymous.uhVal as i64)
        }
    }

    fn seek(&self, time: i64) -> Result<(), String> {
        unsafe {
            let mut position = PROPVARIANT::default();
            (*position.Anonymous.Anonymous).vt = VT_I8;
            (*position.Anonymous.Anonymous).Anonymous.hVal = time.max(0);
            self.reader.SetCurrentPosition(&GUID::zeroed(), &position).map_err(|e| e.message())
        }
    }

    // The packets of one stream from `from` to `to`, in the file's own time.
    fn read(&self, stream: u32, from: i64, to: i64) -> Result<Vec<Packet>, String> {
        let mut packets = Vec::new();
        let mut bytes = 0usize;
        unsafe {
            let _ = self.reader.SetStreamSelection(MF_SOURCE_READER_ALL_STREAMS.0 as u32, false);
            self.reader.SetStreamSelection(stream, true).map_err(|e| e.message())?;
            self.seek(from)?;
            loop {
                let (mut flags, mut sample) = (0u32, None);
                self.reader.ReadSample(stream, 0, None, Some(&mut flags), None, Some(&mut sample)).map_err(|e| e.message())?;
                if flags & MF_SOURCE_READERF_ERROR.0 as u32 != 0 {
                    return Err("the replay could not be read".into());
                }
                if let Some(sample) = sample {
                    let buffer = sample.ConvertToContiguousBuffer().map_err(|e| e.message())?;
                    let (mut data, mut length) = (std::ptr::null_mut(), 0);
                    buffer.Lock(&mut data, None, Some(&mut length)).map_err(|e| e.message())?;
                    let data_bytes = std::slice::from_raw_parts(data, length as usize).to_vec();
                    let _ = buffer.Unlock();
                    let time = sample.GetSampleTime().map_err(|e| e.message())?;
                    if time > to {
                        break;
                    }
                    bytes += data_bytes.len();
                    if bytes > MAX_READ_BYTES {
                        return Err("the asked stretch of the replay is too large".into());
                    }
                    let key = stream == AUDIO || sample.GetUINT32(&MFSampleExtension_CleanPoint).unwrap_or(0) == 1;
                    packets.push(Packet { time, duration: sample.GetSampleDuration().unwrap_or(0), key, data: data_bytes });
                }
                if flags & MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 {
                    break;
                }
            }
        }
        Ok(packets)
    }
}

fn codec_name(subtype: Option<GUID>) -> &'static str {
    match subtype {
        Some(s) if s == MFVideoFormat_H264 => "h264",
        Some(s) if s == MFVideoFormat_HEVC => "hevc",
        Some(s) if s == MFVideoFormat_AV1 => "av1",
        Some(s) if s == MFAudioFormat_AAC => "aac",
        Some(_) => "other",
        None => "none",
    }
}

// `--probe <file>`: whether a replay is complete enough to open, and how long it is.
pub fn probe(path: &str) -> Result<String, String> {
    let reader = Reader::open(path)?;
    let duration = reader.duration().filter(|d| *d > 0).ok_or("the replay has no duration yet")?;
    let video = codec_name(reader.subtype(VIDEO));
    if !matches!(video, "h264" | "hevc" | "av1") {
        return Err(format!("unsupported video {video}"));
    }
    Ok(format!("probe duration={} video={video} audio={}", duration / (SECOND / 1000), codec_name(reader.subtype(AUDIO))))
}

fn read_piece(reader: &Reader, from: i64, to: i64, offset: i64) -> Result<Piece, String> {
    let shift = |mut packets: Vec<Packet>| {
        packets.iter_mut().for_each(|p| p.time += offset);
        packets
    };
    let video = reader.read(VIDEO, from, to)?;
    // The video seek lands on the keyframe before `from`, up to 30 s earlier with a driver's replay;
    // the sound is read from there too, so a player that ignores the edit list still has it.
    let sound_from = video.first().map_or(from, |p| p.time.min(from));
    let audio = if reader.native_type(AUDIO).is_some() { shift(reader.read(AUDIO, sound_from, to)?) } else { Vec::new() };
    let video = shift(video);
    Ok(Piece { video, audio })
}

pub fn trim(request: &Request) -> Result<mux::Outcome, String> {
    let readers = request.sources.iter().map(|s| Reader::open(&s.path)).collect::<Result<Vec<_>, _>>()?;
    let video_type = readers[0].native_type(VIDEO).ok_or("the replay has no video")?;
    let audio_type = readers[0].native_type(AUDIO);
    let mut pieces = Vec::new();
    for (index, (source, reader)) in request.sources.iter().zip(&readers).enumerate() {
        let local_start = if index == 0 { request.start - SEEK_MARGIN } else { 0 };
        let local_end = request.end - source.offset;
        if local_end < 0 {
            break;
        }
        let same = reader.native_type(VIDEO).is_some_and(|t| mux::same_video(&video_type, &t)) && reader.native_type(AUDIO) == audio_type;
        if index > 0 && !same {
            return Err("two replays to join have different formats".into());
        }
        pieces.push(read_piece(reader, local_start.max(0), local_end, source.offset)?);
    }
    let clip = join(pieces, request.start, request.end)?;
    if clip.video.is_empty() {
        return Err("the asked stretch holds no video".into());
    }
    let frame = frame_length(&clip.video);
    mux::write(&request.output, &clip, &video_type, audio_type.as_deref(), frame)
}

// Runs a `--probe` or `--trim` command; returns the exit code.
pub fn run(args: &[String]) -> i32 {
    unsafe {
        if let Err(error) = MFStartup(MF_VERSION, MFSTARTUP_FULL) {
            crate::emit(&format!("error no-media-foundation {}", error.message()));
            return 3;
        }
    }
    let code = if args[0] == "--probe" {
        match args.get(1).map(|path| probe(path)) {
            Some(Ok(line)) => {
                crate::emit(&line);
                0
            }
            Some(Err(detail)) => {
                crate::emit(&format!("error probe-failed {detail}"));
                1
            }
            None => {
                crate::emit("error bad-arguments --probe needs a file");
                2
            }
        }
    } else {
        match parse(args) {
            Err(detail) => {
                crate::emit(&format!("error bad-arguments {detail}"));
                2
            }
            Ok(request) => match trim(&request) {
                Ok(mux::Outcome::Complete) => {
                    crate::emit(&format!("saved {}", request.output));
                    0
                }
                Ok(mux::Outcome::Partial { frames, of, cause }) => {
                    crate::log(&format!("clip writing stopped early: {cause}"));
                    crate::emit(&format!("saved-partial {frames}/{of} {}", request.output));
                    0
                }
                Err(detail) => {
                    crate::emit(&format!("error trim-failed {detail}"));
                    1
                }
            },
        }
    };
    unsafe {
        let _ = MFShutdown();
    }
    code
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|a| a.to_string()).collect()
    }

    // Ten frames a second with a keyframe each second, `from` to `to` seconds, moved by `offset`.
    fn piece(from: i64, to: i64, offset: i64) -> Piece {
        let video = (from * 10..to * 10).map(|i| Packet { time: offset + i * SECOND / 10, duration: SECOND / 10, key: i % 10 == 0, data: vec![i as u8] }).collect();
        let audio = (from * 10..to * 10).map(|i| Packet { time: offset + i * SECOND / 10 + 1, duration: SECOND / 10, key: true, data: vec![0] }).collect();
        Piece { video, audio }
    }

    #[test]
    fn a_request_reads_its_sources_and_offsets() {
        let request = parse(&args(&["--trim", "out.mp4", "--start", "1500", "--duration", "20000", "--source", "a.mp4", "--source", "b.mp4", "--offset", "9000"])).unwrap();
        assert_eq!((request.start, request.end), (15 * SECOND / 10, 215 * SECOND / 10));
        assert_eq!(request.sources.len(), 2);
        assert_eq!(request.sources[1].offset, 9 * SECOND);
    }

    #[test]
    fn bad_requests_are_refused() {
        assert!(parse(&args(&["--trim", "o", "--start", "0", "--source", "a"])).is_err(), "no duration");
        assert!(parse(&args(&["--trim", "o", "--start", "0", "--duration", "0", "--source", "a"])).is_err(), "empty stretch");
        assert!(parse(&args(&["--trim", "o", "--start", "0", "--duration", "200000", "--source", "a"])).is_err(), "longer than any clip");
        assert!(parse(&args(&["--trim", "o", "--start", "-5", "--duration", "1000", "--source", "a"])).is_err(), "negative start");
        assert!(parse(&args(&["--trim", "o", "--start", "0", "--duration", "1000", "--source", "a", "--offset", "5"])).is_err(), "the first file has no offset");
        assert!(parse(&args(&["--trim", "o", "--start", "0", "--duration", "1000", "--source", "a", "--source", "b", "--offset", "0"])).is_err(), "offsets go forward");
    }

    #[test]
    fn a_cut_starts_on_the_keyframe_before_its_start() {
        let clip = join(vec![piece(0, 30, 0)], 125 * SECOND / 10, 225 * SECOND / 10).unwrap();
        assert_eq!(clip.video[0].time, 0);
        assert!(clip.video[0].key);
        assert_eq!(clip.video.len(), 106, "12.0 s to 22.5 s at 10 fps");
        assert_eq!(clip.start, SECOND / 2, "playback begins on the frame at 12.5 s");
        assert!(clip.audio.iter().all(|p| p.time >= 0 && p.time <= 105 * SECOND / 10));
        assert_eq!(clip.audio[0].time, 1, "the sound is kept from the keyframe, for players that ignore the edit");
    }

    #[test]
    fn a_long_group_of_pictures_is_skipped_up_to_the_frame_showing_at_the_start() {
        // A keyframe every 30 s, as NVIDIA's replay saves them; the start falls between two frames.
        let mut long = piece(0, 60, 0);
        long.video.iter_mut().enumerate().for_each(|(i, p)| p.key = i % 300 == 0);
        let clip = join(vec![long], 4005 * SECOND / 100, 5205 * SECOND / 100).unwrap();
        assert_eq!(clip.video[0].time, 0, "the cut opens on the keyframe at 30 s");
        assert_eq!(clip.start, 10 * SECOND, "the frame at 40.0 s is showing at 40.05 s");
    }

    #[test]
    fn a_start_before_the_first_keyframe_plays_from_that_keyframe() {
        let mut late = piece(0, 10, 0);
        late.video.drain(..10);
        late.video[0].key = true;
        let clip = join(vec![late], SECOND / 2, 5 * SECOND).unwrap();
        assert_eq!(clip.start, 0);
        assert!(clip.audio.iter().all(|p| p.time >= 0));
    }

    #[test]
    fn two_saves_join_at_the_later_ones_first_keyframe() {
        // The second save started 10 s into the first and overlaps its last 10 s.
        let clip = join(vec![piece(0, 20, 0), piece(0, 20, 10 * SECOND)], 55 * SECOND / 10, 25 * SECOND).unwrap();
        assert_eq!(clip.video.len(), 201, "5.0 s to 25.0 s with no frame twice");
        assert_eq!(clip.start, SECOND / 2, "the edit is measured on the first file's timeline");
        assert!(clip.video.windows(2).all(|pair| pair[1].time - pair[0].time == SECOND / 10));
    }

    #[test]
    fn a_gap_between_saves_is_refused() {
        let error = join(vec![piece(0, 10, 0), piece(0, 10, 15 * SECOND)], 2 * SECOND, 20 * SECOND).err().unwrap();
        assert!(error.contains("gap"), "{error}");
    }

    #[test]
    fn a_later_save_that_does_not_open_on_a_keyframe_is_refused() {
        let mut later = piece(0, 10, 8 * SECOND);
        later.video.remove(0);
        let error = join(vec![piece(0, 10, 0), later], 2 * SECOND, 15 * SECOND).err().unwrap();
        assert!(error.contains("keyframe"), "{error}");
    }

    #[test]
    fn frames_out_of_display_order_are_refused() {
        let mut reordered = piece(0, 10, 0);
        reordered.video.swap(3, 4);
        assert!(join(vec![reordered], 0, 5 * SECOND).err().unwrap().contains("B-frames"));
    }

    #[test]
    fn the_frame_length_is_the_common_gap() {
        assert_eq!(frame_length(&piece(0, 2, 0).video), SECOND / 10);
        assert_eq!(frame_length(&[]), SECOND / 30);
    }

    // A file our own writer made, cut again by reading it back through Media Foundation.
    #[test]
    fn a_written_clip_is_cut_without_re_encoding() {
        let (clip, video_type, audio_type) = mux::tests::av1_clip(6);
        let dir = std::env::temp_dir();
        let source = dir.join(format!("aw-trim-src-{}.mp4", std::process::id()));
        let output = dir.join(format!("aw-trim-out-{}.mp4", std::process::id()));
        let (source, output) = (source.to_str().unwrap().to_string(), output.to_str().unwrap().to_string());
        assert!(matches!(mux::write(&source, &clip, &video_type, Some(&audio_type), SECOND / 60), Ok(mux::Outcome::Complete)));
        let probed = probe(&source).unwrap();
        assert!(probed.ends_with(" video=av1 audio=aac"), "{probed}");
        let millis: i64 = probed.split(' ').nth(1).unwrap().trim_start_matches("duration=").parse().unwrap();
        assert!((5900..=6100).contains(&millis), "{probed}");
        let request = Request { output: output.clone(), start: 2 * SECOND + SECOND / 2, end: 4 * SECOND, sources: vec![Source { path: source.clone(), offset: 0 }] };
        assert!(matches!(trim(&request), Ok(mux::Outcome::Complete)));
        let reader = Reader::open(&output).unwrap();
        let frames = reader.read(VIDEO, 0, i64::MAX).unwrap();
        assert!(frames[0].key, "the cut opens on a keyframe");
        assert_eq!(frames.len(), 121, "from the keyframe at 2 s to 4 s at 60 fps");
        // Windows' MP4 source ignores the edit list: it hands out the keyframe at 0 and the sound from
        // there too, so its players show the lead-in in sync. Its duration is the edited one.
        let sound = reader.read(AUDIO, 0, i64::MAX).unwrap();
        assert_eq!((frames[0].time, frames[30].time), (0, SECOND / 2));
        assert!(sound[0].time < SECOND / 100, "the sound opens with the keyframe, not at the start");
        assert!(probe(&output).unwrap().starts_with("probe duration=1516 "), "1.5 s and one frame");
        std::fs::remove_file(&source).unwrap();
        std::fs::remove_file(&output).unwrap();
    }

    #[test]
    fn a_file_that_is_not_a_replay_fails_to_probe() {
        unsafe { MFStartup(MF_VERSION, MFSTARTUP_FULL).unwrap() };
        let path = std::env::temp_dir().join(format!("aw-trim-bad-{}.mp4", std::process::id()));
        std::fs::write(&path, b"not an mp4").unwrap();
        assert!(probe(path.to_str().unwrap()).is_err());
        std::fs::remove_file(&path).unwrap();
    }
}

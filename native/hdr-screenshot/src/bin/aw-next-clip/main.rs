// Keeps the game's last seconds encoded in memory and writes the stretch around an unlock to MP4.
// The line protocol with the Watchdog is described in native/hdr-screenshot/README.md.
mod audio;
mod codec;
mod mic;
mod mp4;
mod mux;
mod priority;
mod ring;
mod route;
mod trim;
mod video;

use std::io::{BufRead, Write};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{FILETIME, HANDLE};
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::{COINIT_MULTITHREADED, CoInitializeEx};
use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
use windows::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows::Win32::System::Threading::{GetCurrentProcess, GetProcessTimes};
use windows::Win32::UI::HiDpi::{DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetProcessDpiAwarenessContext};

use aw_next_hdr_screenshot::gpu;
use ring::{Ring, SECOND, Schedule};

// Encoder and audio buffering: a clip is cut this long after its end so its last frames are out.
const SETTLE: i64 = SECOND * 7 / 10;
const LONGEST_CLIP: i64 = 60 * SECOND;
const RING_CAP_BYTES: usize = 512 * 1024 * 1024;
// The Watchdog restarts a recorder that stays silent, so a living capture reports this often.
const HEARTBEAT: Duration = Duration::from_secs(5);
// Highest rate asked for or followed from the display; a 480 Hz panel is the practical ceiling.
pub const MAX_FPS: u32 = 480;
// Exit code for a machine that cannot record at all, which the Watchdog does not restart.
pub const EXIT_UNSUPPORTED: i32 = 4;
// Exit code after asking Windows for the GPU that drives the screen, which only a new process gets:
// the Watchdog starts the recorder again at once.
pub const EXIT_GPU_MOVED: i32 = 5;

// Force exists for testing the tone-mapping pass on an SDR desktop.
#[derive(Clone, Copy, PartialEq)]
pub enum HdrMode {
    Off,
    Auto,
    Force,
}

// Game films the game's window, or its monitor while it shows none; Screen films the monitor.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum CaptureMode {
    Game,
    Screen,
}

#[derive(Clone, Copy, PartialEq)]
pub enum AudioSource {
    Game,
    All,
    Off,
}

pub struct Config {
    pub pid: u32,
    pub codec: String,
    pub height: u32,
    // With `unlocked` this is only a start value, replaced by the display's rate once it is read.
    pub fps: u32,
    pub unlocked: bool,
    pub quality: String,
    pub before: i64,
    pub after: i64,
    pub audio: AudioSource,
    // Mixes the default recording device into the sound (`--mic default`).
    pub mic: bool,
    pub hdr: HdrMode,
    // Skips the GPU encoders; exists for testing the software one on a machine that has a GPU.
    pub software: bool,
    pub capture: CaptureMode,
    // Crops the monitor to the game's window even where the window itself can be captured; exists
    // for testing the Windows 10 path on Windows 11 (`--capture crop`, or `crop-graphics` to crop
    // a Windows Graphics Capture of the monitor).
    pub crop: bool,
    // Skips desktop duplication; exists for testing the Windows Graphics Capture path without a
    // game in exclusive fullscreen.
    pub graphics_capture: bool,
    // Each unlock gets a clip of its own instead of joining the one being recorded (`--clips separate`).
    pub separate: bool,
    pub selftest: Option<(String, u64)>,
}

pub struct Shared {
    pub ring: Mutex<Ring>,
    pub video_type: Mutex<Option<Vec<u8>>>,
    pub audio_type: Mutex<Option<Vec<u8>>>,
    pub stop: AtomicBool,
    pub encoded: AtomicU64,
    pub dropped: AtomicU64,
    // Frames sent again because no newer picture had arrived by their tick.
    pub repeated: AtomicU64,
    // Ticks skipped because the capture loop was late by whole frames.
    pub late: AtomicU64,
    // Rate the running encoder was opened at, which can be lower than the one asked for.
    pub fps: AtomicU32,
    // Turns of the capture loop: it stops moving when the video thread hangs.
    pub beat: AtomicU64,
    // Neither a hardware nor the software encoder could be opened.
    pub unsupported: AtomicBool,
    // Windows was asked to start this executable on another GPU (gpu.rs).
    pub gpu_moved: AtomicBool,
}

pub fn emit(line: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{line}");
    let _ = out.flush();
}

pub fn log(text: &str) {
    emit(&format!("log {text}"));
}

// Performance-counter time in 100 ns units, the clock of both the desktop and the audio engine.
pub fn now() -> i64 {
    let (mut counter, mut frequency) = (0i64, 1i64);
    unsafe {
        let _ = QueryPerformanceCounter(&mut counter);
        let _ = QueryPerformanceFrequency(&mut frequency);
    }
    (counter as i128 * SECOND as i128 / frequency as i128) as i64
}

pub fn type_blob(media_type: &IMFMediaType) -> windows::core::Result<Vec<u8>> {
    unsafe {
        let size = MFGetAttributesAsBlobSize(media_type)?;
        let mut blob = vec![0u8; size as usize];
        MFGetAttributesAsBlob(media_type, &mut blob)?;
        Ok(blob)
    }
}

fn parse_args(args: &[String]) -> Result<Config, String> {
    let mut config = Config {
        pid: 0,
        codec: "h264".into(),
        height: 1080,
        fps: 30,
        unlocked: false,
        quality: "medium".into(),
        before: 10 * SECOND,
        after: 10 * SECOND,
        audio: AudioSource::Game,
        mic: false,
        hdr: HdrMode::Auto,
        software: false,
        capture: CaptureMode::Game,
        crop: false,
        graphics_capture: false,
        separate: false,
        selftest: None,
    };
    let mut i = 0;
    while i < args.len() {
        let value = args.get(i + 1).cloned().unwrap_or_default();
        let number = || value.parse::<u64>().map_err(|_| format!("{} needs a number", args[i]));
        match args[i].as_str() {
            "--pid" => config.pid = number()? as u32,
            "--codec" => config.codec = value.clone(),
            "--height" => config.height = number()? as u32,
            "--fps" if value == "unlocked" => {
                config.unlocked = true;
                config.fps = 60;
            }
            "--fps" => config.fps = (number()? as u32).clamp(1, MAX_FPS),
            "--quality" => config.quality = value.clone(),
            "--before" => config.before = number()? as i64 * SECOND / 1000,
            "--after" => config.after = number()? as i64 * SECOND / 1000,
            "--audio" => {
                config.audio = match value.as_str() {
                    "all" => AudioSource::All,
                    "off" => AudioSource::Off,
                    _ => AudioSource::Game,
                }
            }
            "--mic" => config.mic = value != "off",
            "--hdr" => {
                config.hdr = match value.as_str() {
                    "off" => HdrMode::Off,
                    "force" => HdrMode::Force,
                    _ => HdrMode::Auto,
                }
            }
            "--encoder" => config.software = value == "software",
            "--capture" => {
                config.capture = if matches!(value.as_str(), "screen" | "graphics") { CaptureMode::Screen } else { CaptureMode::Game };
                config.crop = matches!(value.as_str(), "crop" | "crop-graphics");
                config.graphics_capture = matches!(value.as_str(), "graphics" | "crop-graphics");
            }
            "--clips" => config.separate = value == "separate",
            "--selftest" => {
                let seconds = args.get(i + 2).and_then(|s| s.parse().ok()).unwrap_or(10);
                config.selftest = Some((value.clone(), seconds));
                i += 1;
            }
            other => return Err(format!("unknown argument {other}")),
        }
        i += 2;
    }
    Ok(config)
}

enum Command {
    Clip { age: i64, path: String },
    Quit,
}

fn read_commands(sender: mpsc::Sender<Command>) {
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let mut parts = line.trim().splitn(3, ' ');
        match (parts.next(), parts.next(), parts.next()) {
            (Some("clip"), Some(age), Some(path)) => {
                let age = age.parse::<i64>().unwrap_or(0).max(0) * SECOND / 1000;
                let _ = sender.send(Command::Clip { age, path: path.to_string() });
            }
            (Some("quit"), _, _) => break,
            _ => log(&format!("ignored command: {line}")),
        }
    }
    // A closed pipe means the Watchdog is gone: finish what is pending and leave.
    let _ = sender.send(Command::Quit);
}

fn save(job: &ring::Job, shared: &Shared) {
    let frame = SECOND / i64::from(shared.fps.load(Ordering::Relaxed).max(1));
    let selected = shared.ring.lock().unwrap().select(job.start, job.end);
    let (clip, video_type) = match selected {
        Some((clip, Some(retired_type))) => (Some(clip), Some(retired_type)),
        Some((clip, None)) => (Some(clip), shared.video_type.lock().unwrap().clone()),
        None => (None, None),
    };
    let audio_type = shared.audio_type.lock().unwrap().clone();
    match (clip, video_type) {
        (Some(clip), Some(video_type)) if !clip.video.is_empty() => {
            // The Watchdog holds off killing the recorder until one of the three lines below.
            emit(&format!("writing {}", job.path));
            match mux::write(&job.path, &clip, &video_type, audio_type.as_deref(), frame) {
                Ok(mux::Outcome::Complete) => emit(&format!("saved {}", job.path)),
                Ok(mux::Outcome::Partial { frames, of, cause }) => {
                    log(&format!("clip writing stopped early: {cause}"));
                    emit(&format!("saved-partial {frames}/{of} {}", job.path));
                }
                Err(detail) => emit(&format!("error write-failed {detail}")),
            }
        }
        _ => emit("error nothing-recorded the capture had no frames for this unlock"),
    }
}

fn filetime(value: FILETIME) -> i64 {
    ((value.dwHighDateTime as i64) << 32) | value.dwLowDateTime as i64
}

fn stats(shared: &Shared, started: Instant) {
    let (mut created, mut exited, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
    let mut memory = PROCESS_MEMORY_COUNTERS::default();
    unsafe {
        let process: HANDLE = GetCurrentProcess();
        let _ = GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user);
        let _ = K32GetProcessMemoryInfo(process, &mut memory, size_of::<PROCESS_MEMORY_COUNTERS>() as u32);
    }
    let wall = started.elapsed().as_secs_f64();
    let cpu = (filetime(kernel) + filetime(user)) as f64 / SECOND as f64;
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get()) as f64;
    emit(&format!(
        "stats seconds={wall:.0} encoded={} dropped={} repeated={} late={} cpu={:.2}% peak-memory={}MB",
        shared.encoded.load(Ordering::Relaxed),
        shared.dropped.load(Ordering::Relaxed),
        shared.repeated.load(Ordering::Relaxed),
        shared.late.load(Ordering::Relaxed),
        cpu / wall.max(0.001) / threads * 100.0,
        memory.PeakWorkingSetSize / (1024 * 1024)
    ));
}

// A line every few seconds while the capture loop turns; none while it is stuck, which is what the
// Watchdog waits for before killing and restarting the recorder.
fn heartbeat(shared: &Shared, started: Instant) {
    let mut seen = u64::MAX;
    let mut last = Instant::now();
    while !shared.stop.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(100));
        let beat = shared.beat.load(Ordering::Relaxed);
        if last.elapsed() >= HEARTBEAT && beat != seen {
            seen = beat;
            last = Instant::now();
            stats(shared, started);
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // One-shot commands on a GPU driver's replay file; they record nothing.
    if matches!(args.first().map(String::as_str), Some("--probe" | "--trim")) {
        std::process::exit(trim::run(&args));
    }
    let config = match parse_args(&args) {
        Ok(config) => Arc::new(config),
        Err(detail) => {
            emit(&format!("error bad-arguments {detail}"));
            std::process::exit(2);
        }
    };
    unsafe {
        // Desktop duplication of an HDR or scaled display refuses a process that is not DPI aware.
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        if let Err(error) = MFStartup(MF_VERSION, MFSTARTUP_FULL) {
            emit(&format!("error no-media-foundation {}", error.message()));
            std::process::exit(3);
        }
    }
    let started = Instant::now();
    let shared = Arc::new(Shared {
        ring: Mutex::new(Ring::new(config.before + config.after + 2 * SECOND, RING_CAP_BYTES)),
        video_type: Mutex::new(None),
        audio_type: Mutex::new(None),
        stop: AtomicBool::new(false),
        encoded: AtomicU64::new(0),
        dropped: AtomicU64::new(0),
        repeated: AtomicU64::new(0),
        late: AtomicU64::new(0),
        fps: AtomicU32::new(config.fps),
        beat: AtomicU64::new(0),
        unsupported: AtomicBool::new(false),
        gpu_moved: AtomicBool::new(false),
    });

    let mut workers = Vec::new();
    for job in [video::run as fn(&Config, &Shared), audio::run] {
        let (config, shared) = (Arc::clone(&config), Arc::clone(&shared));
        workers.push(std::thread::spawn(move || {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            job(&config, &shared);
        }));
    }
    {
        let shared = Arc::clone(&shared);
        workers.push(std::thread::spawn(move || heartbeat(&shared, started)));
    }
    let (sender, commands) = mpsc::channel();
    if config.selftest.is_none() {
        std::thread::spawn(move || read_commands(sender));
    }

    let mut schedule = Schedule::new(LONGEST_CLIP, config.separate);
    let mut quitting: Option<Instant> = None;
    loop {
        match commands.recv_timeout(Duration::from_millis(100)) {
            Ok(Command::Clip { age, path }) => {
                // The requested path follows a tab, so the Watchdog can point that unlock at the clip it joined.
                let requested = path.clone();
                if let Some(joined) = schedule.add(now() - age, config.before, config.after, path) {
                    emit(&format!("merged {joined}\t{requested}"));
                }
            }
            Ok(Command::Quit) => {
                quitting.get_or_insert_with(Instant::now);
            }
            Err(_) => {}
        }
        if let Some((path, seconds)) = &config.selftest {
            if quitting.is_none() && started.elapsed() >= Duration::from_secs(*seconds) {
                schedule.add(now(), *seconds as i64 * SECOND, 0, path.clone());
                quitting = Some(Instant::now());
            }
        }
        while let Some(job) = schedule.take_due(now() - SETTLE) {
            save(&job, &shared);
        }
        let capture_gone = shared.stop.load(Ordering::Relaxed);
        if let Some(since) = quitting {
            let patience = Duration::from_nanos(((config.after + LONGEST_CLIP) * 100) as u64);
            if schedule.is_empty() || since.elapsed() > patience || capture_gone {
                break;
            }
        } else if capture_gone {
            break;
        }
    }
    shared.stop.store(true, Ordering::Relaxed);
    for worker in workers {
        let _ = worker.join();
    }
    stats(&shared, started);
    unsafe {
        let _ = MFShutdown();
    }
    if shared.unsupported.load(Ordering::Relaxed) {
        std::process::exit(EXIT_UNSUPPORTED);
    }
    if shared.gpu_moved.load(Ordering::Relaxed) {
        std::process::exit(EXIT_GPU_MOVED);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(args: &[&str]) -> Result<Config, String> {
        parse_args(&args.iter().map(|a| a.to_string()).collect::<Vec<_>>())
    }

    #[test]
    fn a_number_is_a_fixed_rate_up_to_the_ceiling() {
        let config = parse(&["--fps", "60"]).unwrap();
        assert_eq!((config.fps, config.unlocked), (60, false));
        assert_eq!(parse(&["--fps", "9000"]).unwrap().fps, MAX_FPS);
        assert_eq!(parse(&["--fps", "0"]).unwrap().fps, 1);
    }

    #[test]
    fn unlocked_follows_the_display_instead_of_a_number() {
        let config = parse(&["--fps", "unlocked", "--quality", "high"]).unwrap();
        assert!(config.unlocked);
        assert_eq!(config.quality, "high", "the argument after it is still read");
    }

    #[test]
    fn the_software_encoder_is_only_used_when_asked_for() {
        assert!(!parse(&[]).unwrap().software);
        assert!(!parse(&["--encoder", "auto"]).unwrap().software);
        assert!(parse(&["--encoder", "software"]).unwrap().software);
    }

    #[test]
    fn a_word_that_is_not_a_rate_is_refused() {
        assert!(parse(&["--fps", "fast"]).is_err());
    }

    #[test]
    fn the_game_window_is_filmed_unless_the_screen_is_asked_for() {
        let mode = |args: &[&str]| {
            let config = parse(args).unwrap();
            (config.capture, config.crop, config.graphics_capture)
        };
        assert_eq!(mode(&[]), (CaptureMode::Game, false, false));
        assert_eq!(mode(&["--capture", "game"]), (CaptureMode::Game, false, false));
        assert_eq!(mode(&["--capture", "screen"]), (CaptureMode::Screen, false, false));
        assert_eq!(mode(&["--capture", "graphics"]), (CaptureMode::Screen, false, true), "the development switch still films the monitor");
        assert_eq!(mode(&["--capture", "crop"]), (CaptureMode::Game, true, false));
        assert_eq!(mode(&["--capture", "crop-graphics"]), (CaptureMode::Game, true, true));
        assert_eq!(mode(&["--capture", "whatever"]), (CaptureMode::Game, false, false), "an unknown value keeps the default");
        assert_eq!(parse(&["--capture", "screen", "--fps", "60"]).unwrap().fps, 60, "the argument after it is still read");
    }

    #[test]
    fn the_microphone_is_recorded_only_when_asked_for() {
        assert!(!parse(&[]).unwrap().mic);
        assert!(!parse(&["--mic", "off"]).unwrap().mic);
        let config = parse(&["--mic", "default", "--fps", "60"]).unwrap();
        assert!(config.mic);
        assert_eq!(config.fps, 60, "the argument after it is still read");
    }

    #[test]
    fn unlocks_share_a_clip_unless_separate_clips_are_asked_for() {
        assert!(!parse(&[]).unwrap().separate);
        assert!(!parse(&["--clips", "join"]).unwrap().separate);
        let config = parse(&["--clips", "separate", "--fps", "60"]).unwrap();
        assert!(config.separate);
        assert_eq!(config.fps, 60, "the argument after it is still read");
    }
}

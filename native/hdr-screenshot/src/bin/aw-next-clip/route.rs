// "Game only" is a process loopback, which mixes every endpoint the game plays to. A DualSense's back
// pair carries haptics (#248); each endpoint keeps its layout in the loopback, so capturing front plus
// those channels and keeping the front pair leaves them out (measured 72 dB apart). Surround speakers
// share them: then, while the game plays to the pad, the speakers' own loopback is taken.
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::*;
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
use windows::Win32::System::Com::*;
use windows::Win32::System::Diagnostics::ToolHelp::*;
use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
use windows::core::*;

use crate::log;

const CHECK_EVERY: Duration = Duration::from_secs(2);
const TREE_EVERY: Duration = Duration::from_secs(30);
// "{1}.USB\VID_054C&PID_0CE6&MI_00\..." on an endpoint: the device the endpoint belongs to.
const PKEY_DEVICE_INSTANCE: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xb3f8fa53_0004_438e_9003_51a46e139bfc), pid: 2 };
// The device's own name, "Wireless Controller" for a DualSense.
const PKEY_ADAPTER_NAME: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xb3f8fa53_0004_438e_9003_51a46e139bfc), pid: 6 };
const PKEY_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0), pid: 14 };
// Sony pads with a USB audio function: DualShock 4 (both models and the wireless adapter),
// DualSense and DualSense Edge.
const SONY_PADS: [&str; 5] = ["VID_054C&PID_05C4", "VID_054C&PID_09CC", "VID_054C&PID_0BA0", "VID_054C&PID_0CE6", "VID_054C&PID_0DF2"];
const PAD_NAMES: [&str; 3] = ["wireless controller", "dualsense", "dualshock"];
// Speaker positions of a channel mask, as in WAVEFORMATEXTENSIBLE.
pub const FRONT: u32 = 0x3;
// Front left and right, centre and LFE: a capture folds the last two into the front pair.
const FRONT_ALL: u32 = 0xF;
const WAVE_FORMAT_EXTENSIBLE: u16 = 0xFFFE;

#[derive(Clone, Debug, PartialEq)]
pub enum Route {
    // Process loopback on the game's tree.
    Game,
    // Process loopback captured with these speaker positions, of which only the front pair is kept.
    GameFront { mask: u32, pad: String },
    // Loopback of one endpoint, by its id.
    Endpoint { id: String, name: String, pad: String },
}

pub struct Endpoint {
    pub id: String,
    pub name: String,
    pub pad: bool,
    // The game's tree holds a session there that has not expired.
    pub game: bool,
    // Speaker positions of the endpoint's mix format, 0 when unknown.
    pub mask: u32,
}

pub fn is_pad(instance: &str, adapter: &str) -> bool {
    let instance = instance.to_ascii_uppercase();
    let adapter = adapter.to_lowercase();
    // An Xbox pad with a headset plugged in is also a "Wireless Controller", and its sound is wanted.
    SONY_PADS.iter().any(|id| instance.contains(id)) || (!adapter.contains("xbox") && PAD_NAMES.iter().any(|name| adapter.contains(name)))
}

// Process loopback follows the target's children, so a session belongs to the game when walking
// up its parents reaches the game. The depth cap stops a loop made by a reused process id.
pub fn in_tree(pid: u32, root: u32, parents: &HashMap<u32, u32>) -> bool {
    let mut current = pid;
    for _ in 0..64 {
        if current == root {
            return true;
        }
        match parents.get(&current) {
            Some(&parent) if parent != 0 && parent != current => current = parent,
            _ => return false,
        }
    }
    false
}

// With a pad plugged in, its haptic channels are left out of the game's stream from the start, so
// nothing leaks before a check sees the game open the pad, unless a speaker of the game (the
// default one until the game plays) shares them. Then, once the game plays to the pad, the endpoint
// it plays its sound on: the default one when the game is there, else the first other one it
// uses, else the default one.
pub fn choose(endpoints: &[Endpoint], default_id: Option<&str>) -> Route {
    let pads: Vec<&Endpoint> = endpoints.iter().filter(|endpoint| endpoint.pad).collect();
    let haptics = pads.iter().fold(0, |mask, endpoint| mask | (endpoint.mask & !FRONT));
    let mut heard: Vec<&Endpoint> = endpoints.iter().filter(|endpoint| !endpoint.pad && endpoint.game).collect();
    if heard.is_empty() {
        heard.extend(endpoints.iter().filter(|endpoint| !endpoint.pad && Some(endpoint.id.as_str()) == default_id));
    }
    let apart = heard.iter().all(|endpoint| endpoint.mask != 0 && endpoint.mask & !FRONT_ALL == 0 && endpoint.mask & haptics == 0);
    let played = pads.iter().find(|endpoint| endpoint.game);
    if haptics != 0 && apart {
        let pad = played.or(pads.first()).map_or(String::new(), |endpoint| endpoint.name.clone());
        return Route::GameFront { mask: FRONT | haptics, pad };
    }
    let Some(pad) = played else {
        return Route::Game;
    };
    let speakers = endpoints.iter().filter(|endpoint| !endpoint.pad);
    let target = speakers
        .clone()
        .find(|endpoint| endpoint.game && Some(endpoint.id.as_str()) == default_id)
        .or_else(|| speakers.clone().find(|endpoint| endpoint.game))
        .or_else(|| endpoints.iter().find(|endpoint| Some(endpoint.id.as_str()) == default_id && !endpoint.pad));
    match target {
        Some(endpoint) => Route::Endpoint { id: endpoint.id.clone(), name: endpoint.name.clone(), pad: pad.name.clone() },
        // The default endpoint is the pad itself: the game's stream is the best there is.
        None => Route::Game,
    }
}

fn text(store: &IPropertyStore, key: &PROPERTYKEY) -> String {
    unsafe {
        let Ok(value) = store.GetValue(key) else { return String::new() };
        match PropVariantToStringAlloc(&value) {
            Ok(text) => {
                let result = text.to_string().unwrap_or_default();
                CoTaskMemFree(Some(text.0 as *const _));
                result
            }
            Err(_) => String::new(),
        }
    }
}

fn device_id(device: &IMMDevice) -> Result<String> {
    unsafe {
        let id = device.GetId()?;
        let result = id.to_string().unwrap_or_default();
        CoTaskMemFree(Some(id.0 as *const _));
        Ok(result)
    }
}

// Process ids of every session on the endpoint that has not expired.
fn session_pids(device: &IMMDevice) -> Result<Vec<u32>> {
    unsafe {
        let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None)?;
        let sessions = manager.GetSessionEnumerator()?;
        let mut pids = Vec::new();
        for index in 0..sessions.GetCount()? {
            let session = sessions.GetSession(index)?;
            if session.GetState()? == AudioSessionStateExpired {
                continue;
            }
            if let Ok(pid) = session.cast::<IAudioSessionControl2>().and_then(|control| control.GetProcessId()) {
                if pid != 0 {
                    pids.push(pid);
                }
            }
        }
        Ok(pids)
    }
}

// Speaker positions of the endpoint's mix format; a plain format says only how many channels.
fn mix_mask(device: &IMMDevice) -> u32 {
    unsafe {
        let Ok(client) = device.Activate::<IAudioClient>(CLSCTX_ALL, None) else { return 0 };
        let Ok(format) = client.GetMixFormat() else { return 0 };
        let tag = std::ptr::addr_of!((*format).wFormatTag).read_unaligned();
        let channels = std::ptr::addr_of!((*format).nChannels).read_unaligned();
        let mask = if tag == WAVE_FORMAT_EXTENSIBLE {
            std::ptr::addr_of!((*(format as *const WAVEFORMATEXTENSIBLE)).dwChannelMask).read_unaligned()
        } else {
            match channels {
                1 => 0x4,
                2 => FRONT,
                _ => 0,
            }
        };
        CoTaskMemFree(Some(format as *const _));
        mask
    }
}

fn parents() -> HashMap<u32, u32> {
    let mut parents = HashMap::new();
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return parents };
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(snapshot, &mut entry).is_ok();
        while more {
            parents.insert(entry.th32ProcessID, entry.th32ParentProcessID);
            more = Process32NextW(snapshot, &mut entry).is_ok();
        }
        let _ = CloseHandle(snapshot);
    }
    parents
}

// The process list, which costs about 12 ms, read only for a session the game did not open itself
// and kept a while: a game rarely starts new children.
#[derive(Default)]
struct Tree {
    parents: HashMap<u32, u32>,
    taken: Option<Instant>,
}

impl Tree {
    fn holds(&mut self, pid: u32, root: u32) -> bool {
        if pid == root {
            return true;
        }
        if self.taken.is_none_or(|taken| taken.elapsed() > TREE_EVERY) {
            self.parents = parents();
            self.taken = Some(Instant::now());
        }
        in_tree(pid, root, &self.parents)
    }
}

// Reads the render endpoints: about 3 ms a check on its own thread, and sessions and formats are
// only read once a pad endpoint exists.
fn decide(root: u32, tree: &mut Tree) -> Result<Route> {
    unsafe {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let collection = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        let mut found = Vec::new();
        for index in 0..collection.GetCount()? {
            let device = collection.Item(index)?;
            let store = device.OpenPropertyStore(STGM_READ)?;
            let adapter = text(&store, &PKEY_ADAPTER_NAME);
            let name = text(&store, &PKEY_FRIENDLY_NAME);
            let pad = is_pad(&text(&store, &PKEY_DEVICE_INSTANCE), &adapter);
            found.push((device, Endpoint { id: String::new(), name: if name.is_empty() { adapter } else { name }, pad, game: false, mask: 0 }));
        }
        if !found.iter().any(|(_, endpoint)| endpoint.pad) {
            return Ok(Route::Game);
        }
        let default_id = devices.GetDefaultAudioEndpoint(eRender, eConsole).ok().and_then(|device| device_id(&device).ok());
        let mut endpoints = Vec::new();
        for (device, mut endpoint) in found {
            endpoint.id = device_id(&device)?;
            endpoint.game = session_pids(&device).unwrap_or_default().into_iter().any(|pid| tree.holds(pid, root));
            // Only the layouts `choose` reads.
            if endpoint.pad || endpoint.game || default_id.as_deref() == Some(endpoint.id.as_str()) {
                endpoint.mask = mix_mask(&device);
            }
            endpoints.push(endpoint);
        }
        Ok(choose(&endpoints, default_id.as_deref()))
    }
}

pub fn describe(route: &Route) -> String {
    match route {
        Route::Game => "game".into(),
        Route::GameFront { mask, pad } => format!("game, without the haptics it sends to {pad} (channels {mask:#x}, front pair kept)"),
        Route::Endpoint { name, pad, .. } => format!("{name} (the game plays to {pad}, which carries its haptics, so the game alone cannot be recorded)"),
    }
}

// The route the capture thread should use, changed by the watch thread. The capture thread only
// reads `version` while it runs.
pub struct Watch {
    pub version: AtomicU64,
    route: Mutex<Route>,
    tree: Mutex<Tree>,
}

impl Watch {
    pub fn new(root: u32) -> Self {
        let mut tree = Tree::default();
        let route = decide(root, &mut tree).unwrap_or(Route::Game);
        Watch { version: AtomicU64::new(0), route: Mutex::new(route), tree: Mutex::new(tree) }
    }

    pub fn route(&self) -> Route {
        self.route.lock().unwrap().clone()
    }

    pub fn run(&self, root: u32, stopped: impl Fn() -> bool) {
        let step = Duration::from_millis(100);
        loop {
            let mut waited = Duration::ZERO;
            while waited < CHECK_EVERY {
                if stopped() {
                    return;
                }
                std::thread::sleep(step);
                waited += step;
            }
            let route = match decide(root, &mut self.tree.lock().unwrap()) {
                Ok(route) => route,
                Err(error) => {
                    log(&format!("audio route check failed: {}", error.message()));
                    continue;
                }
            };
            let mut current = self.route.lock().unwrap();
            if *current != route {
                *current = route;
                self.version.fetch_add(1, Ordering::Release);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STEREO: u32 = 0x3;
    // A DualSense: front pair for its speaker and jack, back pair for the haptics.
    const QUAD: u32 = 0x33;
    const SURROUND: u32 = 0x3F;
    const SIDE_SURROUND: u32 = 0x60F;

    fn endpoint(id: &str, pad: bool, game: bool, mask: u32) -> Endpoint {
        Endpoint { id: id.into(), name: format!("{id} name"), pad, game, mask }
    }

    fn front(mask: u32) -> Route {
        Route::GameFront { mask, pad: "pad name".into() }
    }

    #[test]
    fn a_sony_pad_is_recognised_by_its_usb_id_or_its_name() {
        assert!(is_pad(r"{1}.USB\VID_054C&PID_0CE6&MI_00\9&1A2B&0&0000", ""));
        assert!(is_pad(r"{1}.usb\vid_054c&pid_0df2&mi_00\x", ""));
        assert!(is_pad(r"{1}.USB\VID_054C&PID_09CC&MI_00\x", ""));
        assert!(is_pad("", "Wireless Controller"));
        assert!(is_pad("", "DualSense Edge Wireless Controller"));
    }

    #[test]
    fn speakers_headsets_and_other_sony_devices_are_not_pads() {
        assert!(!is_pad(r"{1}.HDAUDIO\FUNC_01&VEN_10DE&DEV_00A5\5&3C474A9&2&0001", "NVIDIA High Definition Audio"));
        assert!(!is_pad(r"{1}.USB\VID_054C&PID_0E47&MI_00\x", "INZONE H9"));
        assert!(!is_pad(r"{1}.BTHHFENUM\BTHHFPAUDIO\C&EBD4F58&3&97", "AirPods Pro Hands-Free"));
        assert!(!is_pad(r"{1}.USB\VID_045E&PID_0B12&MI_00\x", "Xbox Wireless Controller"));
        assert!(!is_pad("", "Xbox Controller"));
        assert!(!is_pad("", ""));
    }

    #[test]
    fn a_child_of_the_game_belongs_to_it_and_a_stranger_does_not() {
        let parents = HashMap::from([(30, 20), (20, 10), (10, 4), (50, 4)]);
        assert!(in_tree(10, 10, &parents));
        assert!(in_tree(30, 10, &parents));
        assert!(!in_tree(50, 10, &parents));
        assert!(!in_tree(99, 10, &parents));
    }

    #[test]
    fn a_parent_loop_from_reused_ids_ends() {
        let parents = HashMap::from([(1, 2), (2, 1)]);
        assert!(!in_tree(1, 10, &parents));
    }

    #[test]
    fn the_game_stream_is_kept_without_a_pad() {
        // An Xbox pad has no audio endpoint, so it is not in the list at all.
        assert_eq!(choose(&[endpoint("speakers", false, true, STEREO)], Some("speakers")), Route::Game);
        assert_eq!(choose(&[], None), Route::Game);
    }

    #[test]
    fn a_plugged_dualsense_is_left_out_before_the_game_plays_to_it() {
        let endpoints = [endpoint("speakers", false, true, STEREO), endpoint("pad", true, false, QUAD)];
        assert_eq!(choose(&endpoints, Some("speakers")), front(QUAD));
        // Before the game plays anything, the default output stands for its speakers.
        let endpoints = [endpoint("speakers", false, false, STEREO), endpoint("pad", true, false, QUAD)];
        assert_eq!(choose(&endpoints, Some("speakers")), front(QUAD));
    }

    #[test]
    fn a_game_on_stereo_outputs_keeps_its_stream_without_the_haptic_pair() {
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("headset", false, true, STEREO), endpoint("speakers", false, true, STEREO)];
        assert_eq!(choose(&endpoints, Some("speakers")), front(QUAD));
        // Centre and LFE fold into the front pair, so 2.1 and mono outputs fit too.
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD), endpoint("tv", false, true, 0xB)], Some("tv")), front(QUAD));
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD), endpoint("mono", false, true, 0x4)], Some("mono")), front(QUAD));
        // The game's own outputs count, not the default one it does not use.
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("speakers", false, false, SURROUND), endpoint("headset", false, true, STEREO)];
        assert_eq!(choose(&endpoints, Some("speakers")), front(QUAD));
    }

    #[test]
    fn a_game_heard_only_on_the_pad_keeps_the_pad_front_pair() {
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD), endpoint("speakers", false, false, STEREO)], Some("speakers")), front(QUAD));
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD)], Some("pad")), front(QUAD));
    }

    #[test]
    fn surround_outputs_sharing_the_haptic_channels_are_recorded_from_their_own_loopback() {
        for mask in [SURROUND, SIDE_SURROUND, 0] {
            let endpoints = [endpoint("pad", true, true, QUAD), endpoint("speakers", false, true, mask)];
            let route = choose(&endpoints, Some("speakers"));
            assert_eq!(route, Route::Endpoint { id: "speakers".into(), name: "speakers name".into(), pad: "pad name".into() }, "mask {mask:#x}");
        }
        // Until the game plays to the pad, its surround sound stays whole.
        assert_eq!(choose(&[endpoint("pad", true, false, QUAD), endpoint("speakers", false, true, SURROUND)], Some("speakers")), Route::Game);
    }

    #[test]
    fn a_pad_without_separate_haptic_channels_falls_back_to_the_output() {
        let endpoints = [endpoint("pad", true, true, STEREO), endpoint("speakers", false, true, STEREO)];
        assert!(matches!(choose(&endpoints, Some("speakers")), Route::Endpoint { id, .. } if id == "speakers"));
        assert_eq!(choose(&[endpoint("pad", true, false, STEREO), endpoint("speakers", false, true, STEREO)], Some("speakers")), Route::Game);
        // The default output is that pad itself: the game's stream is the best there is.
        assert_eq!(choose(&[endpoint("pad", true, true, STEREO)], Some("pad")), Route::Game);
    }

    #[test]
    fn the_fallback_output_is_the_one_the_game_plays_on() {
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("speakers", false, false, STEREO), endpoint("headset", false, true, SURROUND)];
        assert!(matches!(choose(&endpoints, Some("speakers")), Route::Endpoint { id, .. } if id == "headset"));
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("headset", false, true, SURROUND), endpoint("speakers", false, true, SURROUND)];
        assert!(matches!(choose(&endpoints, Some("speakers")), Route::Endpoint { id, .. } if id == "speakers"));
    }
}

// "Game only" is a process loopback, which mixes every endpoint the game plays to. A DualSense's back
// pair carries haptics (#248); each endpoint keeps its layout in the loopback, so capturing the
// speakers' layout plus that pair and mixing it down without the pair leaves them out (measured 72
// dB apart). Speakers that use that pair themselves (7.1) lose theirs only while the game uses the pad.
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::*;
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
use windows::Win32::System::Com::*;
use windows::Win32::System::Diagnostics::ToolHelp::*;
use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
use windows::core::*;

use crate::log;

// A fallback: pads, endpoints and the pads' sessions wake the watch by themselves.
const CHECK_EVERY: Duration = Duration::from_secs(5);
const TREE_EVERY: Duration = Duration::from_secs(30);
// "{1}.USB\VID_054C&PID_0CE6&MI_00\..." on an endpoint: the device the endpoint belongs to.
const PKEY_DEVICE_INSTANCE: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xb3f8fa53_0004_438e_9003_51a46e139bfc), pid: 2 };
// The device's own name, "Wireless Controller" for a DualSense.
const PKEY_ADAPTER_NAME: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xb3f8fa53_0004_438e_9003_51a46e139bfc), pid: 6 };
// The endpoint's format, changed with the speaker setup.
const PKEY_DEVICE_FORMAT: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xf19f064d_082c_4e27_bc73_6882a1bb8e4c), pid: 0 };
const PKEY_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0), pid: 14 };
// Sony pads with a USB audio function: DualShock 4 (both models and the wireless adapter),
// DualSense and DualSense Edge.
const SONY_PADS: [&str; 5] = ["VID_054C&PID_05C4", "VID_054C&PID_09CC", "VID_054C&PID_0BA0", "VID_054C&PID_0CE6", "VID_054C&PID_0DF2"];
const PAD_NAMES: [&str; 3] = ["wireless controller", "dualsense", "dualshock"];
// Speaker positions of a channel mask, as in WAVEFORMATEXTENSIBLE.
pub const FRONT: u32 = 0x3;
pub const CENTRE: u32 = 0x4;
const WAVE_FORMAT_EXTENSIBLE: u16 = 0xFFFE;

#[derive(Clone, Debug, PartialEq)]
pub enum Route {
    // Process loopback on the game's tree.
    Game,
    // Process loopback captured at the `mask` positions and mixed down here, without the `drop`
    // positions; `speakers` is the layout of the outputs the game plays on.
    GameMix { mask: u32, speakers: u32, drop: u32, pad: String },
    // Loopback of one endpoint, by its id, for a layout that cannot be told apart.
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

// Windows averages a wider layout down to a stereo capture (a stereo game on a 7.1 headset reads
// 13.6 dB low), so the game's surround outputs are captured whole and mixed down here. With a pad
// plugged in, its haptic channels are left out from the start, so nothing leaks before a check sees
// the game open the pad; speakers that use those channels too keep them until it does. An unknown
// layout falls back to an endpoint loopback.
pub fn choose(endpoints: &[Endpoint], default_id: Option<&str>) -> Route {
    let pads: Vec<&Endpoint> = endpoints.iter().filter(|endpoint| endpoint.pad).collect();
    let haptics = pads.iter().fold(0, |mask, endpoint| mask | (endpoint.mask & !FRONT));
    let played = pads.iter().find(|endpoint| endpoint.game);
    let mut heard: Vec<&Endpoint> = endpoints.iter().filter(|endpoint| !endpoint.pad && endpoint.game).collect();
    if heard.is_empty() {
        heard.extend(endpoints.iter().filter(|endpoint| !endpoint.pad && Some(endpoint.id.as_str()) == default_id));
    }
    let unknown = played.is_some_and(|pad| pad.mask == 0) || heard.iter().any(|endpoint| endpoint.mask == 0);
    if let Some(pad) = played.filter(|_| unknown) {
        return fallback(endpoints, default_id, pad);
    }
    let speakers = heard.iter().fold(0, |mask, endpoint| mask | endpoint.mask);
    // A pad with only a front pair, like a DualShock 4, has no haptics in its sound.
    let drop = if haptics == 0 || unknown || (speakers & haptics != 0 && played.is_none()) { 0 } else { haptics };
    if drop == 0 {
        let fold = !unknown && folds(speakers);
        return if fold { Route::GameMix { mask: FRONT | speakers, speakers, drop, pad: String::new() } } else { Route::Game };
    }
    let pad = played.or(pads.first()).map_or(String::new(), |endpoint| endpoint.name.clone());
    let speakers = if speakers == 0 { FRONT } else { speakers };
    Route::GameMix { mask: FRONT | haptics | speakers, speakers, drop, pad }
}

// Whether a layout needs mixing down here: more than a front pair, mono aside (Windows doubles it).
pub fn folds(mask: u32) -> bool {
    mask & !FRONT != 0 && mask != CENTRE
}

// The endpoint the game plays its sound on: the default one when the game is there, else the first
// other one it uses, else the default one.
fn fallback(endpoints: &[Endpoint], default_id: Option<&str>, pad: &Endpoint) -> Route {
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
pub fn mix_mask(device: &IMMDevice) -> u32 {
    unsafe {
        let Ok(client) = device.Activate::<IAudioClient>(CLSCTX_ALL, None) else { return 0 };
        let Ok(format) = client.GetMixFormat() else { return 0 };
        let tag = std::ptr::addr_of!((*format).wFormatTag).read_unaligned();
        let channels = std::ptr::addr_of!((*format).nChannels).read_unaligned();
        let mask = if tag == WAVE_FORMAT_EXTENSIBLE {
            std::ptr::addr_of!((*(format as *const WAVEFORMATEXTENSIBLE)).dwChannelMask).read_unaligned()
        } else {
            match channels {
                1 => CENTRE,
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

// Reads the render endpoints and their layouts, on its own thread; sessions are only read when a pad
// or a surround output exists. Also hands back the pad endpoints, to listen to.
fn decide(root: u32, tree: &mut Tree) -> Result<(Route, Vec<(String, IMMDevice)>)> {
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
            let mask = mix_mask(&device);
            found.push((device, Endpoint { id: String::new(), name: if name.is_empty() { adapter } else { name }, pad, game: false, mask }));
        }
        if !found.iter().any(|(_, endpoint)| endpoint.pad || folds(endpoint.mask)) {
            return Ok((Route::Game, Vec::new()));
        }
        let default_id = devices.GetDefaultAudioEndpoint(eRender, eConsole).ok().and_then(|device| device_id(&device).ok());
        let (mut endpoints, mut pads) = (Vec::new(), Vec::new());
        for (device, mut endpoint) in found {
            endpoint.id = device_id(&device)?;
            if endpoint.pad {
                pads.push((endpoint.id.clone(), device.clone()));
            }
            endpoint.game = session_pids(&device).unwrap_or_default().into_iter().any(|pid| tree.holds(pid, root));
            endpoints.push(endpoint);
        }
        Ok((choose(&endpoints, default_id.as_deref()), pads))
    }
}

// Wakes the watch at once when a session opens on a pad, or an endpoint comes, goes, becomes the
// default or changes layout, so haptics a game starts mid-clip are left out within a check.
#[implement(IAudioSessionNotification, IMMNotificationClient)]
struct Wake(Arc<AtomicBool>);

impl Wake_Impl {
    fn wake(&self) -> Result<()> {
        self.0.store(true, Ordering::Release);
        Ok(())
    }
}

impl IAudioSessionNotification_Impl for Wake_Impl {
    fn OnSessionCreated(&self, _session: Ref<IAudioSessionControl>) -> Result<()> {
        self.wake()
    }
}

impl IMMNotificationClient_Impl for Wake_Impl {
    fn OnDeviceStateChanged(&self, _id: &PCWSTR, _state: DEVICE_STATE) -> Result<()> {
        self.wake()
    }

    fn OnDeviceAdded(&self, _id: &PCWSTR) -> Result<()> {
        self.wake()
    }

    fn OnDeviceRemoved(&self, _id: &PCWSTR) -> Result<()> {
        self.wake()
    }

    fn OnDefaultDeviceChanged(&self, _flow: EDataFlow, _role: ERole, _id: &PCWSTR) -> Result<()> {
        self.wake()
    }

    fn OnPropertyValueChanged(&self, _id: &PCWSTR, key: &PROPERTYKEY) -> Result<()> {
        if *key == PKEY_DEVICE_FORMAT { self.wake() } else { Ok(()) }
    }
}

// The pads' session managers the watch listens to, kept in step with the pads plugged in.
struct Listening {
    devices: Option<IMMDeviceEnumerator>,
    client: IMMNotificationClient,
    sessions: IAudioSessionNotification,
    pads: Vec<(String, IAudioSessionManager2)>,
}

impl Listening {
    fn new(woken: &Arc<AtomicBool>) -> Result<Self> {
        unsafe {
            let client: IMMNotificationClient = Wake(Arc::clone(woken)).into();
            let sessions = client.cast()?;
            let devices: Option<IMMDeviceEnumerator> = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok();
            let devices = devices.filter(|devices| devices.RegisterEndpointNotificationCallback(&client).is_ok());
            Ok(Listening { devices, client, sessions, pads: Vec::new() })
        }
    }

    fn follow(&mut self, pads: Vec<(String, IMMDevice)>) {
        if self.pads.iter().map(|(id, _)| id).eq(pads.iter().map(|(id, _)| id)) {
            return;
        }
        self.stop_pads();
        for (id, device) in pads {
            unsafe {
                let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else { continue };
                // A manager reports new sessions only once its sessions have been listed.
                let _ = manager.GetSessionEnumerator();
                if manager.RegisterSessionNotification(&self.sessions).is_ok() {
                    self.pads.push((id, manager));
                }
            }
        }
    }

    fn stop_pads(&mut self) {
        for (_, manager) in self.pads.drain(..) {
            unsafe {
                let _ = manager.UnregisterSessionNotification(&self.sessions);
            }
        }
    }
}

impl Drop for Listening {
    fn drop(&mut self) {
        self.stop_pads();
        if let Some(devices) = &self.devices {
            unsafe {
                let _ = devices.UnregisterEndpointNotificationCallback(&self.client);
            }
        }
    }
}

pub fn describe(route: &Route) -> String {
    match route {
        Route::Game => "game".into(),
        Route::GameMix { speakers, drop: 0, .. } => format!("game, mixed down from channels {speakers:#x}"),
        Route::GameMix { mask, speakers, drop, pad } => {
            let lost = if speakers & drop != 0 { ", the speakers' own channels there included" } else { "" };
            format!("game, without the haptics it sends to {pad} (channels {mask:#x}, {drop:#x} left out{lost})")
        }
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
        let route = decide(root, &mut tree).map_or(Route::Game, |(route, _)| route);
        Watch { version: AtomicU64::new(0), route: Mutex::new(route), tree: Mutex::new(tree) }
    }

    pub fn route(&self) -> Route {
        self.route.lock().unwrap().clone()
    }

    pub fn run(&self, root: u32, stopped: impl Fn() -> bool) {
        let woken = Arc::new(AtomicBool::new(false));
        let mut listening = Listening::new(&woken).inspect_err(|error| log(&format!("audio route events unavailable, checks only: {}", error.message()))).ok();
        let step = Duration::from_millis(50);
        let mut since = CHECK_EVERY;
        while !stopped() {
            if since < CHECK_EVERY && !woken.swap(false, Ordering::AcqRel) {
                std::thread::sleep(step);
                since += step;
                continue;
            }
            since = Duration::ZERO;
            let (route, pads) = match decide(root, &mut self.tree.lock().unwrap()) {
                Ok(found) => found,
                Err(error) => {
                    log(&format!("audio route check failed: {}", error.message()));
                    continue;
                }
            };
            if let Some(listening) = &mut listening {
                listening.follow(pads);
            }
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
    const SEVEN_ONE: u32 = 0x63F;

    fn endpoint(id: &str, pad: bool, game: bool, mask: u32) -> Endpoint {
        Endpoint { id: id.into(), name: format!("{id} name"), pad, game, mask }
    }

    fn mix(mask: u32, speakers: u32) -> Route {
        Route::GameMix { mask, speakers, drop: 0x30, pad: "pad name".into() }
    }

    fn fold(speakers: u32) -> Route {
        Route::GameMix { mask: STEREO | speakers, speakers, drop: 0, pad: String::new() }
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
        assert_eq!(choose(&[endpoint("headset", false, true, 0x4)], Some("headset")), Route::Game);
        assert_eq!(choose(&[], None), Route::Game);
    }

    #[test]
    fn a_surround_output_is_mixed_down_here_with_or_without_a_pad() {
        for speakers in [SEVEN_ONE, SURROUND, SIDE_SURROUND, QUAD, 0xB] {
            assert_eq!(choose(&[endpoint("headset", false, true, speakers)], Some("headset")), fold(speakers), "speakers {speakers:#x}");
        }
        // Before the game plays anything, the default output stands for its speakers.
        let endpoints = [endpoint("speakers", false, false, STEREO), endpoint("headset", false, false, SEVEN_ONE)];
        assert_eq!(choose(&endpoints, Some("headset")), fold(SEVEN_ONE));
        assert_eq!(choose(&endpoints, Some("speakers")), Route::Game);
    }

    #[test]
    fn a_pad_with_only_a_front_pair_leaves_the_sound_whole() {
        // A DualShock 4 plays sound but has no haptics in it.
        assert_eq!(choose(&[endpoint("pad", true, true, STEREO), endpoint("speakers", false, true, STEREO)], Some("speakers")), Route::Game);
        assert_eq!(choose(&[endpoint("pad", true, true, STEREO), endpoint("speakers", false, true, SURROUND)], Some("speakers")), fold(SURROUND));
    }

    #[test]
    fn a_plugged_dualsense_is_left_out_before_the_game_plays_to_it() {
        assert_eq!(choose(&[endpoint("speakers", false, true, STEREO), endpoint("pad", true, false, QUAD)], Some("speakers")), mix(QUAD, STEREO));
        // Before the game plays anything, the default output stands for its speakers.
        assert_eq!(choose(&[endpoint("speakers", false, false, STEREO), endpoint("pad", true, false, QUAD)], Some("speakers")), mix(QUAD, STEREO));
    }

    #[test]
    fn speakers_that_do_not_use_the_haptic_pair_keep_every_channel() {
        for speakers in [STEREO, SIDE_SURROUND, 0x4, 0xB, 0xF, 0x107] {
            let endpoints = [endpoint("pad", true, false, QUAD), endpoint("speakers", false, true, speakers)];
            assert_eq!(choose(&endpoints, Some("speakers")), mix(QUAD | speakers, speakers), "speakers {speakers:#x}");
        }
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("headset", false, true, STEREO), endpoint("tv", false, true, SIDE_SURROUND)];
        assert_eq!(choose(&endpoints, Some("tv")), mix(0x63F, SIDE_SURROUND));
    }

    #[test]
    fn speakers_that_use_the_haptic_pair_lose_it_only_while_the_game_plays_to_the_pad() {
        for speakers in [SURROUND, SEVEN_ONE, QUAD] {
            assert_eq!(choose(&[endpoint("pad", true, false, QUAD), endpoint("speakers", false, true, speakers)], Some("speakers")), fold(speakers));
            assert_eq!(choose(&[endpoint("pad", true, true, QUAD), endpoint("speakers", false, true, speakers)], Some("speakers")), mix(QUAD | speakers, speakers));
        }
    }

    #[test]
    fn the_game_own_outputs_count_not_the_default_one_it_does_not_use() {
        let endpoints = [endpoint("pad", true, false, QUAD), endpoint("speakers", false, false, SEVEN_ONE), endpoint("headset", false, true, STEREO)];
        assert_eq!(choose(&endpoints, Some("speakers")), mix(QUAD, STEREO));
    }

    #[test]
    fn a_game_heard_only_on_the_pad_is_mixed_as_stereo() {
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD), endpoint("speakers", false, false, STEREO)], Some("speakers")), mix(QUAD, STEREO));
        assert_eq!(choose(&[endpoint("pad", true, true, QUAD)], Some("pad")), mix(QUAD, STEREO));
    }

    #[test]
    fn an_unknown_layout_falls_back_to_the_output_the_game_plays_on() {
        let endpoints = [endpoint("pad", true, true, QUAD), endpoint("speakers", false, false, STEREO), endpoint("headset", false, true, 0)];
        assert!(matches!(choose(&endpoints, Some("speakers")), Route::Endpoint { id, .. } if id == "headset"));
        let endpoints = [endpoint("pad", true, true, 0), endpoint("speakers", false, true, STEREO)];
        assert!(matches!(choose(&endpoints, Some("speakers")), Route::Endpoint { id, .. } if id == "speakers"));
        // Until the game plays to the pad, its stream stays whole.
        assert_eq!(choose(&[endpoint("pad", true, false, QUAD), endpoint("speakers", false, true, 0)], Some("speakers")), Route::Game);
        // The default output is that pad itself: the game's stream is the best there is.
        assert_eq!(choose(&[endpoint("pad", true, true, 0)], Some("pad")), Route::Game);
    }
}

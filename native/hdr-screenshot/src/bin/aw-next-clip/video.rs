// The game's window (Windows Graphics Capture) or its monitor (desktop duplication, Windows Graphics
// Capture where duplication is refused), tone-mapped by a shader when it is HDR, scaled to NV12 by the
// video processor and encoded by the GPU's own encoder. Packets go into the shared ring.
use std::cell::Cell;
use std::mem::ManuallyDrop;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use aw_next_hdr_screenshot::display::{path_for_device, path_hdr_enabled, path_sdr_white_scale};
use aw_next_hdr_screenshot::tone::{HALF_INFINITY, PixelTables, rel_from_pq};
use aw_next_hdr_screenshot::window;
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Direct3D::Fxc::D3DCompile;
use windows::Win32::Graphics::Direct3D::*;
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::*;
use windows::Win32::Graphics::Dxgi::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::Media::MediaFoundation::*;
use windows::Graphics::Capture::{Direct3D11CaptureFrame, Direct3D11CaptureFramePool, GraphicsCaptureItem, GraphicsCaptureSession};
use windows::Graphics::DirectX::Direct3D11::IDirect3DDevice;
use windows::Graphics::DirectX::DirectXPixelFormat;
use windows::Graphics::SizeInt32;
use windows::Win32::System::Variant::*;
use windows::Win32::System::WinRT::Direct3D11::{CreateDirect3D11DeviceFromDXGIDevice, IDirect3DDxgiInterfaceAccess};
use windows::Win32::System::WinRT::Graphics::Capture::IGraphicsCaptureItemInterop;
use windows::core::*;
use windows_capture::graphics_capture_api::GraphicsCaptureApi;

use crate::priority;
use crate::ring::{Packet, SECOND};
use crate::{CaptureMode, Config, HdrMode, MAX_FPS, Shared, log, now};

const POOL: usize = 8;
// The software encoder runs on the CPU beside the game: it records at most this fast and, when the
// display is large, from a smaller picture.
const SOFTWARE_MAX_FPS: u32 = 30;
const SOFTWARE_MAX_HEIGHT: u32 = 1080;
// Rates tried below the one asked for when an encoder refuses it.
const FALLBACK_RATES: [u32; 3] = [120, 60, 30];
// Used when Windows does not report the display's rate.
const DEFAULT_REFRESH: u32 = 60;
const MONITOR_CHECK: Duration = Duration::from_secs(3);
// The encoder often asks for its next frame a few milliseconds after the tick; skipping the frame
// then left a visible hitch (16% of frames on an idle desktop).
const INPUT_WAIT: Duration = Duration::from_millis(12);
// Used when the display does not report its peak: a common HDR monitor and a safe tone-map target.
const DEFAULT_PEAK_NITS: f32 = 1000.0;

// The tone curve of the HDR screenshots, applied per pixel through the same lookup tables.
const SHADER: &str = r"
Texture2D<float4> desktop : register(t0);
StructuredBuffer<float2> tables : register(t1);

float4 vs(uint id : SV_VertexID) : SV_Position {
    float2 uv = float2((id << 1) & 2, id & 2);
    return float4(uv * float2(2, -2) + float2(-1, 1), 0, 1);
}

float encode(float v) {
    v = saturate(v);
    return v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1.0 / 2.4) - 0.055;
}

float4 ps(float4 position : SV_Position) : SV_Target {
    float3 c = max(desktop.Load(int3(position.xy, 0)).rgb, 0.0);
    uint bits = min(f32tof16(max(c.r, max(c.g, c.b))), 0x7bffu);
    float2 t = tables[bits];
    float3 m = c * t.x;
    m += (max(m.r, max(m.g, m.b)) - m) * t.y;
    return float4(encode(m.r), encode(m.g), encode(m.b), 1.0);
}
";

fn pack(high: u32, low: u32) -> u64 {
    ((high as u64) << 32) | low as u64
}

fn variant_u32(value: u32) -> VARIANT {
    let mut variant = VARIANT::default();
    unsafe {
        (*variant.Anonymous.Anonymous).vt = VT_UI4;
        (*variant.Anonymous.Anonymous).Anonymous.ulVal = value;
    }
    variant
}

fn variant_bool(value: bool) -> VARIANT {
    let mut variant = VARIANT::default();
    unsafe {
        (*variant.Anonymous.Anonymous).vt = VT_BOOL;
        (*variant.Anonymous.Anonymous).Anonymous.boolVal = if value { VARIANT_TRUE } else { VARIANT_FALSE };
    }
    variant
}

// The monitor showing the game's largest window, or the primary one while it has none. Not the
// foreground one: it changes with every Alt+Tab, and each change would restart the capture.
fn game_monitor(pid: u32) -> HMONITOR {
    window::game_monitor(pid).unwrap_or_else(window::primary_monitor)
}

fn monitor_of(window: HWND) -> HMONITOR {
    unsafe { MonitorFromWindow(window, MONITOR_DEFAULTTOPRIMARY) }
}

// How the captured picture is placed in the clip.
#[derive(Clone, Copy, PartialEq)]
enum Framing {
    // The whole monitor, as it always was.
    Screen,
    // A captured window, from the top-left corner of its frames.
    Window,
    // The window's rectangle cut out of its monitor, whose top-left desktop point is given.
    Crop(HWND, POINT),
}

impl Framing {
    fn name(self) -> &'static str {
        match self {
            Framing::Screen => "screen",
            Framing::Window => "window",
            Framing::Crop(..) => "crop",
        }
    }
}

// `area` clipped to a picture of width x height; None when nothing of it is left.
fn clip_area(area: RECT, width: u32, height: u32) -> Option<RECT> {
    let clipped = RECT {
        left: area.left.max(0),
        top: area.top.max(0),
        right: area.right.min(width as i32),
        bottom: area.bottom.min(height as i32),
    };
    (clipped.right > clipped.left && clipped.bottom > clipped.top).then_some(clipped)
}

// Where a picture of `source` size goes in the output: as large as fits with its shape kept,
// centred, on even pixels, so a window of any size fills the fixed clip size with black bars.
fn fit(source: (u32, u32), output: (u32, u32)) -> RECT {
    let scale = (output.0 as f64 / source.0.max(1) as f64).min(output.1 as f64 / source.1.max(1) as f64);
    let width = (((source.0 as f64 * scale).round() as u32) & !1).clamp(2, output.0);
    let height = (((source.1 as f64 * scale).round() as u32) & !1).clamp(2, output.1);
    let left = ((output.0 - width) / 2) & !1;
    let top = ((output.1 - height) / 2) & !1;
    RECT { left: left as i32, top: top as i32, right: (left + width) as i32, bottom: (top + height) as i32 }
}

// Whether to follow another game window: the first one it shows, or its largest one once the
// followed one is closed or hidden. A minimised or merely smaller window is kept, so two windows of
// one game never take turns restarting the capture.
fn window_switch(followed: Option<HWND>, largest: Option<HWND>, followed_shown: bool) -> bool {
    match (followed, largest) {
        (None, Some(_)) => true,
        (Some(followed), Some(largest)) => largest != followed && !followed_shown,
        _ => false,
    }
}

fn output_for(monitor: HMONITOR) -> Result<(IDXGIAdapter1, IDXGIOutput)> {
    unsafe {
        let factory: IDXGIFactory1 = CreateDXGIFactory1()?;
        let mut fallback = None;
        let mut a = 0;
        while let Ok(adapter) = factory.EnumAdapters1(a) {
            let mut o = 0;
            while let Ok(output) = adapter.EnumOutputs(o) {
                let desc = output.GetDesc()?;
                if desc.Monitor == monitor {
                    return Ok((adapter, output));
                }
                if fallback.is_none() && desc.AttachedToDesktop.as_bool() {
                    fallback = Some((adapter.clone(), output));
                }
                o += 1;
            }
            a += 1;
        }
        fallback.ok_or_else(|| Error::new(E_FAIL, "no display output to capture"))
    }
}

fn compile(entry: &[u8], target: &[u8]) -> Result<Vec<u8>> {
    unsafe {
        let mut code = None;
        let mut errors = None;
        let result = D3DCompile(
            SHADER.as_ptr() as *const _,
            SHADER.len(),
            PCSTR::null(),
            None,
            None,
            PCSTR(entry.as_ptr()),
            PCSTR(target.as_ptr()),
            0,
            0,
            &mut code,
            Some(&mut errors),
        );
        if let Err(error) = result {
            let detail = errors
                .map(|blob: ID3DBlob| String::from_utf8_lossy(std::slice::from_raw_parts(blob.GetBufferPointer() as *const u8, blob.GetBufferSize())).to_string())
                .unwrap_or_default();
            return Err(Error::new(error.code(), format!("shader: {detail}")));
        }
        let code = code.unwrap();
        Ok(std::slice::from_raw_parts(code.GetBufferPointer() as *const u8, code.GetBufferSize()).to_vec())
    }
}

fn texture(device: &ID3D11Device, width: u32, height: u32, format: DXGI_FORMAT, bind: D3D11_BIND_FLAG) -> Result<ID3D11Texture2D> {
    let desc = D3D11_TEXTURE2D_DESC {
        Width: width,
        Height: height,
        MipLevels: 1,
        ArraySize: 1,
        Format: format,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: D3D11_USAGE_DEFAULT,
        BindFlags: bind.0 as u32,
        CPUAccessFlags: 0,
        MiscFlags: 0,
    };
    let mut texture = None;
    unsafe { device.CreateTexture2D(&desc, None, Some(&mut texture))? };
    Ok(texture.unwrap())
}

// HDR desktop (scRGB FP16) -> SDR BGRA, through the screenshot helper's tone tables.
struct HdrPass {
    source: ID3D11Texture2D,
    source_view: ID3D11ShaderResourceView,
    tables: ID3D11ShaderResourceView,
    target: ID3D11RenderTargetView,
    vertex: ID3D11VertexShader,
    pixel: ID3D11PixelShader,
    viewport: D3D11_VIEWPORT,
}

impl HdrPass {
    fn new(device: &ID3D11Device, frame: &ID3D11Texture2D, width: u32, height: u32, scene_peak: f32, white_scale: f32) -> Result<Self> {
        unsafe {
            let source = texture(device, width, height, DXGI_FORMAT_R16G16B16A16_FLOAT, D3D11_BIND_SHADER_RESOURCE)?;
            let mut source_view = None;
            device.CreateShaderResourceView(&source, None, Some(&mut source_view))?;

            let tables = PixelTables::new(scene_peak, white_scale);
            let interleaved: Vec<f32> = (0..HALF_INFINITY as usize).flat_map(|i| [tables.scale[i], tables.blend[i]]).collect();
            let desc = D3D11_BUFFER_DESC {
                ByteWidth: (interleaved.len() * 4) as u32,
                Usage: D3D11_USAGE_IMMUTABLE,
                BindFlags: D3D11_BIND_SHADER_RESOURCE.0 as u32,
                CPUAccessFlags: 0,
                MiscFlags: D3D11_RESOURCE_MISC_BUFFER_STRUCTURED.0 as u32,
                StructureByteStride: 8,
            };
            let data = D3D11_SUBRESOURCE_DATA { pSysMem: interleaved.as_ptr() as *const _, SysMemPitch: 0, SysMemSlicePitch: 0 };
            let mut buffer = None;
            device.CreateBuffer(&desc, Some(&data), Some(&mut buffer))?;
            let mut tables_view = None;
            device.CreateShaderResourceView(&buffer.unwrap(), None, Some(&mut tables_view))?;

            let mut target = None;
            device.CreateRenderTargetView(frame, None, Some(&mut target))?;
            let mut vertex = None;
            device.CreateVertexShader(&compile(b"vs\0", b"vs_5_0\0")?, None, Some(&mut vertex))?;
            let mut pixel = None;
            device.CreatePixelShader(&compile(b"ps\0", b"ps_5_0\0")?, None, Some(&mut pixel))?;
            Ok(Self {
                source,
                source_view: source_view.unwrap(),
                tables: tables_view.unwrap(),
                target: target.unwrap(),
                vertex: vertex.unwrap(),
                pixel: pixel.unwrap(),
                viewport: D3D11_VIEWPORT { TopLeftX: 0.0, TopLeftY: 0.0, Width: width as f32, Height: height as f32, MinDepth: 0.0, MaxDepth: 1.0 },
            })
        }
    }

    fn draw(&self, ctx: &ID3D11DeviceContext) {
        unsafe {
            ctx.OMSetRenderTargets(Some(&[Some(self.target.clone())]), None);
            ctx.RSSetViewports(Some(&[self.viewport]));
            ctx.IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
            ctx.IASetInputLayout(None);
            ctx.VSSetShader(&self.vertex, None);
            ctx.PSSetShader(&self.pixel, None);
            ctx.PSSetShaderResources(0, Some(&[Some(self.source_view.clone()), Some(self.tables.clone())]));
            ctx.Draw(3, 0);
            ctx.PSSetShaderResources(0, Some(&[None, None]));
            ctx.OMSetRenderTargets(None, None);
        }
    }
}

// Decode order must stay display order: the ring and the muxer sort by time only. Low-latency mode
// guarantees it, but beside a GPU-bound game it dropped about four times as many frames (issue
// #190). Hardware encoders run without it; one that hands out a frame older than the last is
// restarted with it, for the rest of the recording.
static REORDERS: AtomicBool = AtomicBool::new(false);

struct Encoder {
    mft: IMFTransform,
    // Time of the last packet out, to catch an encoder that reorders frames.
    last_time: i64,
    // Hardware encoders are asynchronous and announce what they need; the software one is not.
    events: Option<IMFMediaEventGenerator>,
    provides_samples: bool,
    output_size: u32,
    need: u32,
    typed: bool,
}

// Bits per pixel of a 30 fps H.264 stream; 60 fps costs half as much again, anything faster twice,
// and HEVC or AV1 a third less. The Settings page estimates clip sizes with the same numbers
// (app/util/clipProfile.js).
fn bitrate(quality: &str, codec: &str, width: u32, height: u32, fps: u32) -> u32 {
    let bits_per_pixel = match quality {
        "low" => 0.08,
        "high" => 0.22,
        _ => 0.13,
    };
    let mut bits = width as f64 * height as f64 * 30.0 * bits_per_pixel;
    bits *= if fps > 60 {
        2.0
    } else if fps > 30 {
        1.5
    } else {
        1.0
    };
    if codec != "h264" {
        bits *= 0.7;
    }
    bits.clamp(1_000_000.0, 150_000_000.0) as u32
}

// The rate asked for, then the lower ones an encoder may accept instead.
fn rate_ladder(requested: u32) -> Vec<u32> {
    let mut rates = vec![requested];
    rates.extend(FALLBACK_RATES.iter().copied().filter(|rate| *rate < requested));
    rates
}

// Windows reports 0 or 1 for "the display's default", and a rate nobody has is not worth following.
fn sane_refresh(hertz: u32) -> u32 {
    if hertz <= 1 { DEFAULT_REFRESH } else { hertz.clamp(30, MAX_FPS) }
}

fn monitor_refresh(monitor: HMONITOR) -> u32 {
    unsafe {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
        if !GetMonitorInfoW(monitor, &mut info as *mut MONITORINFOEXW as *mut MONITORINFO).as_bool() {
            return DEFAULT_REFRESH;
        }
        let mut mode = DEVMODEW { dmSize: size_of::<DEVMODEW>() as u16, ..Default::default() };
        if !EnumDisplaySettingsW(PCWSTR(info.szDevice.as_ptr()), ENUM_CURRENT_SETTINGS, &mut mode).as_bool() {
            return DEFAULT_REFRESH;
        }
        sane_refresh(mode.dmDisplayFrequency)
    }
}

// A failure of the device itself, not of the settings asked of it: another encoder would not help.
fn device_lost(error: &Error) -> bool {
    [DXGI_ERROR_DEVICE_REMOVED, DXGI_ERROR_DEVICE_RESET, DXGI_ERROR_DEVICE_HUNG, DXGI_ERROR_ACCESS_LOST, E_OUTOFMEMORY].contains(&error.code())
}

fn codec_subtype(codec: &str) -> GUID {
    match codec {
        "hevc" => MFVideoFormat_HEVC,
        "av1" => MFVideoFormat_AV1,
        _ => MFVideoFormat_H264,
    }
}

// The GPU's own encoder on the capturing adapter, or Windows' software one when `software` is set.
fn find_encoder(luid: LUID, subtype: GUID, software: bool) -> Result<Option<(IMFActivate, String)>> {
    unsafe {
        let attributes = {
            let mut attributes = None;
            MFCreateAttributes(&mut attributes, 1)?;
            attributes.unwrap()
        };
        let id = pack(luid.HighPart as u32, luid.LowPart);
        if !software {
            attributes.SetBlob(&MFT_ENUM_ADAPTER_LUID, &id.to_le_bytes())?;
        }
        let input = MFT_REGISTER_TYPE_INFO { guidMajorType: MFMediaType_Video, guidSubtype: MFVideoFormat_NV12 };
        let output = MFT_REGISTER_TYPE_INFO { guidMajorType: MFMediaType_Video, guidSubtype: subtype };
        let mut list: *mut Option<IMFActivate> = std::ptr::null_mut();
        let mut count = 0u32;
        let kind = if software { MFT_ENUM_FLAG_SYNCMFT } else { MFT_ENUM_FLAG_HARDWARE };
        MFTEnum2(MFT_CATEGORY_VIDEO_ENCODER, kind | MFT_ENUM_FLAG_SORTANDFILTER, Some(&input), Some(&output), &attributes, &mut list, &mut count)?;
        let found = std::slice::from_raw_parts(list, count as usize).iter().flatten().next().cloned();
        for item in std::slice::from_raw_parts_mut(list, count as usize) {
            drop(item.take());
        }
        if !list.is_null() {
            windows::Win32::System::Com::CoTaskMemFree(Some(list as *const _));
        }
        Ok(found.map(|activate| {
            let mut name = PWSTR::null();
            let mut length = 0;
            let label = if activate.GetAllocatedString(&MFT_FRIENDLY_NAME_Attribute, &mut name, &mut length).is_ok() {
                let label = name.to_string().unwrap_or_default();
                windows::Win32::System::Com::CoTaskMemFree(Some(name.0 as *const _));
                label
            } else {
                if software { "software encoder" } else { "hardware encoder" }.to_string()
            };
            (activate, label)
        }))
    }
}

impl Encoder {
    // A `manager` makes it a hardware encoder fed with GPU textures; without one the encoder is the
    // software one, fed with NV12 bytes.
    fn new(manager: Option<&IMFDXGIDeviceManager>, activate: &IMFActivate, subtype: GUID, size: (u32, u32), fps: u32, bitrate: u32) -> Result<Self> {
        unsafe {
            let mft: IMFTransform = activate.ActivateObject()?;
            if let Some(manager) = manager {
                let attributes = mft.GetAttributes()?;
                attributes.SetUINT32(&MF_TRANSFORM_ASYNC_UNLOCK, 1)?;
                if REORDERS.load(Ordering::Relaxed) {
                    let _ = attributes.SetUINT32(&MF_LOW_LATENCY, 1);
                }
                mft.ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, manager.as_raw() as usize)?;
            } else if let Err(error) = mft.cast::<ICodecAPI>()?.SetValue(&CODECAPI_AVEncMPVDefaultBPictureCount, &variant_u32(0)) {
                // Decode order must stay display order: the ring and the muxer sort by time only.
                log(&format!("software encoder ignored B-frames off: {}", error.message()));
            }

            let output = MFCreateMediaType()?;
            output.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
            output.SetGUID(&MF_MT_SUBTYPE, &subtype)?;
            output.SetUINT32(&MF_MT_AVG_BITRATE, bitrate)?;
            output.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
            output.SetUINT64(&MF_MT_FRAME_SIZE, pack(size.0, size.1))?;
            output.SetUINT64(&MF_MT_FRAME_RATE, pack(fps, 1))?;
            output.SetUINT64(&MF_MT_PIXEL_ASPECT_RATIO, pack(1, 1))?;
            output.SetUINT32(&MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32)?;
            output.SetUINT32(&MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32)?;
            output.SetUINT32(&MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709.0 as u32)?;
            output.SetUINT32(&MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235.0 as u32)?;
            // Profiles are tried from the best down: the software encoder may not offer High.
            let profiles: Vec<Option<u32>> = if subtype == MFVideoFormat_H264 {
                [eAVEncH264VProfile_High, eAVEncH264VProfile_Main, eAVEncH264VProfile_Base].iter().map(|profile| Some(profile.0 as u32)).collect()
            } else {
                vec![None]
            };
            let mut selected = Err(Error::from_hresult(MF_E_INVALIDMEDIATYPE));
            for profile in profiles {
                if let Some(profile) = profile {
                    output.SetUINT32(&MF_MT_MPEG2_PROFILE, profile)?;
                }
                selected = mft.SetOutputType(0, &output, 0);
                if selected.is_ok() {
                    break;
                }
            }
            selected?;

            let mut index = 0;
            loop {
                let input = mft.GetInputAvailableType(0, index)?;
                if input.GetGUID(&MF_MT_SUBTYPE)? == MFVideoFormat_NV12 {
                    input.SetUINT64(&MF_MT_FRAME_SIZE, pack(size.0, size.1))?;
                    input.SetUINT64(&MF_MT_FRAME_RATE, pack(fps, 1))?;
                    input.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
                    mft.SetInputType(0, &input, 0)?;
                    break;
                }
                index += 1;
            }

            // CBR is the one mode every certified encoder supports, and a keyframe a second lets a
            // clip start where asked.
            let api: ICodecAPI = mft.cast()?;
            let mut settings = vec![
                ("rate control", CODECAPI_AVEncCommonRateControlMode, variant_u32(eAVEncCommonRateControlMode_CBR.0 as u32)),
                ("bitrate", CODECAPI_AVEncCommonMeanBitRate, variant_u32(bitrate)),
                ("keyframe interval", CODECAPI_AVEncMPVGOPSize, variant_u32(fps)),
            ];
            if manager.is_none() {
                // Speed over compression: the CPU is shared with the game. Low latency stays on here,
                // as before #190, which measured the hardware encoders only.
                settings.push(("speed", CODECAPI_AVEncCommonQualityVsSpeed, variant_u32(0)));
                settings.push(("low latency", CODECAPI_AVLowLatencyMode, variant_bool(true)));
            } else if REORDERS.load(Ordering::Relaxed) {
                settings.push(("low latency", CODECAPI_AVLowLatencyMode, variant_bool(true)));
            } else {
                // NVIDIA's encoders refuse the property and make no B-frames; store() catches any other.
                let _ = api.SetValue(&CODECAPI_AVEncMPVDefaultBPictureCount, &variant_u32(0));
            }
            for (name, property, value) in settings {
                if let Err(error) = api.SetValue(&property, &value) {
                    log(&format!("encoder ignored {name}: {}", error.message()));
                }
            }
            let info = mft.GetOutputStreamInfo(0)?;
            let provides_samples = info.dwFlags & (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES.0 as u32 | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES.0 as u32) != 0;
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)?;
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0)?;
            let events = if manager.is_some() { Some(mft.cast::<IMFMediaEventGenerator>()?) } else { None };
            Ok(Self { mft, last_time: i64::MIN, events, provides_samples, output_size: info.cbSize, need: 0, typed: false })
        }
    }

    // Software encoding takes a frame whenever it is offered one.
    fn ready(&self) -> bool {
        self.events.is_none() || self.need > 0
    }

    fn store(&mut self, packet: Packet, shared: &Shared) -> Result<()> {
        if packet.time < self.last_time {
            REORDERS.store(true, Ordering::Relaxed);
            return Err(Error::new(E_FAIL, "the encoder reorders frames, reopening it in low-latency mode"));
        }
        self.last_time = packet.time;
        // The output type carries the sequence header only once the first frame is out.
        if !self.typed {
            let media_type = unsafe { self.mft.GetOutputCurrentType(0)? };
            *shared.video_type.lock().unwrap() = Some(crate::type_blob(&media_type)?);
            self.typed = true;
        }
        shared.ring.lock().unwrap().push_video(packet);
        Ok(())
    }

    fn pump(&mut self, shared: &Shared) -> Result<()> {
        unsafe {
            let Some(events) = self.events.clone() else {
                while let Some(packet) = self.output()? {
                    self.store(packet, shared)?;
                }
                return Ok(());
            };
            while let Ok(event) = events.GetEvent(MF_EVENT_FLAG_NO_WAIT) {
                let kind = event.GetType()?;
                if kind == METransformNeedInput.0 as u32 {
                    self.need += 1;
                } else if kind == METransformHaveOutput.0 as u32 {
                    let Some(packet) = self.output()? else { continue };
                    self.store(packet, shared)?;
                }
            }
        }
        Ok(())
    }

    fn output(&mut self) -> Result<Option<Packet>> {
        unsafe {
            let sample = if self.provides_samples {
                None
            } else {
                let sample = MFCreateSample()?;
                sample.AddBuffer(&MFCreateMemoryBuffer(self.output_size)?)?;
                Some(sample)
            };
            let mut buffers = [MFT_OUTPUT_DATA_BUFFER { dwStreamID: 0, pSample: ManuallyDrop::new(sample), dwStatus: 0, pEvents: ManuallyDrop::new(None) }];
            let mut status = 0;
            let result = self.mft.ProcessOutput(0, &mut buffers, &mut status);
            let sample = ManuallyDrop::take(&mut buffers[0].pSample);
            drop(ManuallyDrop::take(&mut buffers[0].pEvents));
            if let Err(error) = result {
                if error.code() == MF_E_TRANSFORM_STREAM_CHANGE {
                    let media_type = self.mft.GetOutputAvailableType(0, 0)?;
                    self.mft.SetOutputType(0, &media_type, 0)?;
                    return Ok(None);
                }
                // A software encoder says so when it has nothing more to give.
                if error.code() == MF_E_TRANSFORM_NEED_MORE_INPUT {
                    return Ok(None);
                }
                return Err(error);
            }
            let Some(sample) = sample else { return Ok(None) };
            let buffer = sample.ConvertToContiguousBuffer()?;
            let mut data = std::ptr::null_mut();
            let mut length = 0;
            buffer.Lock(&mut data, None, Some(&mut length))?;
            let bytes = std::slice::from_raw_parts(data, length as usize).to_vec();
            buffer.Unlock()?;
            Ok(Some(Packet {
                time: sample.GetSampleTime()?,
                duration: sample.GetSampleDuration().unwrap_or(0),
                key: sample.GetUINT32(&MFSampleExtension_CleanPoint).unwrap_or(0) == 1,
                data: bytes,
            }))
        }
    }

    // False when a software encoder is still busy with its last frame: the frame is dropped.
    fn submit(&mut self, sample: &IMFSample) -> Result<bool> {
        unsafe {
            match self.mft.ProcessInput(0, sample, 0) {
                Ok(()) => {}
                Err(error) if error.code() == MF_E_NOTACCEPTING && self.events.is_none() => return Ok(false),
                Err(error) => return Err(error),
            }
            if self.events.is_some() {
                self.need -= 1;
            }
            Ok(true)
        }
    }
}

// A retired encoder is released a few seconds late: NVIDIA's H.264 encoder still runs a queued
// work item after shutdown, and releasing it straight away crashed in that callback.
const RETIREMENT: Duration = Duration::from_secs(3);

struct Retired {
    _mft: IMFTransform,
    _events: Option<IMFMediaEventGenerator>,
    since: Instant,
}

impl Encoder {
    // Reads out what the encoder still holds; its packets belong to a stream that is ending.
    fn drain(&mut self) {
        let started = Instant::now();
        while started.elapsed() < Duration::from_secs(1) {
            let Some(events) = self.events.clone() else {
                if !matches!(self.output(), Ok(Some(_))) {
                    break;
                }
                continue;
            };
            match unsafe { events.GetEvent(MF_EVENT_FLAG_NO_WAIT) } {
                Ok(event) => match unsafe { event.GetType() } {
                    Ok(kind) if kind == METransformHaveOutput.0 as u32 => {
                        if self.output().is_err() {
                            break;
                        }
                    }
                    Ok(kind) if kind == METransformDrainComplete.0 as u32 => break,
                    _ => {}
                },
                Err(_) => std::thread::sleep(Duration::from_millis(2)),
            }
        }
    }

    fn retire(mut self) -> Retired {
        unsafe {
            let _ = self.mft.ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0);
            if self.mft.ProcessMessage(MFT_MESSAGE_COMMAND_DRAIN, 0).is_ok() {
                self.drain();
            }
            let _ = self.mft.ProcessMessage(MFT_MESSAGE_NOTIFY_END_STREAMING, 0);
            if let Ok(shutdown) = self.mft.cast::<IMFShutdown>() {
                let _ = shutdown.Shutdown();
            }
            Retired { _mft: self.mft, _events: self.events, since: Instant::now() }
        }
    }
}

struct Opened {
    encoder: Encoder,
    name: String,
    codec: String,
    fps: u32,
    bits: u32,
    software: bool,
}

// The GPU's encoder for the format asked for, else its H.264 one, else Windows' software H.264.
// Each is tried at the rate asked for and then at the lower ones, so a refused rate costs speed
// and not the whole recording.
fn open_encoder(manager: &IMFDXGIDeviceManager, luid: LUID, config: &Config, size: (u32, u32), requested: u32) -> Result<Opened> {
    let wanted = config.codec.as_str();
    let mut tries = Vec::new();
    if !config.software {
        tries.push((wanted, false));
        if wanted != "h264" {
            tries.push(("h264", false));
        }
    }
    tries.push(("h264", true));
    for (codec, software) in tries {
        let Some((activate, name)) = find_encoder(luid, codec_subtype(codec), software)? else {
            if !software {
                log(&format!("no {codec} hardware encoder on this GPU"));
            }
            continue;
        };
        for fps in rate_ladder(if software { requested.min(SOFTWARE_MAX_FPS) } else { requested }) {
            let bits = bitrate(&config.quality, codec, size.0, size.1, fps);
            match Encoder::new((!software).then_some(manager), &activate, codec_subtype(codec), size, fps, bits) {
                Ok(encoder) => return Ok(Opened { encoder, name, codec: codec.to_string(), fps, bits, software }),
                Err(error) => {
                    log(&format!("{name} refused {codec} at {fps} FPS: {}", error.message()));
                    unsafe {
                        let _ = activate.ShutdownObject();
                    }
                    if device_lost(&error) {
                        return Err(error);
                    }
                }
            }
        }
    }
    Err(Error::new(E_FAIL, "no-encoder"))
}

// Counts the encoder's samples still holding a pooled picture. Media Foundation calls back once a
// sample is released, and only then may that picture be drawn over.
#[implement(IMFAsyncCallback)]
struct Released(Arc<AtomicUsize>);

impl IMFAsyncCallback_Impl for Released_Impl {
    fn GetParameters(&self, _flags: *mut u32, _queue: *mut u32) -> Result<()> {
        Err(E_NOTIMPL.into())
    }

    fn Invoke(&self, _result: Ref<IMFAsyncResult>) -> Result<()> {
        self.0.fetch_sub(1, Ordering::AcqRel);
        Ok(())
    }
}

// The next picture to draw into: not the one being repeated, and none the encoder still reads.
// None means every picture is in use, and the new frame is dropped.
fn free_slot(held: &[usize], start: usize, filled: Option<usize>) -> Option<usize> {
    (0..held.len()).map(|step| (start + step) % held.len()).find(|&slot| Some(slot) != filled && held[slot] == 0)
}

// A readable copy of the NV12 pictures, for the software encoder, which cannot take GPU textures.
fn staging_texture(device: &ID3D11Device, width: u32, height: u32) -> Result<ID3D11Texture2D> {
    let desc = D3D11_TEXTURE2D_DESC {
        Width: width,
        Height: height,
        MipLevels: 1,
        ArraySize: 1,
        Format: DXGI_FORMAT_NV12,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: D3D11_USAGE_STAGING,
        BindFlags: 0,
        CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
        MiscFlags: 0,
    };
    let mut texture = None;
    unsafe { device.CreateTexture2D(&desc, None, Some(&mut texture))? };
    Ok(texture.unwrap())
}

// Duplication refuses a display it cannot compose, such as a game in exclusive fullscreen
// (DXGI_ERROR_UNSUPPORTED), or one already duplicated by too many recorders; Windows Graphics
// Capture still sees both, as the screenshot helper shows.
fn graphics_capture_can_replace(code: HRESULT) -> bool {
    code == DXGI_ERROR_UNSUPPORTED || code == DXGI_ERROR_NOT_CURRENTLY_AVAILABLE
}

// The message of the error that ends a session after the recorder asked Windows for the screen's GPU.
pub const GPU_MOVED: &str = "gpu-moved";

// Windows Graphics Capture of one monitor or one window, polled like duplication: a free-threaded
// pool needs no message loop. Without the pointer, as duplication gives it.
struct GraphicsCapture {
    pool: Direct3D11CaptureFramePool,
    session: GraphicsCaptureSession,
    d3d: IDirect3DDevice,
    format: DirectXPixelFormat,
    // A window can be resized; a monitor changing size means a new mode, and a rebuild.
    window: bool,
    size: Cell<SizeInt32>,
}

// The window can be captured without the yellow border: Windows 11, where the border has a switch.
fn borderless_capture() -> bool {
    GraphicsCaptureApi::is_border_settings_supported().unwrap_or(false)
}

impl GraphicsCapture {
    fn monitor(device: &ID3D11Device, monitor: HMONITOR, hdr: bool) -> Result<Self> {
        let interop = factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()?;
        Self::open(device, unsafe { interop.CreateForMonitor(monitor)? }, hdr, false)
    }

    fn window(device: &ID3D11Device, window: HWND, hdr: bool) -> Result<Self> {
        let interop = factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()?;
        Self::open(device, unsafe { interop.CreateForWindow(window)? }, hdr, true)
    }

    fn open(device: &ID3D11Device, item: GraphicsCaptureItem, hdr: bool, window: bool) -> Result<Self> {
        if !GraphicsCaptureSession::IsSupported()? {
            return Err(Error::new(E_NOTIMPL, "Windows Graphics Capture is not available"));
        }
        let dxgi: IDXGIDevice = device.cast()?;
        let d3d: IDirect3DDevice = unsafe { CreateDirect3D11DeviceFromDXGIDevice(&dxgi)? }.cast()?;
        let size = item.Size()?;
        let format = if hdr { DirectXPixelFormat::R16G16B16A16Float } else { DirectXPixelFormat::B8G8R8A8UIntNormalized };
        let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(&d3d, format, 2, size)?;
        let session = pool.CreateCaptureSession(&item)?;
        // Missing before Windows 10 2004: the clip then shows the pointer, nothing worse.
        let _ = session.SetIsCursorCaptureEnabled(false);
        // Windows 10 has no switch for the border; there the game covers it in exclusive fullscreen.
        let _ = session.SetIsBorderRequired(false);
        session.StartCapture()?;
        Ok(Self { pool, session, d3d, format, window, size: Cell::new(size) })
    }

    // The newest frame, the older ones closed so the pool keeps delivering. An empty pool reads as
    // an error from TryGetNextFrame, so any error there means no new frame.
    fn latest(&self) -> Result<Option<Direct3D11CaptureFrame>> {
        let mut latest: Option<Direct3D11CaptureFrame> = None;
        while let Ok(frame) = self.pool.TryGetNextFrame() {
            if let Some(older) = latest.replace(frame) {
                let _ = older.Close();
            }
        }
        let Some(frame) = &latest else { return Ok(None) };
        let content = frame.ContentSize()?;
        if content.Width <= 0 || content.Height <= 0 {
            let _ = frame.Close();
            return Ok(None);
        }
        if content != self.size.get() {
            if !self.window {
                let _ = frame.Close();
                return Err(Error::new(E_FAIL, "the captured display changed size"));
            }
            // A resized window: the next frames come at its new size, as OBS's window capture does.
            self.pool.Recreate(&self.d3d, self.format, 2, content)?;
            self.size.set(content);
        }
        Ok(latest)
    }
}

impl Drop for GraphicsCapture {
    fn drop(&mut self) {
        let _ = self.session.Close();
        let _ = self.pool.Close();
    }
}

enum Source {
    Duplication(IDXGIOutputDuplication),
    Graphics(GraphicsCapture),
}

// What one poll of the source gave. A duplicated frame must be released even when only the pointer
// moved; a captured one is closed to go back to its pool.
enum Acquired {
    Nothing,
    PointerOnly,
    Picture(ID3D11Texture2D, Option<Direct3D11CaptureFrame>),
}

impl Source {
    fn acquire(&self) -> Result<Acquired> {
        match self {
            Source::Duplication(duplication) => unsafe {
                let mut info = DXGI_OUTDUPL_FRAME_INFO::default();
                let mut resource: Option<IDXGIResource> = None;
                match duplication.AcquireNextFrame(0, &mut info, &mut resource) {
                    // Zero means only the pointer moved.
                    Ok(()) if info.LastPresentTime == 0 => Ok(Acquired::PointerOnly),
                    Ok(()) => match resource.unwrap().cast() {
                        Ok(texture) => Ok(Acquired::Picture(texture, None)),
                        Err(error) => {
                            let _ = duplication.ReleaseFrame();
                            Err(error)
                        }
                    },
                    Err(error) if error.code() == DXGI_ERROR_WAIT_TIMEOUT => Ok(Acquired::Nothing),
                    Err(error) => Err(error),
                }
            },
            Source::Graphics(capture) => match capture.latest()? {
                None => Ok(Acquired::Nothing),
                Some(frame) => {
                    let texture = frame.Surface().and_then(|surface| surface.cast::<IDirect3DDxgiInterfaceAccess>()).and_then(|access| unsafe { access.GetInterface::<ID3D11Texture2D>() });
                    match texture {
                        Ok(texture) => Ok(Acquired::Picture(texture, Some(frame))),
                        Err(error) => {
                            let _ = frame.Close();
                            Err(error)
                        }
                    }
                }
            },
        }
    }

    fn release(&self, acquired: Acquired) -> Result<()> {
        match (self, acquired) {
            (_, Acquired::Nothing) => Ok(()),
            (Source::Duplication(duplication), _) => unsafe { duplication.ReleaseFrame() },
            (Source::Graphics(_), Acquired::Picture(_, Some(frame))) => frame.Close(),
            (Source::Graphics(_), _) => Ok(()),
        }
    }
}

// The monitor: desktop duplication, or Windows Graphics Capture where duplication is refused.
fn screen_source(config: &Config, device: &ID3D11Device, output: &IDXGIOutput, monitor: HMONITOR, hdr: bool) -> Result<(Source, (u32, u32))> {
    let formats: &[DXGI_FORMAT] = if hdr { &[DXGI_FORMAT_R16G16B16A16_FLOAT, DXGI_FORMAT_B8G8R8A8_UNORM] } else { &[DXGI_FORMAT_B8G8R8A8_UNORM] };
    let duplicated = if config.graphics_capture {
        Err(Error::new(DXGI_ERROR_UNSUPPORTED, "skipped by --capture graphics"))
    } else {
        unsafe { output.cast::<IDXGIOutput5>()?.DuplicateOutput1(device, 0, formats) }
    };
    let display = unsafe { output.GetDesc() }.map(|desc| desc.DeviceName).unwrap_or_default();
    match duplicated {
        Ok(duplication) => {
            let mode = unsafe { duplication.GetDesc() }.ModeDesc;
            Ok((Source::Duplication(duplication), (mode.Width, mode.Height)))
        }
        Err(refused) if refused.code() == DXGI_ERROR_UNSUPPORTED && !config.graphics_capture && crate::gpu::follow_display(device, &display, "recorder", log) => {
            log("desktop duplication refused: the screen hangs off another GPU, the recorder asked Windows for that one and starts again");
            Err(Error::new(refused.code(), GPU_MOVED))
        }
        Err(refused) if graphics_capture_can_replace(refused.code()) => match GraphicsCapture::monitor(device, monitor, hdr) {
            Ok(capture) => {
                log(&format!("desktop duplication refused ({}), recording with Windows Graphics Capture", refused.message()));
                let size = capture.size.get();
                Ok((Source::Graphics(capture), (size.Width as u32, size.Height as u32)))
            }
            Err(error) => Err(Error::new(refused.code(), format!("{} (Windows Graphics Capture: {})", refused.message(), error.message()))),
        },
        Err(refused) => Err(refused),
    }
}

// The game's window itself where Windows captures it without a border; elsewhere its monitor,
// cut down to the window. The canvas is the monitor's size either way, so the clip's size does
// not depend on the window's.
fn open_source(config: &Config, device: &ID3D11Device, output: &IDXGIOutput, monitor: HMONITOR, hdr: bool, window: Option<HWND>) -> Result<(Source, Framing, (u32, u32))> {
    let desktop = unsafe { output.GetDesc()? }.DesktopCoordinates;
    if let Some(hwnd) = window
        && !config.crop
        && borderless_capture()
    {
        match GraphicsCapture::window(device, hwnd, hdr) {
            Ok(capture) => {
                let canvas = ((desktop.right - desktop.left) as u32, (desktop.bottom - desktop.top) as u32);
                return Ok((Source::Graphics(capture), Framing::Window, canvas));
            }
            Err(error) => log(&format!("window capture refused ({}), cropping the screen to the game", error.message())),
        }
    }
    let (source, canvas) = screen_source(config, device, output, monitor, hdr)?;
    // Duplication hands a rotated display over unrotated, where the window's rectangle means nothing.
    let rotated = matches!(&source, Source::Duplication(duplication) if !matches!(unsafe { duplication.GetDesc() }.Rotation, DXGI_MODE_ROTATION_IDENTITY | DXGI_MODE_ROTATION_UNSPECIFIED));
    if window.is_some() && rotated {
        log("the game's monitor is rotated, recording all of it");
    }
    let framing = match window {
        Some(hwnd) if !rotated => Framing::Crop(hwnd, POINT { x: desktop.left, y: desktop.top }),
        _ => Framing::Screen,
    };
    Ok((source, framing, canvas))
}

struct Session {
    encoder: Encoder,
    ctx: ID3D11DeviceContext,
    source: Source,
    frame: ID3D11Texture2D,
    hdr: Option<HdrPass>,
    // Scene peak and SDR white level the tone-mapping tables are built from.
    curve: (f32, f32),
    video_ctx: ID3D11VideoContext1,
    processor: ID3D11VideoProcessor,
    input: ID3D11VideoProcessorInputView,
    pool: Vec<(ID3D11Texture2D, ID3D11VideoProcessorOutputView)>,
    // Samples the encoder still holds, per picture of the pool.
    held: Vec<Arc<AtomicUsize>>,
    monitor: HMONITOR,
    _manager: IMFDXGIDeviceManager,
    device: ID3D11Device,
    size: (u32, u32),
    // Rate the encoder runs at, and the display's own rate when it is being followed.
    fps: u32,
    refresh: u32,
    // Set for the software encoder: pictures are read back into this and fed as bytes.
    staging: Option<ID3D11Texture2D>,
    framing: Framing,
    // The game window followed, when the game showed one at the start.
    window: Option<HWND>,
    // Size of `frame`, which the picture is copied into before conversion.
    canvas: (u32, u32),
    // Size of the picture the video processor was last told to place.
    placed: Option<(u32, u32)>,
}

impl Session {
    fn open(config: &Config, thread: &str) -> Result<Self> {
        unsafe {
            let opening = Instant::now();
            let window = if config.capture == CaptureMode::Game { window::game_window(config.pid) } else { None };
            if config.capture == CaptureMode::Game && window.is_none() {
                log("the game shows no window yet, recording its monitor");
            }
            let monitor = window.map_or_else(|| game_monitor(config.pid), monitor_of);
            let (adapter, output) = output_for(monitor)?;
            let adapter_desc = adapter.GetDesc1()?;
            let output_desc = output.GetDesc()?;
            let mut device = None;
            let mut ctx = None;
            D3D11CreateDevice(
                &adapter,
                D3D_DRIVER_TYPE_UNKNOWN,
                HMODULE::default(),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
                Some(&[D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0]),
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut ctx),
            )?;
            let device: ID3D11Device = device.unwrap();
            let ctx: ID3D11DeviceContext = ctx.unwrap();
            let _ = device.cast::<ID3D11Multithread>()?.SetMultithreadProtected(true);
            let gpu = priority::raise_gpu(&device, adapter_desc.AdapterLuid, adapter_desc.VendorId);

            // Automatic colour management composes even an SDR desktop in FP16, so only a display
            // that DisplayConfig reports in HDR gets the tone-mapping pass.
            let display = path_for_device(&output_desc.DeviceName).ok();
            let hdr_display = match config.hdr {
                HdrMode::Off => false,
                HdrMode::Force => true,
                HdrMode::Auto => display.as_ref().is_some_and(|path| path_hdr_enabled(path).unwrap_or(false)),
            };
            let (source, framing, (width, height)) = open_source(config, &device, &output, monitor, hdr_display, window)?;
            let frame = texture(&device, width, height, DXGI_FORMAT_B8G8R8A8_UNORM, D3D11_BIND_FLAG(D3D11_BIND_RENDER_TARGET.0 | D3D11_BIND_SHADER_RESOURCE.0))?;

            // An FP16 frame from a display that is not in HDR is plain SDR in scRGB: the identity curve.
            let curve = if hdr_display {
                let white_scale = display.as_ref().map_or(1.0, path_sdr_white_scale);
                let peak_nits = output.cast::<IDXGIOutput6>().and_then(|o| o.GetDesc1()).map(|d| d.MaxLuminance).unwrap_or(0.0);
                let peak_nits = if peak_nits.is_finite() && peak_nits > 80.0 * white_scale * 1.05 { peak_nits } else { DEFAULT_PEAK_NITS };
                let scene_peak = (peak_nits / 80.0 / white_scale).clamp(1.0, rel_from_pq(1.0));
                log(&format!("hdr display: SDR white {white_scale:.2}, peak {peak_nits:.0} nits, curve peak {scene_peak:.2}"));
                (scene_peak, white_scale)
            } else {
                (1.0, 1.0)
            };

            let requested = if config.unlocked { monitor_refresh(monitor) } else { config.fps };
            // Without a hardware encoder the picture is made smaller up front: the software one
            // shares the CPU with the game and cannot keep up with a large picture.
            let hardware = [codec_subtype(&config.codec), MFVideoFormat_H264];
            let software_only = config.software || hardware.iter().try_fold(true, |none, subtype| find_encoder(adapter_desc.AdapterLuid, *subtype, false).map(|found| none && found.is_none()))?;
            let mut out_height = (if config.height == 0 { height } else { config.height.min(height) }) & !1;
            if software_only && out_height > SOFTWARE_MAX_HEIGHT {
                log(&format!("no hardware encoder on this GPU, recording at {SOFTWARE_MAX_HEIGHT}p"));
                out_height = SOFTWARE_MAX_HEIGHT;
            }
            let out_width = ((width as u64 * out_height as u64 / height as u64) as u32) & !1;
            let video_device: ID3D11VideoDevice = device.cast()?;
            let video_ctx: ID3D11VideoContext1 = ctx.cast()?;
            let content = D3D11_VIDEO_PROCESSOR_CONTENT_DESC {
                InputFrameFormat: D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE,
                InputFrameRate: DXGI_RATIONAL { Numerator: requested, Denominator: 1 },
                InputWidth: width,
                InputHeight: height,
                OutputFrameRate: DXGI_RATIONAL { Numerator: requested, Denominator: 1 },
                OutputWidth: out_width,
                OutputHeight: out_height,
                Usage: D3D11_VIDEO_USAGE_PLAYBACK_NORMAL,
            };
            let enumerator = video_device.CreateVideoProcessorEnumerator(&content)?;
            let processor = video_device.CreateVideoProcessor(&enumerator, 0)?;
            video_ctx.VideoProcessorSetStreamColorSpace1(&processor, 0, DXGI_COLOR_SPACE_RGB_FULL_G22_NONE_P709);
            video_ctx.VideoProcessorSetOutputColorSpace1(&processor, DXGI_COLOR_SPACE_YCBCR_STUDIO_G22_LEFT_P709);
            video_ctx.VideoProcessorSetStreamAutoProcessingMode(&processor, 0, false);
            if framing != Framing::Screen {
                // The bars around a window that does not have the clip's shape.
                let black = D3D11_VIDEO_COLOR { Anonymous: D3D11_VIDEO_COLOR_0 { RGBA: D3D11_VIDEO_COLOR_RGBA { R: 0.0, G: 0.0, B: 0.0, A: 1.0 } } };
                video_ctx.VideoProcessorSetOutputBackgroundColor(&processor, false, &black);
            }
            let input_desc = D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC {
                FourCC: 0,
                ViewDimension: D3D11_VPIV_DIMENSION_TEXTURE2D,
                Anonymous: D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC_0 { Texture2D: D3D11_TEX2D_VPIV { MipSlice: 0, ArraySlice: 0 } },
            };
            let mut input = None;
            video_device.CreateVideoProcessorInputView(&frame, &enumerator, &input_desc, Some(&mut input))?;
            let output_desc = D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC {
                ViewDimension: D3D11_VPOV_DIMENSION_TEXTURE2D,
                Anonymous: D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC_0 { Texture2D: D3D11_TEX2D_VPOV { MipSlice: 0 } },
            };
            let mut pool = Vec::with_capacity(POOL);
            for _ in 0..POOL {
                let nv12 = texture(&device, out_width, out_height, DXGI_FORMAT_NV12, D3D11_BIND_RENDER_TARGET)?;
                let mut view = None;
                video_device.CreateVideoProcessorOutputView(&nv12, &enumerator, &output_desc, Some(&mut view))?;
                pool.push((nv12, view.unwrap()));
            }

            let mut token = 0;
            let mut manager = None;
            MFCreateDXGIDeviceManager(&mut token, &mut manager)?;
            let manager = manager.unwrap();
            manager.ResetDevice(&device, token)?;
            let Opened { encoder, name, codec, fps, bits, software } = open_encoder(&manager, adapter_desc.AdapterLuid, config, (out_width, out_height), requested)?;
            if codec != config.codec {
                log(&format!("using {codec} instead of {}", config.codec));
            }
            if fps != requested {
                crate::emit(&format!("fallback fps requested={requested} actual={fps}"));
            }
            if software {
                crate::emit("fallback encoder software no hardware encoder worked, recording on the CPU");
            }
            let staging = if software { Some(staging_texture(&device, out_width, out_height)?) } else { None };
            crate::emit(&format!(
                "ready encoder=\"{name}\" codec={codec} capture={width}x{height} output={out_width}x{out_height} fps={fps} bitrate={:.1}Mb/s hdr={} software={} source={} {gpu} {thread} took={}ms",
                bits as f64 / 1e6,
                if hdr_display { "on" } else { "off" },
                if software { "yes" } else { "no" },
                framing.name(),
                opening.elapsed().as_millis()
            ));
            Ok(Self {
                ctx,
                source,
                frame,
                hdr: None,
                curve,
                video_ctx,
                processor,
                input: input.unwrap(),
                pool,
                held: (0..POOL).map(|_| Arc::new(AtomicUsize::new(0))).collect(),
                encoder,
                monitor,
                _manager: manager,
                device,
                size: (out_width, out_height),
                fps,
                refresh: requested,
                staging,
                framing,
                window,
                canvas: (width, height),
                placed: None,
            })
        }
    }

    // The mode description can say FP16 while the frames come as 8-bit, so each frame's own format
    // decides whether it goes through the tone-mapping pass.
    fn convert(&mut self, desktop: &ID3D11Texture2D, area: RECT, slot: usize) -> Result<()> {
        unsafe {
            let mut desc = D3D11_TEXTURE2D_DESC::default();
            desktop.GetDesc(&mut desc);
            let (width, height) = self.canvas;
            let hdr = desc.Format == DXGI_FORMAT_R16G16B16A16_FLOAT;
            if hdr && self.hdr.is_none() {
                self.hdr = Some(HdrPass::new(&self.device, &self.frame, width, height, self.curve.0, self.curve.1)?);
            }
            let target = if hdr { &self.hdr.as_ref().unwrap().source } else { &self.frame };
            let size = (((area.right - area.left) as u32).min(width), ((area.bottom - area.top) as u32).min(height));
            // The whole monitor is copied as it always was, even where duplication's texture does
            // not match its mode (a rotated display).
            if self.framing == Framing::Screen || ((desc.Width, desc.Height) == self.canvas && size == self.canvas) {
                self.ctx.CopyResource(target, desktop);
            } else {
                let (left, top) = (area.left as u32, area.top as u32);
                let source = D3D11_BOX { left, top, front: 0, right: left + size.0, bottom: top + size.1, back: 1 };
                self.ctx.CopySubresourceRegion(target, 0, 0, 0, 0, desktop, 0, Some(&source));
            }
            if hdr {
                self.hdr.as_ref().unwrap().draw(&self.ctx);
            }
            self.place(size);
            let streams = [D3D11_VIDEO_PROCESSOR_STREAM { Enable: TRUE, pInputSurface: ManuallyDrop::new(Some(self.input.clone())), ..Default::default() }];
            let result = self.video_ctx.VideoProcessorBlt(&self.processor, &self.pool[slot].1, 0, &streams);
            let [stream] = streams;
            drop(ManuallyDrop::into_inner(stream.pInputSurface));
            result
        }
    }

    // The part of a captured picture that goes into the clip; None while the window is minimised
    // or off this monitor, and the last picture is then kept.
    fn region(&self, desktop: &ID3D11Texture2D, frame: Option<&Direct3D11CaptureFrame>) -> Option<RECT> {
        let mut desc = D3D11_TEXTURE2D_DESC::default();
        unsafe { desktop.GetDesc(&mut desc) };
        let area = match self.framing {
            Framing::Screen => RECT { left: 0, top: 0, right: desc.Width as i32, bottom: desc.Height as i32 },
            Framing::Window => {
                let content = frame?.ContentSize().ok()?;
                RECT { left: 0, top: 0, right: content.Width, bottom: content.Height }
            }
            Framing::Crop(hwnd, origin) => {
                let bounds = window::visible_bounds(hwnd)?;
                RECT { left: bounds.left - origin.x, top: bounds.top - origin.y, right: bounds.right - origin.x, bottom: bounds.bottom - origin.y }
            }
        };
        clip_area(area, desc.Width, desc.Height)
    }

    // Tells the video processor where a picture of `size` goes, when that changed.
    fn place(&mut self, size: (u32, u32)) {
        if self.framing == Framing::Screen || self.placed == Some(size) {
            return;
        }
        let source = RECT { left: 0, top: 0, right: size.0 as i32, bottom: size.1 as i32 };
        unsafe {
            self.video_ctx.VideoProcessorSetStreamSourceRect(&self.processor, 0, true, Some(&source));
            self.video_ctx.VideoProcessorSetStreamDestRect(&self.processor, 0, true, Some(&fit(size, self.size)));
        }
        self.placed = Some(size);
    }

    // A reason to rebuild the capture: the game moved to another monitor (a captured window is
    // followed there without one), showed its first window or a new main one, or the followed
    // display changed its rate.
    fn outdated(&self, config: &Config) -> Option<&'static str> {
        // Searched once: without its own window the game's process list is read for each search.
        let largest = window::game_window(config.pid);
        // A minimised window still counts on the monitor it was restored from.
        let monitor = match (self.window, largest) {
            (Some(hwnd), _) if window::still_shown(hwnd) => monitor_of(hwnd),
            (_, Some(hwnd)) => monitor_of(hwnd),
            _ => window::primary_monitor(),
        };
        if self.framing != Framing::Window && monitor != self.monitor {
            return Some("the game moved to another monitor");
        }
        if config.capture == CaptureMode::Game {
            let followed_shown = self.window.is_some_and(window::still_shown);
            if window_switch(self.window, largest, followed_shown) {
                return Some("the game showed another window");
            }
        }
        if config.unlocked && monitor_refresh(self.monitor) != self.refresh {
            return Some("the display changed its refresh rate");
        }
        None
    }

    // The encoder is retired first, while the textures and device it reads still exist.
    fn close(self) -> Retired {
        let Session { encoder, .. } = self;
        encoder.retire()
    }

    // The picture in `slot` as a sample: the GPU texture itself, or its bytes for the software encoder.
    // A GPU sample is tracked: the encoder may read its texture after ProcessInput returns.
    fn sample(&self, slot: usize, time: i64, duration: i64) -> Result<IMFSample> {
        unsafe {
            let sample = match &self.staging {
                Some(staging) => {
                    let sample = MFCreateSample()?;
                    sample.AddBuffer(&self.read_back(staging, slot)?)?;
                    sample
                }
                None => {
                    let tracked = MFCreateTrackedSample()?;
                    let released: IMFAsyncCallback = Released(Arc::clone(&self.held[slot])).into();
                    tracked.SetAllocator(&released, None)?;
                    self.held[slot].fetch_add(1, Ordering::AcqRel);
                    let sample: IMFSample = tracked.cast()?;
                    sample.AddBuffer(&MFCreateDXGISurfaceBuffer(&ID3D11Texture2D::IID, &self.pool[slot].0, 0, false)?)?;
                    sample
                }
            };
            sample.SetSampleTime(time)?;
            sample.SetSampleDuration(duration)?;
            Ok(sample)
        }
    }

    // NV12 is the luma rows followed by the half-height chroma rows, all at the mapped pitch.
    fn read_back(&self, staging: &ID3D11Texture2D, slot: usize) -> Result<IMFMediaBuffer> {
        unsafe {
            let (width, rows) = (self.size.0 as usize, self.size.1 as usize * 3 / 2);
            let buffer = MFCreateMemoryBuffer((width * rows) as u32)?;
            let mut target = std::ptr::null_mut();
            buffer.Lock(&mut target, None, None)?;
            self.ctx.CopyResource(staging, &self.pool[slot].0);
            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            if let Err(error) = self.ctx.Map(staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped)) {
                let _ = buffer.Unlock();
                return Err(error);
            }
            for row in 0..rows {
                std::ptr::copy_nonoverlapping(mapped.pData.cast::<u8>().add(row * mapped.RowPitch as usize), target.add(row * width), width);
            }
            self.ctx.Unmap(staging, 0);
            buffer.Unlock()?;
            buffer.SetCurrentLength((width * rows) as u32)?;
            Ok(buffer)
        }
    }

    // Runs until asked to stop; an error means the capture has to be rebuilt.
    fn run(&mut self, config: &Config, shared: &Shared) -> Result<()> {
        let interval = SECOND / i64::from(self.fps);
        let mut tick = now();
        let mut filled = None;
        let mut slot = 0;
        let mut checked = Instant::now();
        shared.fps.store(self.fps, Ordering::Relaxed);
        while !shared.stop.load(Ordering::Relaxed) {
            shared.beat.fetch_add(1, Ordering::Relaxed);
            tick = pace(tick + interval, interval, shared);
            let acquired = self.source.acquire()?;
            let area = match &acquired {
                Acquired::Picture(desktop, frame) => self.region(desktop, frame.as_ref()),
                _ => None,
            };
            let target = area.and_then(|_| {
                let held: Vec<usize> = self.held.iter().map(|count| count.load(Ordering::Acquire)).collect();
                free_slot(&held, slot, filled)
            });
            let converted = match (&acquired, target, area) {
                (Acquired::Picture(desktop, _), Some(target), Some(area)) => self.convert(desktop, area, target),
                _ => Ok(()),
            };
            let changed = area.is_some();
            self.source.release(acquired)?;
            converted?;
            if let Some(target) = target {
                filled = Some(target);
                slot = (target + 1) % POOL;
            } else if changed {
                shared.dropped.fetch_add(1, Ordering::Relaxed);
            }
            self.encoder.pump(shared)?;
            if let Some(ready) = filled {
                let waiting = Instant::now();
                while !self.encoder.ready() && waiting.elapsed() < INPUT_WAIT {
                    std::thread::sleep(Duration::from_millis(1));
                    self.encoder.pump(shared)?;
                }
                if self.encoder.ready() && self.encoder.submit(&self.sample(ready, tick, interval)?)? {
                    shared.encoded.fetch_add(1, Ordering::Relaxed);
                    if target.is_none() {
                        shared.repeated.fetch_add(1, Ordering::Relaxed);
                    }
                } else {
                    shared.dropped.fetch_add(1, Ordering::Relaxed);
                }
            }
            if checked.elapsed() > MONITOR_CHECK {
                checked = Instant::now();
                if let Some(reason) = self.outdated(config) {
                    return Err(Error::new(E_FAIL, reason));
                }
            }
        }
        Ok(())
    }
}

// Waits for `tick` and returns the tick this frame is stamped with. A loop late by whole frames
// skips them: sent in a burst they repeated one picture under times earlier than it was taken,
// which is the judder of a GPU-bound game (issue #190).
fn pace(tick: i64, interval: i64, shared: &Shared) -> i64 {
    let ahead = tick - now();
    if ahead > 0 {
        std::thread::sleep(Duration::from_nanos(ahead as u64 * 100));
        return tick;
    }
    if ahead < -SECOND {
        // Back from a long stall: restart the clock instead of submitting a burst.
        log(&format!("video paused for {} ms", -ahead / (SECOND / 1000)));
        return now();
    }
    let missed = late_ticks(ahead, interval);
    shared.late.fetch_add(missed as u64, Ordering::Relaxed);
    tick + missed * interval
}

// Whole ticks already past when the loop is `-ahead` late.
fn late_ticks(ahead: i64, interval: i64) -> i64 {
    if ahead < 0 { -ahead / interval } else { 0 }
}

// Rebuilds the whole pipeline whenever it breaks: a mode or HDR change, the secure desktop, a
// driver reset. Each rebuild starts a new stream, so the ring is emptied first.
pub fn run(config: &Config, shared: &Shared) {
    let mut failures = 0u32;
    let mut retired: Vec<Retired> = Vec::new();
    let thread = if priority::raise_capture_thread() { "mmcss=capture" } else { "mmcss=none" };
    while !shared.stop.load(Ordering::Relaxed) {
        shared.beat.fetch_add(1, Ordering::Relaxed);
        retired.retain(|encoder| encoder.since.elapsed() < RETIREMENT);
        match Session::open(config, thread) {
            Ok(mut session) => {
                failures = 0;
                let result = session.run(config, shared);
                retired.push(session.close());
                match result {
                    Ok(()) => {
                        // The process exits next, after stopping Media Foundation's work queues, so
                        // the last encoders are left for the exit instead of released now.
                        std::mem::forget(retired);
                        return;
                    }
                    Err(error) => log(&format!("capture restarted: {}", error.message())),
                }
            }
            Err(error) => {
                if error.message() == "no-encoder" {
                    crate::emit("error no-encoder neither a hardware nor the software H.264 encoder could be opened");
                    shared.unsupported.store(true, Ordering::Relaxed);
                    shared.stop.store(true, Ordering::Relaxed);
                    return;
                }
                if error.message() == GPU_MOVED {
                    shared.gpu_moved.store(true, Ordering::Relaxed);
                    shared.stop.store(true, Ordering::Relaxed);
                    return;
                }
                failures += 1;
                if failures == 1 || failures % 30 == 0 {
                    log(&format!("capture unavailable ({failures}): {}", error.message()));
                }
            }
        }
        let retired_type = shared.video_type.lock().unwrap().take();
        shared.ring.lock().unwrap().retire_video(retired_type);
        let pause = Duration::from_millis(250 * u64::from(failures.clamp(1, 8)));
        let started = Instant::now();
        while started.elapsed() < pause && !shared.stop.load(Ordering::Relaxed) {
            shared.beat.fetch_add(1, Ordering::Relaxed);
            std::thread::sleep(Duration::from_millis(50));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_picture_the_encoder_still_reads_is_never_drawn_over() {
        assert_eq!(free_slot(&[0, 0, 0], 0, None), Some(0));
        assert_eq!(free_slot(&[1, 0, 0], 0, None), Some(1));
        assert_eq!(free_slot(&[0, 0, 0], 2, Some(2)), Some(0));
        assert_eq!(free_slot(&[2, 1, 0], 1, Some(2)), None);
    }

    #[test]
    fn graphics_capture_replaces_duplication_only_where_it_can_see_more() {
        assert!(graphics_capture_can_replace(DXGI_ERROR_UNSUPPORTED));
        assert!(graphics_capture_can_replace(DXGI_ERROR_NOT_CURRENTLY_AVAILABLE));
        assert!(!graphics_capture_can_replace(E_ACCESSDENIED));
        assert!(!graphics_capture_can_replace(DXGI_ERROR_SESSION_DISCONNECTED));
    }

    #[test]
    fn a_late_loop_skips_the_ticks_already_past_instead_of_repeating_a_picture() {
        let interval = SECOND / 60;
        assert_eq!(late_ticks(5, interval), 0);
        assert_eq!(late_ticks(0, interval), 0);
        assert_eq!(late_ticks(-interval / 2, interval), 0, "a few milliseconds late keeps its tick");
        assert_eq!(late_ticks(-interval, interval), 1);
        assert_eq!(late_ticks(-3 * interval - 1, interval), 3);
    }

    #[test]
    fn a_window_keeps_its_shape_inside_the_fixed_clip_size() {
        let rect = |l, t, r, b| RECT { left: l, top: t, right: r, bottom: b };
        assert_eq!(fit((1920, 1080), (1920, 1080)), rect(0, 0, 1920, 1080));
        assert_eq!(fit((1280, 720), (1920, 1080)), rect(0, 0, 1920, 1080), "a smaller window of the same shape fills the clip");
        assert_eq!(fit((800, 800), (1920, 1080)), rect(420, 0, 1500, 1080), "a square window gets bars at its sides");
        assert_eq!(fit((2000, 500), (1920, 1080)), rect(0, 300, 1920, 780), "a wide one above and below");
        let odd = fit((333, 777), (1280, 720));
        assert!(odd.left % 2 == 0 && odd.top % 2 == 0 && (odd.right - odd.left) % 2 == 0 && (odd.bottom - odd.top) % 2 == 0);
        let tiny = fit((1, 1), (1280, 720));
        assert!(tiny.right <= 1280 && tiny.bottom <= 720 && tiny.right > tiny.left);
    }

    #[test]
    fn a_window_partly_off_its_monitor_is_cut_to_what_the_monitor_shows() {
        let rect = |l, t, r, b| RECT { left: l, top: t, right: r, bottom: b };
        assert_eq!(clip_area(rect(100, 50, 900, 650), 1920, 1080), Some(rect(100, 50, 900, 650)));
        assert_eq!(clip_area(rect(-200, -10, 600, 400), 1920, 1080), Some(rect(0, 0, 600, 400)));
        assert_eq!(clip_area(rect(1800, 1000, 2600, 1400), 1920, 1080), Some(rect(1800, 1000, 1920, 1080)));
        assert_eq!(clip_area(rect(2000, 0, 2600, 400), 1920, 1080), None, "a window on another monitor gives nothing");
    }

    #[test]
    fn the_followed_window_changes_only_for_a_real_new_one() {
        let (a, b) = (HWND(1 as _), HWND(2 as _));
        assert!(window_switch(None, Some(a), false), "the first window the game shows");
        assert!(!window_switch(None, None, false));
        assert!(!window_switch(Some(a), Some(a), false));
        assert!(window_switch(Some(a), Some(b), false), "the followed one was closed or hidden");
        assert!(!window_switch(Some(a), Some(b), true), "not while the followed one is still open, minimised or smaller");
        assert!(!window_switch(Some(a), None, false), "no window at all keeps the last picture");
    }

    #[test]
    fn a_refused_rate_steps_down_to_60_then_30() {
        assert_eq!(rate_ladder(240), vec![240, 120, 60, 30]);
        assert_eq!(rate_ladder(144), vec![144, 120, 60, 30]);
        assert_eq!(rate_ladder(60), vec![60, 30]);
        assert_eq!(rate_ladder(30), vec![30]);
        assert_eq!(rate_ladder(24), vec![24]);
    }

    #[test]
    fn the_bitrate_grows_with_the_rate_and_shrinks_with_a_newer_codec() {
        let at = |codec, fps| bitrate("medium", codec, 1920, 1080, fps);
        assert_eq!(at("h264", 30), (1920.0 * 1080.0 * 30.0 * 0.13) as u32);
        assert_eq!(at("h264", 60), (1920.0 * 1080.0 * 30.0 * 0.13 * 1.5) as u32);
        assert_eq!(at("h264", 144), (1920.0 * 1080.0 * 30.0 * 0.13 * 2.0) as u32);
        assert!(at("hevc", 60) < at("h264", 60));
    }

    #[test]
    fn the_bitrate_stays_inside_its_bounds() {
        assert_eq!(bitrate("low", "h264", 320, 180, 30), 1_000_000);
        assert_eq!(bitrate("high", "h264", 7680, 4320, 240), 150_000_000);
    }

    #[test]
    fn a_missing_display_rate_means_60_and_an_absurd_one_is_capped() {
        assert_eq!(sane_refresh(0), DEFAULT_REFRESH);
        assert_eq!(sane_refresh(1), DEFAULT_REFRESH);
        assert_eq!(sane_refresh(144), 144);
        assert_eq!(sane_refresh(10_000), MAX_FPS);
    }
}

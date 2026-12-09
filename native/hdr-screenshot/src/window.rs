// Which monitor a game is shown on, shared by the screenshot and clip helpers.
use std::collections::HashMap;

use crate::process;
use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT, TRUE};
use windows::core::BOOL;
use windows::Win32::Graphics::Dwm::{DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute};
use windows::Win32::Graphics::Gdi::{
    HMONITOR, MONITOR_DEFAULTTONULL, MONITOR_DEFAULTTOPRIMARY, MonitorFromPoint, MonitorFromWindow,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow,
    IsWindowVisible,
};

// A visible, not minimised top-level window: its handle, owning process and area.
type Shown<T> = (T, u32, i64);

unsafe extern "system" fn visit_window(window: HWND, param: LPARAM) -> BOOL {
    unsafe {
        let shown = &mut *(param.0 as *mut Vec<Shown<HWND>>);
        if IsWindowVisible(window).as_bool() && !IsIconic(window).as_bool() {
            let mut owner = 0u32;
            let mut rect = RECT::default();
            GetWindowThreadProcessId(window, Some(&mut owner));
            if GetWindowRect(window, &mut rect).is_ok() {
                shown.push((window, owner, (rect.right - rect.left) as i64 * (rect.bottom - rect.top) as i64));
            }
        }
        TRUE
    }
}

// The largest window of the process itself; failing that, of its descendants, since a launcher or
// stub often leaves the game window to a child it started, maybe after the capture began. The
// process list is only read in that case, and read again on every call.
pub fn pick_window<T: Copy>(shown: &[Shown<T>], root: u32, parents: impl FnOnce() -> HashMap<u32, u32>) -> Option<T> {
    // Reversed so that, of two windows of the same area, the first one listed wins.
    let largest = |owned: &dyn Fn(u32) -> bool| shown.iter().rev().filter(|w| w.2 > 0 && owned(w.1)).max_by_key(|w| w.2).map(|w| w.0);
    largest(&|owner| owner == root).or_else(|| {
        let parents = parents();
        largest(&|owner| process::in_tree(owner, root, &parents))
    })
}

// The game's largest visible window, if it or a process it started has one.
pub fn game_window(pid: u32) -> Option<HWND> {
    if pid == 0 {
        return None;
    }
    let mut shown: Vec<Shown<HWND>> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(visit_window), LPARAM(&mut shown as *mut _ as isize));
    }
    pick_window(&shown, pid, process::parents)
}

// The monitor showing the game's largest visible window, if it has one.
pub fn game_monitor(pid: u32) -> Option<HMONITOR> {
    game_window(pid).map(|window| unsafe { MonitorFromWindow(window, MONITOR_DEFAULTTOPRIMARY) })
}

// What the window shows on screen, in physical desktop pixels: DWM's bounds leave out the invisible
// resize borders that GetWindowRect counts. None while it is minimised, hidden or gone.
pub fn visible_bounds(window: HWND) -> Option<RECT> {
    unsafe {
        if !IsWindow(Some(window)).as_bool() || IsIconic(window).as_bool() || !IsWindowVisible(window).as_bool() {
            return None;
        }
        let mut rect = RECT::default();
        let read = DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &mut rect as *mut RECT as *mut _, size_of::<RECT>() as u32);
        if read.is_err() && GetWindowRect(window, &mut rect).is_err() {
            return None;
        }
        (rect.right > rect.left && rect.bottom > rect.top).then_some(rect)
    }
}

// Still open and not hidden, minimised included: a game sent to the taskbar is waited for, not
// replaced by another of its windows.
pub fn still_shown(window: HWND) -> bool {
    unsafe { IsWindow(Some(window)).as_bool() && IsWindowVisible(window).as_bool() }
}

// A game that just unlocked something is nearly always the window in front.
pub fn foreground_monitor() -> Option<HMONITOR> {
    unsafe {
        let window = GetForegroundWindow();
        if window.is_invalid() || IsIconic(window).as_bool() {
            return None;
        }
        let monitor = MonitorFromWindow(window, MONITOR_DEFAULTTONULL);
        (!monitor.is_invalid()).then_some(monitor)
    }
}

pub fn primary_monitor() -> HMONITOR {
    unsafe { MonitorFromPoint(POINT::default(), MONITOR_DEFAULTTOPRIMARY) }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Steam (4) starts the stub (10), whose child (20) owns the game window; 50 is a stranger.
    fn tree() -> HashMap<u32, u32> {
        HashMap::from([(10, 4), (20, 10), (30, 20), (50, 4)])
    }

    #[test]
    fn a_stub_without_a_window_yields_its_childs_window() {
        let shown = [("steam", 4, 900), ("game", 20, 500), ("stranger", 50, 800)];
        assert_eq!(pick_window(&shown, 10, tree), Some("game"));
    }

    #[test]
    fn a_grandchild_window_is_found_too() {
        let shown = [("crash prompt", 30, 100)];
        assert_eq!(pick_window(&shown, 10, tree), Some("crash prompt"));
    }

    #[test]
    fn the_games_own_window_is_kept_without_reading_the_process_list() {
        let shown = [("splash", 10, 100), ("game", 20, 500)];
        assert_eq!(pick_window(&shown, 10, || panic!("process list read")), Some("splash"));
    }

    #[test]
    fn no_window_in_the_tree_gives_none() {
        let shown = [("steam", 4, 900), ("stranger", 50, 800), ("empty", 20, 0)];
        assert_eq!(pick_window(&shown, 10, tree), None);
    }

    #[test]
    fn of_two_windows_of_one_size_the_first_listed_wins() {
        let shown = [("front", 20, 500), ("behind", 30, 500)];
        assert_eq!(pick_window(&shown, 10, tree), Some("front"));
    }
}

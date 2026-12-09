// The game's process tree: a launcher or bootstrap stub (Unreal's root exe, for one) is often the
// process watched while a child process owns the game's window and plays its sound.
use std::collections::HashMap;

use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};

// Each running process's parent, read in one snapshot (about 12 ms); empty when Windows refuses it.
pub fn parents() -> HashMap<u32, u32> {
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

// Whether walking up `pid`'s parents reaches `root`. The depth cap stops a loop made by a reused
// process id.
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_child_of_the_game_belongs_to_it_and_a_stranger_does_not() {
        let parents = HashMap::from([(30, 20), (20, 10), (10, 4), (50, 4)]);
        assert!(in_tree(10, 10, &parents));
        assert!(in_tree(30, 10, &parents));
        assert!(!in_tree(50, 10, &parents));
        assert!(!in_tree(99, 10, &parents));
    }

    #[test]
    fn the_launcher_above_the_game_is_not_part_of_it() {
        let parents = HashMap::from([(30, 20), (20, 10), (10, 4)]);
        assert!(!in_tree(4, 10, &parents));
    }

    #[test]
    fn a_parent_loop_from_reused_ids_ends() {
        let parents = HashMap::from([(1, 2), (2, 1)]);
        assert!(!in_tree(1, 10, &parents));
    }
}

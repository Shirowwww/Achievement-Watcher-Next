# Uplay R1 loaders

The four x86/x64 Uplay and UPC R1 loader aliases are stored here as plain DLLs so the integrated
repair does not need to unpack them during normal use. `UplayR1-10-10-2026.7z` is the recovery copy
used when a loose resource has been removed, for example by antivirus software.

- Recovery archive SHA-256: `2b58ac5732ff8acdd52b70afde0001e92a5f4b57f308069069d8023a681ebc43`
- x86 DLL SHA-256: `1059ce7feafd288d1df31280caa4c344dffc76e9147c9f29b216cb0222a38551`
- x64 DLL SHA-256: `0a4098b474911356468696e9fd4a817642e39c82fd39975627ed639c2f84e838`

The DLLs are demde's `UplayR1-10-10-2026` build of Mini_Uplay_API_Emu (cs.rin.ru, Mini_Uplay_API_Emu
thread), x86 SHA-256 `5da6db4c...f822` and x64 `4e92e503...7a5e`, with six exports added by
`tools/uplay/add-r1-exports.js`: `UPLAY_StartPlatform`, `UPLAY_SetLocale`,
`UPLAY_GetInstallationError` and the three `UPLAY_PRESENCE_SetRichPresence*` calls. The loader
Far Cry 4's RELOADED release ships exports all six; Windows refuses a loader missing any function
the game imports. Next to the previous `08-19-2026` build, this one adds the `FriendsPartyInit` ini
key (read with a default of 0, so an ini without it behaves as before) and expands environment
variables in `SavePath` and `AchSavePath`.

The stubs sit in the code section's zero padding and the export table in a new read-only `.edata`
section; every upstream export keeps its ordinal and its code. Keep that layout: appending an
executable section instead got the x86 DLL flagged by Microsoft Defender's machine-learning
heuristic (Wacatac.H!ml). To rebuild, run the tool on each upstream DLL, copy the result to both
aliases and repack the archive with the two upstream `.ini` files.

The aliases are byte-identical within each architecture, exactly like the R2 package. This build
keeps its achievement settings under `[Uplay]` rather than `[Settings]` and writes its saves under
`%APPDATA%\R1 UplayEmu Saves`; everything else about the achievement path matches R2, including the
`AchKeyPrefix` + objective-id key rule.

Confirm redistribution terms before publishing an installer.

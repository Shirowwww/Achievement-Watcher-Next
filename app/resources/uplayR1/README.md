# Uplay R1 loaders

The four x86/x64 Uplay and UPC R1 loader aliases are stored here as plain DLLs so the integrated
repair does not need to unpack them during normal use. `UplayR1-08-19-2026.7z` is the recovery copy
used when a loose resource has been removed, for example by antivirus software.

- Recovery archive SHA-256: `a7cc1c6225d213df367d6e96f80efe0f641105134e624ea83e0d90142831d62e`
- x86 DLL SHA-256: `017f1cbe2a4f43e264e5f8d65594e6c7c337b7527c777f0333a9251f01ecf8a0`
- x64 DLL SHA-256: `8a558dfa333e3c9aa265a0a5c65616747116a47efc447696019bb56facbf7545`

The DLLs are demde's `UplayR1-08-19-2026` build of Mini_Uplay_API_Emu (cs.rin.ru, Mini_Uplay_API_Emu
thread), x86 SHA-256 `912ceb30...4743` and x64 `2baa49dc...0d15`, with six exports added by
`tools/uplay/add-r1-exports.js`: `UPLAY_StartPlatform`, `UPLAY_SetLocale`,
`UPLAY_GetInstallationError` and the three `UPLAY_PRESENCE_SetRichPresence*` calls. The loader
Far Cry 4's RELOADED release ships exports all six; Windows refuses a loader missing any function
the game imports, and Far Cry 4 quit at launch, before the emulator wrote its log.

The stubs sit in the code section's zero padding and the export table in a new read-only `.edata`
section; every upstream export keeps its ordinal and its code. Keep that layout: appending an
executable section instead got the x86 DLL flagged by Microsoft Defender's machine-learning
heuristic (Wacatac.H!ml). To rebuild, run the tool on each upstream DLL, copy the result to both
aliases and repack the archive with the two `.ini` files.

The aliases are byte-identical within each architecture, exactly like the R2 package. This build
keeps its achievement settings under `[Uplay]` rather than `[Settings]` and writes its saves under
`%APPDATA%\R1 UplayEmu Saves`; everything else about the achievement path matches R2, including the
`AchKeyPrefix` + objective-id key rule.

Confirm redistribution terms before publishing an installer.

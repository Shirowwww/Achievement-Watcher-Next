# Ubisoft achievement proxy (Uplay R1/R2)

The native proxy from Mofi's **Ubisoft_Ach_Hub**, MIT licence ([LICENSE](LICENSE)), built and hosted
by AW Next with its author's written permission.

- Upstream: <https://github.com/Mofi317/Ubisoft_Ach_Hub>, commit `5ced52a` (v1.2.0 plus licence
  housekeeping).
- Taken: `native_proxy/uplay_r1_proxy.cpp`, `uplay_r2_proxy.cpp` and their four `.def` files, into
  `src/`. The Python hub, the side-load and dynamic-loader variants and `games_db.json` are not used.
- `test/harness.cpp` and `test/fake_orig.cpp` were written for AW Next to exercise the built DLLs.
- `test/chain.sh <out> <work>` starts a synthetic game whose engine imports the loader, over originals
  that relay to a crack's module or refuse a new name.

## What the proxy does

It takes the name of a game's Uplay loader (`uplay_r1_loader64.dll`, `upc_r2_loader.dll`...); the
original loader is renamed `uplay_r1_orig32.dll`, `uplay_r1_orig64.dll`, `uplay_r2_orig32.dll` or
`uplay_r2_orig64.dll` beside it (the name the `.def` forwarders and the code both use). Every export
is forwarded to that original, so the crack keeps running; the unlock calls are wrapped, and each
accepted unlock is written to `%APPDATA%\GSE Saves\<SteamAppId>\achievements.json` as read from
`uplay_ach_map.ini` beside the DLL (`[Settings]`, `[Map] <objective id> = <api name>`, `[ActionMap]`).
Under Wine or Proton, `%APPDATA%` is the prefix's own.

## Changes made for AW Next

Each is small and meant to go upstream.

1. **An unlock is recorded only when the original loader accepts it.** Upstream recorded it before
   forwarding, so a refused call still showed as unlocked.
   - R2 `UPC_AchievementUnlock` returns a `UPC_Result`: negative values are errors, `0` or a positive
     pending request id mean the call was taken. It is recorded on `>= 0`. The optional callback is
     not wrapped or awaited: Goldberg's R2 emulator returns 0 and never calls it, so waiting for it
     would lose every unlock there.
   - R1 `UPLAY_ACH_EarnAchievement`, `UPLAY_ACH_Write` and `UPLAY_WIN_SetActionsCompleted` return a C
     `bool` (nonzero once the request is accepted); only the low byte is read, since a 1-byte return
     leaves the rest of the register undefined.
   - A missing original (no export to call) records nothing; upstream recorded and returned success.
2. **The debug log stops at 1 MiB** (`kMaxLogBytes`). AW Next also writes `DebugLog=0`, since
   upstream logs by default.
3. **`RawUnmappedIds=1`** in `[Settings]`: an objective missing from `[Map]` is written as its bare
   decimal id instead of `Achievement_<id>`. AW Next maps bare ids when it reads the save
   (`app/parser/uplayR2Live.js`), so an achievement it learns the name of later is not lost.
   Default off, upstream behaviour unchanged.
4. **Exports the defs lacked**, added as forwarders: R1 `UPLAY_GetInstallationError`,
   `UPLAY_PRESENCE_SetRichPresenceLine`, `UPLAY_PRESENCE_SetRichPresencePropertyInt32`,
   `UPLAY_PRESENCE_SetRichPresencePropertyString`, `UPLAY_SetLocale`, `UPLAY_StartPlatform`; R2
   `UPC_CrossBootStatusGet`, `UPC_CrossBootStatusListFree`, `UPC_IsInOfflineMode`,
   `UPC_LaunchAppParamListFree`, `UPC_LaunchAppParamListGet`, `UPC_OverlayBrowserUrlShow`,
   `UPC_ProductAddonTrack`, `UPC_StreamingTextEntryClose`, `UPC_StreamingTextEntryOpen`,
   `UPC_UserAccountCountryGet`. A game importing one of them would not start (RELOADED's Far Cry 4
   loader exports the R1 six). AW Next also refuses a folder whose loader exports anything the
   proxy does not.
5. A licence line at the top of each `.cpp`, line endings normalised to LF.

Left as is: the save is written synchronously on the game's thread, but only at an unlock and for a
file of a few kilobytes. The 32-bit R2 file name mismatch belongs to upstream's Python deployer, which
AW Next does not use; its installer names every variant itself.

## Build and test

`build.sh <out>` builds the four DLLs with MSYS2 MinGW-w64 (`mingw32` for x86, `mingw64` for x64)
and writes `SHA256SUMS`; `test/run.sh <out> <work>` runs the harness against them; `node pack.js
<out>` packs `aw-uplay-proxy.zip`: the four DLLs, `SHA256SUMS`, `LICENSE` and `README.txt`, flat,
stored, in that order and dated 1980-01-01, so the same DLLs always give the same zip. All three run
in `.github/workflows/uplay-proxy.yml` (on demand, and on a push to `dev` touching this folder or
the workflow), which checks that two builds and two zips match byte for byte. The workflow
installs the exact packages of `toolchain.txt`, since another gcc revision gives other bytes; a local
MSYS2 matches the pins only with the same ones. Locally, from Git Bash: `MINGW32_BIN=/c/msys64/mingw32/bin MINGW64_BIN=/c/msys64/mingw64/bin bash build.sh out`, then
`node pack.js out`.

## Publishing

The zip is attached to every stable app release, like the plugins, never to a release of its own
(`docs/RELEASE_WORKFLOW.md`, "Ubisoft achievement proxy").

1. Run the **Uplay proxy build** workflow on the release commit. It fails unless its `SHA256SUMS`
   equals the four pins in `app/parser/uplayProxy.js` (`check-pins.js`).
2. Attach only `aw-uplay-proxy.zip` from its `uplay-proxy` artifact to the app release.
3. `PROXY_ZIP_URL` names one fixed tag (`.../releases/download/v3.13.2/aw-uplay-proxy.zip`), never
   `releases/latest`, so an installed copy always finds the exact bytes it pins. When the proxy
   source changes, rebuild, set `PROXY_SHA256` to the new `SHA256SUMS` and `PROXY_ZIP_URL` to the
   release that first ships them; otherwise keep both and keep attaching the zip. The pins are per
   DLL, not on the zip. AW Next refuses the whole download when a DLL is missing, differs from its
   pin, or the zip holds an entry with a path.

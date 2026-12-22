# Where these files come from

AW Next scores the saves of Switch games played on a PC emulator with the achievement lists of
TrophyNX, using TrophyNX's own rule engine so a list unlocks the same achievements as on a console.

- Source: <https://github.com/Imp3r1us/TrophyNX>, commit `cbba6a6abc25c863d4f41c4b04c31b3250646e6f`
  (20 December 2026, app version 0.40.0). Licence: GPL-2.0-or-later (the repository's `LICENSE`).
- `engine.js`: `tools/savelab/engine.js`, the Save Lab's rule engine.
- `formats.js`: `tools/savelab/formats.js`, the save formats the engine reads.

The lists themselves are not copied: `app/parser/switchEmuLists.js` downloads them from the
repository's `builds` branch and keeps a checked copy.

## What changed on the way

- Each file starts with one comment line naming its source, commit and licence.
- Line endings are LF, and em and en dashes (in comments and messages only) are plain hyphens.
- `parseMemAddress`'s pattern accepts the same addresses without the exponential backtracking a crafted
  list could trigger.
- Nothing else: the code is upstream's, so lint skips this folder (`.oxlintrc.json`).

## Updating

`node tools/sync-trophynx-engine.js <TrophyNX checkout>` copies both files from the checked-out
commit with the changes above. Write the new commit and app version here, then check that
`MIN_APP` in `app/parser/switchEmuLists.js` matches that version: a list asking a newer app is
skipped until the next copy.

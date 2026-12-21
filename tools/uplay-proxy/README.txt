Ubisoft achievement proxy for Achievement Watcher Next
=======================================================

Four builds of the Uplay R1/R2 achievement proxy from Mofi's Ubisoft_Ach_Hub
(https://github.com/Mofi317/Ubisoft_Ach_Hub, MIT licence, see LICENSE), built and
hosted by AW Next with its author's permission:

  uplay_r1_proxy32.dll  uplay_r1_proxy64.dll  uplay_r2_proxy32.dll  uplay_r2_proxy64.dll

SHA256SUMS lists their hashes; AW Next checks each DLL against its own pinned copy
of them before it uses one, and sets the proxy up per game from Game Health.

Changes from upstream commit 5ced52a, each explained in tools/uplay-proxy/SOURCES.md
in the AW Next repository (https://github.com/Shirowwww/Achievement-Watcher-Next):

  1. An unlock is recorded only when the original Uplay loader accepts it.
  2. The debug log stops at 1 MiB.
  3. RawUnmappedIds=1 writes an unmapped objective as its bare id.
  4. Exports the .def files lacked are forwarded (6 for R1, 10 for R2).
  5. A licence line in each source file, LF line endings.

// Stands in for the game's original loader behind the proxy: records every call and returns sentinel
// values. Objective 9 is refused, so the harness can check a refused unlock is never recorded.
#include <windows.h>
#include <cstdarg>
#include <cstdio>
#include <cstring>
static char g_log[8192];
static void Rec(const char* fmt, ...) {
    char line[512];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(line, sizeof line, fmt, ap);
    va_end(ap);
    strncat(g_log, line, sizeof g_log - strlen(g_log) - 2);
    strcat(g_log, "\n");
}
static const unsigned kRefusedId = 9;
#define EXP extern "C" __declspec(dllexport)
EXP const char* __cdecl FAKE_GetLog() { return g_log; }
#ifdef FAKE_R2
EXP int __cdecl UPC_Init(unsigned int v, int pid) { Rec("FAKE UPC_Init(version=%u, productId=%d) -> 0x51", v, pid); return 0x51; }
EXP int __cdecl UPC_Uninit() { Rec("FAKE UPC_Uninit() -> 0x52"); return 0x52; }
EXP int __cdecl UPC_AchievementUnlock(void* ctx, unsigned int id, void* cb, void* cbd) {
    int res = id == kRefusedId ? -1 : static_cast<int>(0x500 + id);
    Rec("FAKE UPC_AchievementUnlock(ctx=%p, id=%u, cb=%p, cbData=%p) -> %d", ctx, id, cb, cbd, res);
    return res;
}
EXP int __cdecl UPC_AchievementListGet(void* ctx, void* a, unsigned int b, void* c, void* d, void* e) {
    Rec("FAKE UPC_AchievementListGet(ctx=%p, filter=%u) [forwarded] -> 0x53", ctx, b);
    (void)a; (void)c; (void)d; (void)e;
    return 0x53;
}
#else
EXP int __cdecl UPLAY_Init() { Rec("FAKE UPLAY_Init() -> 0x11"); return 0x11; }
EXP int __cdecl UPLAY_Quit() { Rec("FAKE UPLAY_Quit() -> 0x12"); return 0x12; }
EXP int __cdecl UPLAY_ACH_EarnAchievement(unsigned int id, void* ov) {
    int res = id == kRefusedId ? 0 : static_cast<int>(0x100 + id);
    Rec("FAKE UPLAY_ACH_EarnAchievement(id=%u, overlapped=%p) -> 0x%x", id, ov, res);
    return res;
}
EXP int __cdecl UPLAY_ACH_Write(unsigned int id) { Rec("FAKE UPLAY_ACH_Write(id=%u) -> 0x%x", id, 0x200 + id); return 0x200 + id; }
EXP int __cdecl UPLAY_WIN_SetActionsCompleted(const char** ids, unsigned int n, void* ov) {
    Rec("FAKE UPLAY_WIN_SetActionsCompleted(n=%u, first=%s, overlapped=%p) -> 0x13", n, n ? ids[0] : "-", ov);
    return 0x13;
}
EXP int __cdecl UPLAY_ACH_GetAchievements(unsigned int filter, const char* acc, void** list, void* ov) {
    Rec("FAKE UPLAY_ACH_GetAchievements(filter=%u) [forwarded] -> 0x14", filter);
    (void)acc; (void)list; (void)ov;
    return 0x14;
}
#endif
BOOL APIENTRY DllMain(HMODULE, DWORD, LPVOID) { return TRUE; }

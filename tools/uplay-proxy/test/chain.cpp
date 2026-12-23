// A synthetic game whose engine DLL imports the Uplay loader, as Far Cry 4's FC64.dll does, over an
// original that behaves like a crack. One file, four roles: CORE, SHIM, ENGINE, or the program.
#include <windows.h>
#include <cstdio>
#include <cstring>

#ifdef _WIN64
#define BITS "64"
#else
#define BITS ""
#endif

#if defined(ROLE_CORE)
// The crack's own module: what the engine expects to be ready before its own code runs.
#define EXP extern "C" __declspec(dllexport)
EXP int __cdecl WRAPPED_NAME() { return 0x11; }
EXP int __cdecl FORWARDED_NAME() { return 0x14; }
BOOL APIENTRY DllMain(HMODULE self, DWORD reason, LPVOID) {
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
#ifdef REFUSE_RENAME
    char path[MAX_PATH] = {0};
    GetModuleFileNameA(self, path, MAX_PATH - 1);
    const char* name = strrchr(path, '\\');
    if (!name || _stricmp(name + 1, LOADER_NAME) != 0) return FALSE;
#else
    (void)self;
#endif
    SetEnvironmentVariableA("AW_CHAIN_CORE", "ready");
    return TRUE;
}

#elif defined(ROLE_SHIM)
// RELOADED's relay: every export forwards to the core (shim.def), DllMain only loads it.
BOOL APIENTRY DllMain(HMODULE, DWORD reason, LPVOID) {
    return reason != DLL_PROCESS_ATTACH || LoadLibraryA("fake_core.dll") != nullptr;
}

#elif defined(ROLE_ENGINE)
extern "C" __declspec(dllimport) int __cdecl WRAPPED_NAME();
#ifndef WRAPPED_ONLY
extern "C" __declspec(dllimport) int __cdecl FORWARDED_NAME();
#endif
static bool g_coreFirst = false;
extern "C" __declspec(dllexport) int __cdecl RunGame() {
    int failures = 0;
    if (!g_coreFirst) { printf("  crack module not ready when the engine started\n"); ++failures; }
    if (WRAPPED_NAME() != 0x11) { printf("  wrapped call lost its return value\n"); ++failures; }
#ifndef WRAPPED_ONLY
    if (FORWARDED_NAME() != 0x14) { printf("  forwarded call lost its return value\n"); ++failures; }
#endif
    return failures;
}
BOOL APIENTRY DllMain(HMODULE, DWORD reason, LPVOID) {
    char value[16];
    if (reason == DLL_PROCESS_ATTACH) g_coreFirst = GetEnvironmentVariableA("AW_CHAIN_CORE", value, sizeof value) > 0;
    return TRUE;
}

#else
// Loads the engine by hand so a refused load is an error code here, never a Windows dialog.
int main() {
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOOPENFILEERRORBOX);
    HMODULE engine = LoadLibraryA("engine.dll");
    if (!engine) { printf("  engine.dll did not load (err=%lu)\n", GetLastError()); return 100; }
    return reinterpret_cast<int(__cdecl*)()>(reinterpret_cast<void*>(GetProcAddress(engine, "RunGame")))();
}
#endif

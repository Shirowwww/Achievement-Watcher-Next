// Loads a built proxy the way a game would, redirects its SHGetFolderPathW to a scratch folder (IAT
// patch, so the real %APPDATA% is never touched), calls the intercepted exports and one forwarded
// export, and checks return values, forwarding, the refused unlock and the JSON file.
#include <windows.h>
#include <shlobj.h>
#include <cstdio>
#include <string>
#include <fstream>
#include <sstream>
static std::wstring g_roaming, g_docs;
static int g_fails = 0, g_stubHits = 0;
#define CHECK(cond, ...) do { printf((cond) ? "PASS " : "FAIL "); printf(__VA_ARGS__); printf("\n"); if (!(cond)) ++g_fails; } while (0)

static HRESULT WINAPI StubSHGetFolderPathW(HWND, int csidl, HANDLE, DWORD, LPWSTR out) {
    ++g_stubHits;
    const std::wstring& p = ((csidl & 0xff) == CSIDL_APPDATA) ? g_roaming : g_docs;
    wcsncpy(out, p.c_str(), MAX_PATH - 1);
    return S_OK;
}

static int PatchIat(HMODULE mod) {
    auto base = reinterpret_cast<BYTE*>(mod);
    auto nt = reinterpret_cast<IMAGE_NT_HEADERS*>(base + reinterpret_cast<IMAGE_DOS_HEADER*>(base)->e_lfanew);
    auto& dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    FARPROC real = GetProcAddress(GetModuleHandleW(L"shell32.dll"), "SHGetFolderPathW");
    int patched = 0;
    for (auto d = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(base + dir.VirtualAddress); d->Name; ++d) {
        for (auto t = reinterpret_cast<IMAGE_THUNK_DATA*>(base + d->FirstThunk); t->u1.Function; ++t) {
            if (reinterpret_cast<FARPROC>(t->u1.Function) != real) continue;
            DWORD old; VirtualProtect(&t->u1.Function, sizeof(void*), PAGE_READWRITE, &old);
            t->u1.Function = reinterpret_cast<ULONG_PTR>(&StubSHGetFolderPathW);
            VirtualProtect(&t->u1.Function, sizeof(void*), old, &old);
            ++patched;
        }
    }
    return patched;
}

static std::string Slurp(const std::wstring& p) {
    std::ifstream f(p.c_str(), std::ios::binary); std::stringstream ss; ss << f.rdbuf(); return ss.str();
}
static bool Exists(const std::wstring& p) { return GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES; }
template <class F> static F Proc(HMODULE m, const char* n) { return reinterpret_cast<F>(reinterpret_cast<void*>(GetProcAddress(m, n))); }
static bool InModule(void* p, HMODULE m) { HMODULE h = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)p, &h); return h == m; }

#ifdef _WIN64
#define SFX L"64"
#else
#define SFX L""
#endif
#ifdef HARNESS_R2
static const wchar_t* kLoader = L"uplay_r2_loader" SFX L".dll";
static const wchar_t* kOrig = sizeof(void*) == 8 ? L"uplay_r2_orig64.dll" : L"uplay_r2_orig32.dll";
#else
static const wchar_t* kLoader = L"uplay_r1_loader" SFX L".dll";
static const wchar_t* kOrig = sizeof(void*) == 8 ? L"uplay_r1_orig64.dll" : L"uplay_r1_orig32.dll";
#endif
static const unsigned kRefusedId = 9;

int wmain(int argc, wchar_t** argv) {
    if (argc < 5) { printf("usage: harness <gameDir> <scratchRoaming> <scratchPublicDocs> <steamAppId> [loaderName]\n"); return 2; }
    std::wstring game = argv[1]; g_roaming = argv[2]; g_docs = argv[3];
    const wchar_t* appid = argv[4];
    if (argc > 5) kLoader = argv[5];
    wchar_t realAppData[MAX_PATH] = {0};
    SHGetFolderPathW(nullptr, CSIDL_APPDATA, nullptr, 0, realAppData);
    std::wstring realGse = std::wstring(realAppData) + L"\\GSE Saves\\" + appid + L"\\achievements.json";
    std::string realBefore = Exists(realGse) ? Slurp(realGse) : std::string("(absent)");
    printf("arch=%s loader=%ls orig=%ls\n", sizeof(void*) == 8 ? "x64" : "x86", kLoader, kOrig);

    HMODULE proxy = LoadLibraryW((game + L"\\" + kLoader).c_str());
    CHECK(proxy != nullptr, "LoadLibrary proxy (err=%lu)", GetLastError());
    if (!proxy) return 1;
    int patched = PatchIat(proxy);
    CHECK(patched >= 1, "IAT redirect of SHGetFolderPathW in proxy (%d slot)", patched);
    Sleep(400); // let the proxy's post-loader reclaim thread finish
    auto bridge = Proc<int(__cdecl*)()>(proxy, "UPLAY_PROXY_IsUniversalBridge");
    CHECK(bridge && bridge() == 1, "UPLAY_PROXY_IsUniversalBridge() == 1");
    CHECK(GetModuleHandleW(kOrig) == nullptr, "original loader NOT loaded before first UPLAY call (lazy)");

#ifdef HARNESS_R2
    int r = Proc<int(__cdecl*)(unsigned, int)>(proxy, "UPC_Init")(10, 1234);
    HMODULE orig = GetModuleHandleW(kOrig);
    CHECK(orig != nullptr, "original loader loaded by proxy on UPC_Init");
    CHECK(r == 0x51, "UPC_Init return passed through: 0x%x", r);
    auto unlock = Proc<int(__cdecl*)(void*, unsigned, void*, void*)>(proxy, "UPC_AchievementUnlock");
    void* ctx = (void*)0xC0FFEE; void* cb = (void*)0xCA11; void* cbd = (void*)0xDA7A;
    unsigned ids[] = {1, 2, 1, 7, kRefusedId};
    for (unsigned id : ids) { r = unlock(ctx, id, cb, cbd); int want = id == kRefusedId ? -1 : (int)(0x500 + id); CHECK(r == want, "UPC_AchievementUnlock(%u) return passed through: %d", id, r); }
    auto listGet = Proc<int(__cdecl*)(void*, void*, unsigned, void*, void*, void*)>(proxy, "UPC_AchievementListGet");
    CHECK(listGet && InModule((void*)listGet, orig), "forwarded export UPC_AchievementListGet resolves into the original module");
    if (listGet) { r = listGet(ctx, nullptr, 3, nullptr, nullptr, nullptr); CHECK(r == 0x53, "forwarded UPC_AchievementListGet return 0x%x", r); }
    r = Proc<int(__cdecl*)()>(proxy, "UPC_Uninit")();
    CHECK(r == 0x52, "UPC_Uninit return passed through: 0x%x", r);
#else
    int r = Proc<int(__cdecl*)()>(proxy, "UPLAY_Init")();
    HMODULE orig = GetModuleHandleW(kOrig);
    CHECK(orig != nullptr, "original loader loaded by proxy on UPLAY_Init");
    CHECK(r == 0x11, "UPLAY_Init return passed through: 0x%x", r);
    auto earn = Proc<int(__cdecl*)(unsigned, void*)>(proxy, "UPLAY_ACH_EarnAchievement");
    char overlapped[32] = {0};
    unsigned ids[] = {1, 2, 1, 7, kRefusedId};
    for (unsigned id : ids) { r = earn(id, overlapped); int want = id == kRefusedId ? 0 : (int)(0x100 + id); CHECK(r == want, "UPLAY_ACH_EarnAchievement(%u) return passed through: 0x%x", id, r); }
    r = Proc<int(__cdecl*)(unsigned)>(proxy, "UPLAY_ACH_Write")(3);
    CHECK(r == 0x203, "UPLAY_ACH_Write(3) return passed through: 0x%x", r);
    const char* acts[] = {"ACT_BOSS"};
    r = Proc<int(__cdecl*)(const char**, unsigned, void*)>(proxy, "UPLAY_WIN_SetActionsCompleted")(acts, 1, overlapped);
    CHECK(r == 0x13, "UPLAY_WIN_SetActionsCompleted return passed through: 0x%x", r);
    auto getAch = Proc<int(__cdecl*)(unsigned, const char*, void**, void*)>(proxy, "UPLAY_ACH_GetAchievements");
    CHECK(getAch && InModule((void*)getAch, orig), "forwarded export UPLAY_ACH_GetAchievements resolves into the original module");
    if (getAch) { r = getAch(0, nullptr, nullptr, nullptr); CHECK(r == 0x14, "forwarded UPLAY_ACH_GetAchievements return 0x%x", r); }
    r = Proc<int(__cdecl*)()>(proxy, "UPLAY_Quit")();
    CHECK(r == 0x12, "UPLAY_Quit return passed through: 0x%x", r);
#endif
    if (orig) printf("--- calls seen by the fake original loader ---\n%s", Proc<const char*(__cdecl*)()>(orig, "FAKE_GetLog")());
    std::wstring json = g_roaming + L"\\GSE Saves\\" + appid + L"\\achievements.json";
    CHECK(Exists(json), "file written: %ls", json.c_str());
    std::string body = Slurp(json);
    printf("--- achievements.json ---\n%s", body.c_str());
    CHECK(body.find("\"9\"") == std::string::npos && body.find("_9\"") == std::string::npos, "refused objective %u not recorded", kRefusedId);
    CHECK(!Exists(json + L".tmp"), "no leftover .tmp");
    CHECK(g_stubHits > 0, "proxy asked SHGetFolderPathW for AppData (%d calls, all redirected)", g_stubHits);
    CHECK((Exists(realGse) ? Slurp(realGse) : std::string("(absent)")) == realBefore, "real %%APPDATA%%\\GSE Saves\\%ls untouched", appid);
    printf("RESULT: %d failure(s)\n", g_fails);
    return g_fails ? 1 : 0;
}

// SPDX-License-Identifier: MIT. Copyright (c) 2026 Mofi317, see ../LICENSE; AW Next changes listed in ../SOURCES.md.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <atomic>
#include <climits>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <fstream>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>

#ifdef _WIN64
static const char* kArchName = "x64";
static const char* kDefaultOrigDll = "uplay_r1_orig64.dll";
static const wchar_t* kDefaultOrigDllW = L"uplay_r1_orig64.dll";
#else
static const char* kArchName = "x86";
static const char* kDefaultOrigDll = "uplay_r1_orig32.dll";
static const wchar_t* kDefaultOrigDllW = L"uplay_r1_orig32.dll";
#endif

typedef int(__cdecl* FnVoidInt)(void);
typedef int(__cdecl* FnEarnAchievement)(unsigned int, void*);
typedef int(__cdecl* FnAchWrite)(unsigned int);
typedef int(__cdecl* FnSetActionsCompleted)(const char**, unsigned int, void*);

static HMODULE g_hSelf = nullptr;
static uintptr_t g_selfBase = 0;
static uintptr_t g_selfEnd = 0;
static HMODULE g_hOrig = nullptr;
static std::mutex g_mtx;
static std::wstring g_dllDirW;
static std::string g_dllNameUtf8;
static std::string g_steamAppId;
static std::string g_keyPrefix;
static std::wstring g_customJsonDirW;
static int g_idOffset = 0;
static bool g_writeGSE = true;
static bool g_writeGoldberg = false;
static bool g_writeCodex = false;
static bool g_enableLog = true;
static bool g_rawUnmappedIds = false;
static const LONGLONG kMaxLogBytes = 1024 * 1024;
static bool g_earlyLogReady = false;
static bool g_initialized = false;
static std::map<long long, std::string> g_achMap;
static std::map<std::string, std::string> g_actionMap;

// Reclaimed external in-memory detour targets (e.g., side-loaded binkw64.dll -> codex.dll)
static std::atomic<FnVoidInt> g_extInit{nullptr};
static std::atomic<FnVoidInt> g_extQuit{nullptr};
static std::atomic<FnEarnAchievement> g_extEarnAchievement{nullptr};
static std::atomic<FnAchWrite> g_extAchWrite{nullptr};
static std::atomic<FnSetActionsCompleted> g_extSetActionsCompleted{nullptr};
static std::vector<std::string> g_earlyNotes;
static int g_totalReclaimedCount = 0;
static HANDLE g_stopReclaimEvent = nullptr;

// N1: Per-thread RAII re-entrancy guard preventing infinite recursion when an external detour re-enters exports
static thread_local int g_tlsReentryDepth = 0;

struct ScopedReentryGuard {
    ScopedReentryGuard() noexcept {
        ++g_tlsReentryDepth;
    }
    ~ScopedReentryGuard() noexcept {
        --g_tlsReentryDepth;
    }
    ScopedReentryGuard(const ScopedReentryGuard&) = delete;
    ScopedReentryGuard& operator=(const ScopedReentryGuard&) = delete;
};

// Unified side-loaded detour & companion host DLL list matching core/pe_detector.py
static const wchar_t* const kKnownDetourAndHostModules[] = {
    L"codex.dll",
    L"codex64.dll",
    L"3dmgame.dll",
    L"ali213.dll",
    L"binkw64.dll",
    L"binkw32.dll",
    L"bink2w64.dll",
    L"bink2w32.dll",
    L"dbghelp.dll",
    L"dbghelp64.dll",
    L"winmm.dll",
    L"version.dll",
    L"dinput8.dll",
    L"dsound.dll",
    L"dxgi.dll",
    L"xinput1_3.dll",
};

static std::string WideToUtf8(const std::wstring& w) {
    if (w.empty()) return "";
    int needed = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return "";
    std::string out(static_cast<size_t>(needed), '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), &out[0], needed, nullptr, nullptr);
    return out;
}

static std::wstring Utf8ToWide(const std::string& s) {
    if (s.empty()) return L"";
    int needed = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), nullptr, 0);
    if (needed <= 0) {
        needed = MultiByteToWideChar(CP_ACP, 0, s.c_str(), static_cast<int>(s.size()), nullptr, 0);
        if (needed <= 0) return L"";
        std::wstring out(static_cast<size_t>(needed), L'\0');
        MultiByteToWideChar(CP_ACP, 0, s.c_str(), static_cast<int>(s.size()), &out[0], needed);
        return out;
    }
    std::wstring out(static_cast<size_t>(needed), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), &out[0], needed);
    return out;
}

static void StripUtf8Bom(std::string& s) {
    if (s.size() >= 3 &&
        static_cast<unsigned char>(s[0]) == 0xEF &&
        static_cast<unsigned char>(s[1]) == 0xBB &&
        static_cast<unsigned char>(s[2]) == 0xBF) {
        s.erase(0, 3);
    }
}

static std::string Trim(const std::string& s) {
    size_t start = s.find_first_not_of(" \t\r\n");
    if (start == std::string::npos) return "";
    size_t end = s.find_last_not_of(" \t\r\n");
    return s.substr(start, end - start + 1);
}

static void EnsureDirectoriesW(const std::wstring& path) {
    for (size_t i = 0; i < path.size(); ++i) {
        if (path[i] == L'\\' || path[i] == L'/') {
            if (i > 2) {
                std::wstring sub = path.substr(0, i);
                CreateDirectoryW(sub.c_str(), nullptr);
            }
        }
    }
    CreateDirectoryW(path.c_str(), nullptr);
}

// Raw Win32 atomic append logger (zero CRT locale locks, safe sharing with Achievement Watcher / Hub UI)
static void WriteLog(const std::string& msg) {
    if (!g_enableLog || g_dllDirW.empty()) return;
    std::wstring logPath = g_dllDirW + L"\\uplay_ach_debug.log";
    HANDLE hFile = CreateFileW(
        logPath.c_str(),
        FILE_APPEND_DATA,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        nullptr
    );
    if (hFile == INVALID_HANDLE_VALUE) return;
    // AW Next: the log stops growing at kMaxLogBytes instead of filling the game folder.
    LARGE_INTEGER size{};
    if (GetFileSizeEx(hFile, &size) && size.QuadPart >= kMaxLogBytes) {
        CloseHandle(hFile);
        return;
    }

    SYSTEMTIME st{};
    GetLocalTime(&st);
    char tsBuf[64] = {0};
    std::snprintf(
        tsBuf,
        sizeof(tsBuf),
        "[%04u-%02u-%02u %02u:%02u:%02u][%s] ",
        static_cast<unsigned>(st.wYear),
        static_cast<unsigned>(st.wMonth),
        static_cast<unsigned>(st.wDay),
        static_cast<unsigned>(st.wHour),
        static_cast<unsigned>(st.wMinute),
        static_cast<unsigned>(st.wSecond),
        kArchName
    );
    std::string line = std::string(tsBuf) + msg + "\r\n";
    DWORD written = 0;
    WriteFile(hFile, line.data(), static_cast<DWORD>(line.size()), &written, nullptr);
    CloseHandle(hFile);
}

static void RecordDiagnosticNoteLocked(const std::string& note) {
    if (g_earlyLogReady || g_initialized) {
        WriteLog(note);
    } else {
        g_earlyNotes.push_back(note);
    }
}

static bool ParseBool(const std::string& val) {
    return (val == "1" || val == "true" || val == "True" || val == "TRUE");
}

static void LoadConfig() {
    std::wstring cfgPath = g_dllDirW + L"\\uplay_ach_map.ini";
    std::ifstream f(cfgPath.c_str());
    if (!f.is_open()) {
        cfgPath = g_dllDirW + L"\\fc3_ach_map.ini";
        f.open(cfgPath.c_str());
        if (!f.is_open()) return;
    }

    std::string line, section;
    bool firstLine = true;
    while (std::getline(f, line)) {
        if (firstLine) {
            firstLine = false;
            StripUtf8Bom(line);
        }
        line = Trim(line);
        if (line.empty() || line[0] == ';' || line[0] == '#') continue;
        if (line.front() == '[' && line.back() == ']') {
            section = Trim(line.substr(1, line.size() - 2));
            continue;
        }
        size_t eq = line.find('=');
        if (eq == std::string::npos) continue;
        std::string key = Trim(line.substr(0, eq));
        std::string val = Trim(line.substr(eq + 1));

        if (section == "Settings") {
            if (key == "SteamAppId" && !val.empty()) g_steamAppId = val;
            else if (key == "KeyPrefix") g_keyPrefix = val;
            else if (key == "WriteGSE") g_writeGSE = ParseBool(val);
            else if (key == "WriteGoldberg") g_writeGoldberg = ParseBool(val);
            else if (key == "WriteCodex") g_writeCodex = ParseBool(val);
            else if (key == "CustomJsonDir") g_customJsonDirW = Utf8ToWide(val);
            else if (key == "DebugLog") g_enableLog = ParseBool(val);
            else if (key == "RawUnmappedIds") g_rawUnmappedIds = ParseBool(val);
            else if (key == "IdOffset") {
                try { g_idOffset = std::stoi(val); } catch (...) {}
            }
        } else if (section == "Map" || section == "Achievements") {
            try {
                long long id = std::stoll(key);
                if (!val.empty()) g_achMap[id] = val;
            } catch (...) {}
        } else if (section == "ActionMap") {
            if (!key.empty() && !val.empty()) {
                g_actionMap[key] = val;
            }
        }
    }
}

static void InitSelfBounds(HMODULE hMod) {
    g_selfBase = reinterpret_cast<uintptr_t>(hMod);
    g_selfEnd = 0;
    if (!g_selfBase) return;
    const auto* dos = reinterpret_cast<const IMAGE_DOS_HEADER*>(g_selfBase);
    if (dos->e_magic == IMAGE_DOS_SIGNATURE) {
        const auto* nt = reinterpret_cast<const IMAGE_NT_HEADERS*>(g_selfBase + dos->e_lfanew);
        if (nt->Signature == IMAGE_NT_SIGNATURE) {
            g_selfEnd = g_selfBase + nt->OptionalHeader.SizeOfImage;
        }
    }
}

static bool IsReadableMemory(uintptr_t addr, size_t len) {
    if (addr < 0x10000) return false;
    MEMORY_BASIC_INFORMATION mbi{};
    if (VirtualQuery(reinterpret_cast<LPCVOID>(addr), &mbi, sizeof(mbi)) == 0) return false;
    if (mbi.State != MEM_COMMIT) return false;
    const DWORD badProt = PAGE_NOACCESS | PAGE_GUARD;
    if ((mbi.Protect & badProt) != 0) return false;
    uintptr_t regionEnd = reinterpret_cast<uintptr_t>(mbi.BaseAddress) + mbi.RegionSize;
    return (addr + len) <= regionEnd;
}

static bool IsInsideSelf(uintptr_t addr) {
    return (g_selfBase != 0 && g_selfEnd > g_selfBase && addr >= g_selfBase && addr < g_selfEnd);
}

static uintptr_t ResolveRelayTarget(uintptr_t addr) {
    if (!IsReadableMemory(addr, 14)) return addr;
    const uint8_t* t = reinterpret_cast<const uint8_t*>(addr);
    if (t[0] == 0xFF && t[1] == 0x25) {
#ifdef _WIN64
        int32_t disp = 0;
        std::memcpy(&disp, t + 2, sizeof(disp));
        uintptr_t slot = static_cast<uintptr_t>(static_cast<intptr_t>(addr + 6) + disp);
#else
        uint32_t slot32 = 0;
        std::memcpy(&slot32, t + 2, sizeof(slot32));
        uintptr_t slot = static_cast<uintptr_t>(slot32);
#endif
        if (IsReadableMemory(slot, sizeof(uintptr_t))) {
            uintptr_t finalAddr = 0;
            std::memcpy(&finalAddr, reinterpret_cast<const void*>(slot), sizeof(finalAddr));
            if (finalAddr >= 0x10000) return finalAddr;
        }
    }
#ifdef _WIN64
    if (t[0] == 0x48 && t[1] == 0xB8 && t[10] == 0xFF && t[11] == 0xE0) {
        uint64_t imm = 0;
        std::memcpy(&imm, t + 2, sizeof(imm));
        if (imm >= 0x10000) return static_cast<uintptr_t>(imm);
    }
#endif
    return addr;
}

static uintptr_t DetectExternalDetourTarget(const void* exportFn) {
    if (!exportFn || !g_selfBase || g_selfEnd <= g_selfBase) return 0;
    uintptr_t pAddr = reinterpret_cast<uintptr_t>(exportFn);
    if (!IsReadableMemory(pAddr, 14)) return 0;
    const uint8_t* p = reinterpret_cast<const uint8_t*>(pAddr);

    uintptr_t candidate = 0;
    if (p[0] == 0xE9) {
        int32_t rel = 0;
        std::memcpy(&rel, p + 1, sizeof(rel));
        uintptr_t jmpTarget = static_cast<uintptr_t>(static_cast<intptr_t>(pAddr + 5) + rel);
        if (IsInsideSelf(jmpTarget)) {
            return 0;
        }
        candidate = ResolveRelayTarget(jmpTarget);
    } else if (p[0] == 0xFF && p[1] == 0x25) {
        uintptr_t jmpTarget = ResolveRelayTarget(pAddr);
        if (jmpTarget != pAddr && !IsInsideSelf(jmpTarget)) {
            candidate = jmpTarget;
        }
    }
#ifdef _WIN64
    else if (p[0] == 0x48 && p[1] == 0xB8 && p[10] == 0xFF && p[11] == 0xE0) {
        uint64_t imm = 0;
        std::memcpy(&imm, p + 2, sizeof(imm));
        if (imm >= 0x10000 && !IsInsideSelf(static_cast<uintptr_t>(imm))) {
            candidate = static_cast<uintptr_t>(imm);
        }
    }
#else
    else if (p[0] == 0x68 && p[5] == 0xC3) {
        uint32_t imm = 0;
        std::memcpy(&imm, p + 1, sizeof(imm));
        if (imm >= 0x10000 && !IsInsideSelf(static_cast<uintptr_t>(imm))) {
            candidate = static_cast<uintptr_t>(imm);
        }
    }
#endif

    if (candidate >= 0x10000 && !IsInsideSelf(candidate)) {
        return candidate;
    }
    return 0;
}

static std::string FormatHexPtr(uintptr_t addr) {
    std::ostringstream oss;
    oss << "0x" << std::hex << addr;
    return oss.str();
}

// N4: Atomic 8-byte patch preserving trailing 3 bytes via InterlockedCompareExchange64 + verified VirtualProtect restore
static bool PatchExportToInternal(void* exportFn, const void* internalFn, std::string* outWarn) {
    uintptr_t src = reinterpret_cast<uintptr_t>(exportFn);
    uintptr_t dst = reinterpret_cast<uintptr_t>(internalFn);
    intptr_t delta = static_cast<intptr_t>(dst) - static_cast<intptr_t>(src + 5);
    if (delta < INT32_MIN || delta > INT32_MAX) return false;

    DWORD oldProt = 0;
    if (!VirtualProtect(exportFn, 8, PAGE_EXECUTE_READWRITE, &oldProt)) {
        if (outWarn) {
            *outWarn = "VirtualProtect(RWX) failed on export patch (err=" + std::to_string(GetLastError()) + ")";
        }
        return false;
    }

    uint8_t patch5[5];
    patch5[0] = 0xE9;
    int32_t rel32 = static_cast<int32_t>(delta);
    std::memcpy(patch5 + 1, &rel32, sizeof(rel32));

    auto* target64 = reinterpret_cast<volatile LONGLONG*>(exportFn);
    bool patched = false;
    for (int attempt = 0; attempt < 8; ++attempt) {
        LONGLONG expected = InterlockedCompareExchange64(target64, 0, 0);
        LONGLONG desired = expected;
        std::memcpy(&desired, patch5, sizeof(patch5)); // Replace bytes [0..4], preserve bytes [5..7]
        if (InterlockedCompareExchange64(target64, desired, expected) == expected) {
            patched = true;
            break;
        }
    }

    if (patched) {
        FlushInstructionCache(GetCurrentProcess(), exportFn, 8);
    }

    DWORD restoredProt = 0;
    if (!VirtualProtect(exportFn, 8, oldProt, &restoredProt)) {
        if (outWarn) {
            *outWarn = "VirtualProtect(restore) failed after export patch (err=" + std::to_string(GetLastError()) + ")";
        }
    }
    return patched;
}

static std::string DetectMappedCompanionModulesSummary() {
    std::string found;
    for (const wchar_t* mod : kKnownDetourAndHostModules) {
        if (GetModuleHandleW(mod) != nullptr) {
            if (!found.empty()) found += ",";
            found += WideToUtf8(mod);
        }
    }
    return found.empty() ? "none" : found;
}

// Lightweight early Win32 logger initialization (never calls LoadLibraryW or touches orig DLL!)
static void InitEarlyLoggerLocked() {
    if (g_earlyLogReady) return;
    g_earlyLogReady = true;

    std::vector<wchar_t> pathBuf(4096, L'\0');
    DWORD n = GetModuleFileNameW(g_hSelf, &pathBuf[0], static_cast<DWORD>(pathBuf.size() - 1));
    std::wstring fullPath(n > 0 ? std::wstring(&pathBuf[0], n) : L"");
    size_t slash = fullPath.find_last_of(L"\\/");
    if (slash != std::wstring::npos) {
        g_dllDirW = fullPath.substr(0, slash);
        g_dllNameUtf8 = WideToUtf8(fullPath.substr(slash + 1));
    } else {
        g_dllNameUtf8 = WideToUtf8(fullPath);
    }

    LoadConfig();

    WriteLog("DLL loaded: Self=" + g_dllNameUtf8 +
             " | Base=" + FormatHexPtr(g_selfBase) +
             " | Orig=" + std::string(kDefaultOrigDll) + " (LAZY)" +
             " | SteamAppId=" + (g_steamAppId.empty() ? "(not set)" : g_steamAppId) +
             " | WriteGSE=" + (g_writeGSE ? "1" : "0") +
             " | WriteGoldberg=" + (g_writeGoldberg ? "1" : "0") +
             " | MapEntries=" + std::to_string(g_achMap.size()) +
             " | IdOffset=" + std::to_string(g_idOffset) +
             " | CompanionModules=" + DetectMappedCompanionModulesSummary());

    for (const auto& note : g_earlyNotes) {
        WriteLog(note);
    }
    g_earlyNotes.clear();
}

// Lazy original-loader initialization (called ONLY on the game's thread upon UPLAY_* API invocation)
static void InitProxyLocked() {
    if (g_initialized) return;
    InitEarlyLoggerLocked();
    g_initialized = true;

    std::wstring origPath = g_dllDirW + L"\\" + kDefaultOrigDllW;
    g_hOrig = GetModuleHandleW(origPath.c_str());
    if (!g_hOrig) {
        g_hOrig = GetModuleHandleW(kDefaultOrigDllW);
    }
    if (!g_hOrig) {
        g_hOrig = LoadLibraryW(origPath.c_str());
    }

    WriteLog("Universal Proxy initialized. Self=" + g_dllNameUtf8 +
             " | Orig=" + std::string(kDefaultOrigDll) +
             " (" + (g_hOrig ? "LOADED" : "MISSING") + ")" +
             " | SteamAppId=" + (g_steamAppId.empty() ? "(not set)" : g_steamAppId) +
             " | WriteGSE=" + (g_writeGSE ? "1" : "0") +
             " | WriteGoldberg=" + (g_writeGoldberg ? "1" : "0") +
             " | MapEntries=" + std::to_string(g_achMap.size()) +
             " | IdOffset=" + std::to_string(g_idOffset));
}

static std::wstring GetAppDataPathW() {
    wchar_t buf[MAX_PATH] = {0};
    if (SUCCEEDED(SHGetFolderPathW(nullptr, CSIDL_APPDATA, nullptr, 0, buf))) {
        return std::wstring(buf);
    }
    const wchar_t* env = _wgetenv(L"APPDATA");
    return env ? std::wstring(env) : L"";
}

static std::wstring GetPublicDocsPathW() {
    wchar_t buf[MAX_PATH] = {0};
    if (SUCCEEDED(SHGetFolderPathW(nullptr, CSIDL_COMMON_DOCUMENTS, nullptr, 0, buf))) {
        return std::wstring(buf);
    }
    return L"C:\\Users\\Public\\Documents";
}

// Item 2: Strip UTF-8 BOM (EF BB BF) before validating JSON braces
static bool ReadGoldbergJson(const std::wstring& filePath, std::map<std::string, long long>& result) {
    result.clear();
    std::ifstream f(filePath.c_str(), std::ios::binary);
    if (!f.is_open()) return true; // Non-existent file -> safe to create fresh

    std::stringstream ss;
    ss << f.rdbuf();
    std::string raw = ss.str();
    StripUtf8Bom(raw);
    std::string content = Trim(raw);
    if (content.empty()) return true;
    if (content.front() != '{' || content.back() != '}') {
        return false;
    }

    size_t pos = 0;
    while (true) {
        size_t q1 = content.find('"', pos);
        if (q1 == std::string::npos) break;
        size_t q2 = content.find('"', q1 + 1);
        if (q2 == std::string::npos) break;
        std::string key = content.substr(q1 + 1, q2 - q1 - 1);

        size_t braceOpen = content.find('{', q2);
        if (braceOpen == std::string::npos) break;
        size_t colon = content.find(':', q2);
        if (colon != std::string::npos && colon < braceOpen) {
            size_t braceClose = content.find('}', braceOpen);
            if (braceClose == std::string::npos) break;
            std::string block = content.substr(braceOpen, braceClose - braceOpen + 1);

            if (block.find("\"earned\"") != std::string::npos && block.find("true") != std::string::npos) {
                long long ts = static_cast<long long>(std::time(nullptr));
                size_t et = block.find("\"earned_time\"");
                if (et != std::string::npos) {
                    size_t c = block.find(':', et);
                    if (c != std::string::npos) {
                        try {
                            ts = std::stoll(Trim(block.substr(c + 1)));
                        } catch (...) {}
                    }
                }
                result[key] = ts;
            }
            pos = braceClose + 1;
        } else {
            pos = q2 + 1;
        }
    }
    return true;
}

static bool AtomicMoveWithRetryW(const std::wstring& srcPath, const std::wstring& dstPath) {
    SetFileAttributesW(srcPath.c_str(), FILE_ATTRIBUTE_NORMAL);
    SetFileAttributesW(dstPath.c_str(), FILE_ATTRIBUTE_NORMAL);
    for (int attempt = 0; attempt < 5; ++attempt) {
        if (MoveFileExW(srcPath.c_str(), dstPath.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
            return true;
        }
        DWORD err = GetLastError();
        if (err != ERROR_ACCESS_DENIED && err != ERROR_SHARING_VIOLATION && err != ERROR_LOCK_VIOLATION) {
            break;
        }
        Sleep(static_cast<DWORD>(15 * (attempt + 1)));
    }
    return false;
}

enum class SaveJsonStatus {
    Wrote,
    AlreadyEarned,
    Failed,
};

static bool AtomicReplaceWithRetryW(const std::wstring& tmpPath, const std::wstring& filePath) {
    if (AtomicMoveWithRetryW(tmpPath, filePath)) {
        return true;
    }
    if (CopyFileW(tmpPath.c_str(), filePath.c_str(), FALSE)) {
        DeleteFileW(tmpPath.c_str());
        return true;
    }
    DeleteFileW(tmpPath.c_str());
    return false;
}

// Item 2: Quarantine corrupt achievements.json via MoveFileExW to .corrupt-<ts>, continue with empty map, and return explicit status
static SaveJsonStatus SaveGoldbergJsonToDirW(const std::wstring& dir, const std::string& achApiName) {
    if (dir.empty()) return SaveJsonStatus::Failed;
    EnsureDirectoriesW(dir);
    std::wstring filePath = dir + L"\\achievements.json";
    std::wstring tmpPath = dir + L"\\achievements.json.tmp";

    std::map<std::string, long long> earned;
    if (!ReadGoldbergJson(filePath, earned)) {
        long long ts = static_cast<long long>(std::time(nullptr));
        std::wstring quarantinePath = filePath + L".corrupt-" + std::to_wstring(ts);
        if (GetFileAttributesW(quarantinePath.c_str()) != INVALID_FILE_ATTRIBUTES) {
            quarantinePath += L"-" + std::to_wstring(GetTickCount64());
        }
        if (!AtomicMoveWithRetryW(filePath, quarantinePath)) {
            WriteLog("ERROR: Corrupt achievements.json could not be moved to quarantine (" +
                     WideToUtf8(quarantinePath) + ", err=" + std::to_string(GetLastError()) +
                     "); aborted overwrite.");
            return SaveJsonStatus::Failed;
        }
        WriteLog("WARNING: Quarantined corrupt achievements.json to " +
                 WideToUtf8(quarantinePath) + "; continuing with fresh map.");
        earned.clear();
    }
    if (earned.find(achApiName) != earned.end()) {
        return SaveJsonStatus::AlreadyEarned;
    }
    earned[achApiName] = static_cast<long long>(std::time(nullptr));

    {
        std::ofstream out(tmpPath.c_str(), std::ios::trunc | std::ios::binary);
        if (!out.is_open()) return SaveJsonStatus::Failed;
        out << "{\n";
        size_t idx = 0;
        for (const auto& kv : earned) {
            out << "  \"" << kv.first << "\": {\n";
            out << "    \"earned\": true,\n";
            out << "    \"earned_time\": " << kv.second << "\n";
            out << "  }" << (++idx < earned.size() ? "," : "") << "\n";
        }
        out << "}\n";
        out.flush();
        if (!out.good()) {
            out.close();
            DeleteFileW(tmpPath.c_str());
            return SaveJsonStatus::Failed;
        }
    }

    if (!AtomicReplaceWithRetryW(tmpPath, filePath)) {
        return SaveJsonStatus::Failed;
    }
    if (GetFileAttributesW(filePath.c_str()) == INVALID_FILE_ATTRIBUTES) {
        return SaveJsonStatus::Failed;
    }
    return SaveJsonStatus::Wrote;
}

static void SaveCodexIni(const std::string& achApiName) {
    std::wstring dir = GetPublicDocsPathW() + L"\\Steam\\CODEX\\" + Utf8ToWide(g_steamAppId);
    EnsureDirectoriesW(dir);
    std::wstring filePath = dir + L"\\achievements.ini";

    std::ifstream in(filePath.c_str());
    std::string existing;
    if (in.is_open()) {
        std::stringstream ss;
        ss << in.rdbuf();
        existing = ss.str();
        in.close();
    }
    std::string header = "[" + achApiName + "]";
    if (existing.find(header) != std::string::npos) return;

    long long ts = static_cast<long long>(std::time(nullptr));
    std::ofstream out(filePath.c_str(), std::ios::app);
    if (!out.is_open()) return;
    out << header << "\n";
    out << "Achieved=1\n";
    out << "CurProgress=0\n";
    out << "MaxProgress=0\n";
    out << "UnlockTime=" << ts << "\n\n";
}

static void LogSaveJsonOutcome(const char* targetLabel, const std::wstring& dir, const std::string& apiName, SaveJsonStatus st) {
    std::string targetFile = WideToUtf8(dir) + "\\achievements.json (" + apiName + ")";
    if (st == SaveJsonStatus::Wrote) {
        WriteLog(std::string("Wrote ") + targetLabel + " -> " + targetFile);
    } else if (st == SaveJsonStatus::AlreadyEarned) {
        WriteLog(std::string(targetLabel) + " already unlocked -> " + targetFile);
    } else {
        WriteLog(std::string("ERROR: Failed to write ") + targetLabel + " -> " + targetFile);
    }
}

static void WriteAchievementTargetsLocked(const std::string& apiName) {
    if (g_steamAppId.empty()) {
        WriteLog("WARNING: SteamAppId is empty in uplay_ach_map.ini! Cannot write achievement: " + apiName);
        return;
    }

    std::wstring appIdW = Utf8ToWide(g_steamAppId);
    std::wstring appDataW = GetAppDataPathW();
    if (g_writeGSE && !appDataW.empty()) {
        std::wstring gseDir = appDataW + L"\\GSE Saves\\" + appIdW;
        SaveJsonStatus st = SaveGoldbergJsonToDirW(gseDir, apiName);
        LogSaveJsonOutcome("GSE Saves", gseDir, apiName, st);
    }
    if (g_writeGoldberg && !appDataW.empty()) {
        std::wstring gbDir = appDataW + L"\\Goldberg SteamEmu Saves\\" + appIdW;
        SaveJsonStatus st = SaveGoldbergJsonToDirW(gbDir, apiName);
        LogSaveJsonOutcome("Goldberg Saves", gbDir, apiName, st);
    }
    if (!g_customJsonDirW.empty()) {
        SaveJsonStatus st = SaveGoldbergJsonToDirW(g_customJsonDirW, apiName);
        LogSaveJsonOutcome("Custom JSON", g_customJsonDirW, apiName, st);
    }
    if (g_writeCodex) {
        SaveCodexIni(apiName);
    }
}

static void RecordAchievementLocked(unsigned int achId, const char* sourceFn) {
    long long mappedId = static_cast<long long>(achId) + g_idOffset;
    std::string apiName;
    auto it = g_achMap.find(mappedId);
    if (it != g_achMap.end()) {
        apiName = it->second;
    } else if (!g_keyPrefix.empty()) {
        apiName = g_keyPrefix + std::to_string(mappedId);
    } else if (g_rawUnmappedIds) {
        // AW Next: the bare objective id, which a reader can still map once it learns the name.
        apiName = std::to_string(mappedId);
    } else {
        apiName = "Achievement_" + std::to_string(mappedId);
    }

    WriteLog(std::string(sourceFn) + " -> RawID=" + std::to_string(achId) +
             " | MappedID=" + std::to_string(mappedId) + " -> Key=" + apiName);

    WriteAchievementTargetsLocked(apiName);
}

static HMODULE GetInitializedOrigModule() {
    std::lock_guard<std::mutex> lock(g_mtx);
    InitProxyLocked();
    return g_hOrig;
}

template <typename FnPtr>
static FnPtr LookupProc(HMODULE hMod, const char* symName) {
    return hMod ? reinterpret_cast<FnPtr>(reinterpret_cast<void*>(GetProcAddress(hMod, symName))) : nullptr;
}

static int CallOrig_Init(HMODULE hOrig) {
    auto fn = LookupProc<FnVoidInt>(hOrig, "UPLAY_Init");
    return fn ? fn() : 1;
}

static int CallOrig_Quit(HMODULE hOrig) {
    auto fn = LookupProc<FnVoidInt>(hOrig, "UPLAY_Quit");
    return fn ? fn() : 1;
}

static int CallOrig_EarnAchievement(HMODULE hOrig, unsigned int aAchievementId, void* aOverlapped, bool* reached = nullptr) {
    auto fn = LookupProc<FnEarnAchievement>(hOrig, "UPLAY_ACH_EarnAchievement");
    if (reached) *reached = fn != nullptr;
    return fn ? fn(aAchievementId, aOverlapped) : 1;
}

static int CallOrig_AchWrite(HMODULE hOrig, unsigned int aAchievementId, bool* reached = nullptr) {
    auto fn = LookupProc<FnAchWrite>(hOrig, "UPLAY_ACH_Write");
    if (reached) *reached = fn != nullptr;
    return fn ? fn(aAchievementId) : 1;
}

static int CallOrig_SetActionsCompleted(
    HMODULE hOrig,
    const char** aActionIdsUtf8,
    unsigned int aActionIdsCount,
    void* aOverlapped,
    bool* reached = nullptr
) {
    auto fn = LookupProc<FnSetActionsCompleted>(hOrig, "UPLAY_WIN_SetActionsCompleted");
    if (reached) *reached = fn != nullptr;
    return fn ? fn(aActionIdsUtf8, aActionIdsCount, aOverlapped) : 1;
}

// AW Next: an R1 call returns a C bool, nonzero once the request is accepted; only its low byte is
// defined. A call the original refused, or one with no original behind it, records nothing.
static bool R1Accepted(bool reached, int res) {
    return reached && (res & 0xFF) != 0;
}

static void LogRefusedLocked(const char* fn, const std::string& what, bool reached, int res) {
    WriteLog(std::string(fn) + " -> " + what + " refused by the original loader (" +
             (reached ? "result " + std::to_string(res) : std::string("not exported")) + "), not recorded");
}

// Untouched internal implementations (never exported, protected by thread_local ScopedReentryGuard)
static __attribute__((noinline)) int __cdecl Internal_UPLAY_Init() {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_Init(GetInitializedOrigModule());
    }
    ScopedReentryGuard reentryGuard;
    FnVoidInt ext = nullptr;
    HMODULE hOrig = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitProxyLocked();
        WriteLog("UPLAY_Init called.");
        ext = g_extInit.load(std::memory_order_acquire);
        hOrig = g_hOrig;
    }
    if (ext) return ext();
    return CallOrig_Init(hOrig);
}

static __attribute__((noinline)) int __cdecl Internal_UPLAY_Quit() {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_Quit(GetInitializedOrigModule());
    }
    ScopedReentryGuard reentryGuard;
    FnVoidInt ext = nullptr;
    HMODULE hOrig = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitProxyLocked();
        WriteLog("UPLAY_Quit called.");
        ext = g_extQuit.load(std::memory_order_acquire);
        hOrig = g_hOrig;
    }
    if (ext) return ext();
    return CallOrig_Quit(hOrig);
}

static __attribute__((noinline)) int __cdecl Internal_UPLAY_ACH_EarnAchievement(
    unsigned int aAchievementId,
    void* aOverlapped
) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_EarnAchievement(GetInitializedOrigModule(), aAchievementId, aOverlapped);
    }
    ScopedReentryGuard reentryGuard;
    FnEarnAchievement ext = nullptr;
    HMODULE hOrig = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitProxyLocked();
        ext = g_extEarnAchievement.load(std::memory_order_acquire);
        hOrig = g_hOrig;
    }
    bool reached = ext != nullptr;
    int res = ext ? ext(aAchievementId, aOverlapped) : CallOrig_EarnAchievement(hOrig, aAchievementId, aOverlapped, &reached);
    std::lock_guard<std::mutex> lock(g_mtx);
    if (R1Accepted(reached, res)) RecordAchievementLocked(aAchievementId, "UPLAY_ACH_EarnAchievement");
    else LogRefusedLocked("UPLAY_ACH_EarnAchievement", "RawID=" + std::to_string(aAchievementId), reached, res);
    return res;
}

static __attribute__((noinline)) int __cdecl Internal_UPLAY_ACH_Write(unsigned int aAchievementId) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_AchWrite(GetInitializedOrigModule(), aAchievementId);
    }
    ScopedReentryGuard reentryGuard;
    FnAchWrite ext = nullptr;
    HMODULE hOrig = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitProxyLocked();
        ext = g_extAchWrite.load(std::memory_order_acquire);
        hOrig = g_hOrig;
    }
    bool reached = ext != nullptr;
    int res = ext ? ext(aAchievementId) : CallOrig_AchWrite(hOrig, aAchievementId, &reached);
    std::lock_guard<std::mutex> lock(g_mtx);
    if (R1Accepted(reached, res)) RecordAchievementLocked(aAchievementId, "UPLAY_ACH_Write");
    else LogRefusedLocked("UPLAY_ACH_Write", "RawID=" + std::to_string(aAchievementId), reached, res);
    return res;
}

static __attribute__((noinline)) int __cdecl Internal_UPLAY_WIN_SetActionsCompleted(
    const char** aActionIdsUtf8,
    unsigned int aActionIdsCount,
    void* aOverlapped
) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_SetActionsCompleted(GetInitializedOrigModule(), aActionIdsUtf8, aActionIdsCount, aOverlapped);
    }
    ScopedReentryGuard reentryGuard;
    FnSetActionsCompleted ext = nullptr;
    HMODULE hOrig = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitProxyLocked();
        ext = g_extSetActionsCompleted.load(std::memory_order_acquire);
        hOrig = g_hOrig;
    }
    bool reached = ext != nullptr;
    int res = ext ? ext(aActionIdsUtf8, aActionIdsCount, aOverlapped)
                  : CallOrig_SetActionsCompleted(hOrig, aActionIdsUtf8, aActionIdsCount, aOverlapped, &reached);
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        if (!R1Accepted(reached, res)) {
            LogRefusedLocked("UPLAY_WIN_SetActionsCompleted", std::to_string(aActionIdsCount) + " action(s)", reached, res);
        } else if (aActionIdsUtf8 && aActionIdsCount > 0) {
            std::string joined;
            for (unsigned int i = 0; i < aActionIdsCount; ++i) {
                if (i > 0) joined += ", ";
                std::string act = aActionIdsUtf8[i] ? aActionIdsUtf8[i] : "(null)";
                joined += act;
                auto it = g_actionMap.find(act);
                if (it != g_actionMap.end()) {
                    WriteLog("ActionMap match: " + act + " -> " + it->second);
                    WriteAchievementTargetsLocked(it->second);
                }
            }
            WriteLog("UPLAY_WIN_SetActionsCompleted -> " + joined);
        }
    }
    return res;
}

extern "C" {

__declspec(dllexport) int __cdecl UPLAY_PROXY_IsUniversalBridge() {
    return 1;
}

__declspec(dllexport) __attribute__((noinline, aligned(16))) int __cdecl UPLAY_Init() {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_Init(GetInitializedOrigModule());
    }
    int res = Internal_UPLAY_Init();
    __asm__ __volatile__("" : "+r"(res) : : "memory");
    return res;
}

__declspec(dllexport) __attribute__((noinline, aligned(16))) int __cdecl UPLAY_Quit() {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_Quit(GetInitializedOrigModule());
    }
    int res = Internal_UPLAY_Quit();
    __asm__ __volatile__("" : "+r"(res) : : "memory");
    return res;
}

__declspec(dllexport) __attribute__((noinline, aligned(16))) int __cdecl UPLAY_ACH_EarnAchievement(
    unsigned int aAchievementId,
    void* aOverlapped
) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_EarnAchievement(GetInitializedOrigModule(), aAchievementId, aOverlapped);
    }
    int res = Internal_UPLAY_ACH_EarnAchievement(aAchievementId, aOverlapped);
    __asm__ __volatile__("" : "+r"(res) : : "memory");
    return res;
}

__declspec(dllexport) __attribute__((noinline, aligned(16))) int __cdecl UPLAY_ACH_Write(unsigned int aAchievementId) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_AchWrite(GetInitializedOrigModule(), aAchievementId);
    }
    int res = Internal_UPLAY_ACH_Write(aAchievementId);
    __asm__ __volatile__("" : "+r"(res) : : "memory");
    return res;
}

__declspec(dllexport) __attribute__((noinline, aligned(16))) int __cdecl UPLAY_WIN_SetActionsCompleted(
    const char** aActionIdsUtf8,
    unsigned int aActionIdsCount,
    void* aOverlapped
) {
    if (g_tlsReentryDepth > 0) {
        return CallOrig_SetActionsCompleted(GetInitializedOrigModule(), aActionIdsUtf8, aActionIdsCount, aOverlapped);
    }
    int res = Internal_UPLAY_WIN_SetActionsCompleted(aActionIdsUtf8, aActionIdsCount, aOverlapped);
    __asm__ __volatile__("" : "+r"(res) : : "memory");
    return res;
}

} // extern "C"

template <typename FnPtr>
static int TryReclaimSingleExportLocked(
    const char* passTag,
    const char* name,
    void* exportFn,
    const void* internalFn,
    std::atomic<FnPtr>& outExt
) {
    uintptr_t target = DetectExternalDetourTarget(exportFn);
    if (!target) return 0;
    outExt.store(reinterpret_cast<FnPtr>(target), std::memory_order_release);
    std::string warn;
    bool ok = PatchExportToInternal(exportFn, internalFn, &warn);
    if (!warn.empty()) {
        RecordDiagnosticNoteLocked("WARNING [" + std::string(passTag) + "] " + name + ": " + warn);
    }
    if (ok) {
        RecordDiagnosticNoteLocked(
            "Reclaimed external in-memory detour [" + std::string(passTag) + "] on " +
            name + " -> " + FormatHexPtr(target)
        );
        return 1;
    }
    return 0;
}

static int ReclaimDetouredExportsLocked(const char* passTag) {
    int count = 0;
    count += TryReclaimSingleExportLocked(
        passTag,
        "UPLAY_ACH_EarnAchievement",
        reinterpret_cast<void*>(&UPLAY_ACH_EarnAchievement),
        reinterpret_cast<const void*>(&Internal_UPLAY_ACH_EarnAchievement),
        g_extEarnAchievement
    );
    count += TryReclaimSingleExportLocked(
        passTag,
        "UPLAY_ACH_Write",
        reinterpret_cast<void*>(&UPLAY_ACH_Write),
        reinterpret_cast<const void*>(&Internal_UPLAY_ACH_Write),
        g_extAchWrite
    );
    count += TryReclaimSingleExportLocked(
        passTag,
        "UPLAY_WIN_SetActionsCompleted",
        reinterpret_cast<void*>(&UPLAY_WIN_SetActionsCompleted),
        reinterpret_cast<const void*>(&Internal_UPLAY_WIN_SetActionsCompleted),
        g_extSetActionsCompleted
    );
    count += TryReclaimSingleExportLocked(
        passTag,
        "UPLAY_Init",
        reinterpret_cast<void*>(&UPLAY_Init),
        reinterpret_cast<const void*>(&Internal_UPLAY_Init),
        g_extInit
    );
    count += TryReclaimSingleExportLocked(
        passTag,
        "UPLAY_Quit",
        reinterpret_cast<void*>(&UPLAY_Quit),
        reinterpret_cast<const void*>(&Internal_UPLAY_Quit),
        g_extQuit
    );
    g_totalReclaimedCount += count;
    RecordDiagnosticNoteLocked(
        "Reclaim pass [" + std::string(passTag) + "] completed: reclaimed=" +
        std::to_string(count) + " (total=" + std::to_string(g_totalReclaimedCount) + ")"
    );
    return count;
}

// Item 3 & 4: Post-loader early Win32 logging + deferred reclaim pass (outside Loader Lock, NEVER touching orig DLL!)
static DWORD WINAPI PostLoaderReclaimThread(LPVOID lpParam) {
    HMODULE hPinned = reinterpret_cast<HMODULE>(lpParam);
    int totalSoFar = 0;
    {
        std::lock_guard<std::mutex> lock(g_mtx);
        InitEarlyLoggerLocked();
        ReclaimDetouredExportsLocked("1/PostLoader");
        totalSoFar = g_totalReclaimedCount;
    }
    if (totalSoFar == 0 && g_stopReclaimEvent != nullptr) {
        if (WaitForSingleObject(g_stopReclaimEvent, 150) == WAIT_TIMEOUT) {
            std::lock_guard<std::mutex> lock(g_mtx);
            ReclaimDetouredExportsLocked("2/Deferred150ms");
        }
    }
    if (hPinned) {
        FreeLibraryAndExitThread(hPinned, 0);
    }
    return 0;
}

BOOL APIENTRY DllMain(HMODULE hModule, DWORD ul_reason_for_call, LPVOID lpReserved) {
    if (ul_reason_for_call == DLL_PROCESS_ATTACH) {
        g_hSelf = hModule;
        InitSelfBounds(hModule);
        DisableThreadLibraryCalls(hModule);
        // Pass 0 runs purely in memory (no file I/O, no LoadLibrary under Loader Lock)
        ReclaimDetouredExportsLocked("0/DllMain");

        if (!g_stopReclaimEvent) {
            g_stopReclaimEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        }
        HMODULE hPin = nullptr;
        if (GetModuleHandleExW(
                GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS,
                reinterpret_cast<LPCWSTR>(&PostLoaderReclaimThread),
                &hPin)) {
            HANDLE hThread = CreateThread(nullptr, 0, &PostLoaderReclaimThread, hPin, 0, nullptr);
            if (hThread) {
                CloseHandle(hThread);
            } else {
                FreeLibrary(hPin);
            }
        }
    } else if (ul_reason_for_call == DLL_PROCESS_DETACH) {
        if (g_stopReclaimEvent) {
            SetEvent(g_stopReclaimEvent);
        }
        if (lpReserved == nullptr) {
            if (g_stopReclaimEvent) {
                CloseHandle(g_stopReclaimEvent);
                g_stopReclaimEvent = nullptr;
            }
            if (g_hOrig) {
                FreeLibrary(g_hOrig);
                g_hOrig = nullptr;
            }
        }
    }
    return TRUE;
}

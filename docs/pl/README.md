---
title: "Dokumentacja"
description: "Przewodniki po instalacji, konfiguracji i naprawie Achievement Watcher Next: źródła, powiadomienia, presety, nakładka i rozwiązywanie problemów."
permalink: /pl/README.html
---

<div align="center">

# Dokumentacja AW Next

Przewodniki o konfiguracji, codziennym używaniu i konserwacji.

[Strona główna](../index.html) · [Pobierz](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Galeria presetów](../gallery/) · [Galeria motywów](../gallery/themes/) · [Lista zmian](../changelog.md) · [Bezpieczeństwo](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Zgłoś problem](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="Biblioteka AW Next"></picture>

</div>

## Zacznij tutaj {#start-here}

Czytaj po kolei albo przejdź do tego, czego potrzebujesz. Każda strona kończy się odnośnikiem do następnej.

| # | Przewodnik | Co obejmuje |
|---|---|---|
| 1 | [Pierwsze kroki](getting-started.md) | Instalacja, pierwsze uruchomienie, Prosty i Zaawansowany, znajdowanie gier, aktualizacje |
| 2 | [Zgodne źródła](sources.md) | Każde źródło, które czyta AW Next, konta i czego potrzebuje każde z nich |
| 3 | [Powiadomienia](notifications.md) | Jak pojawiają się osiągnięcia, dźwięki, pozycja, zrzuty ekranu |
| 4 | [Presety powiadomień](presets.md) | Wygląd okienka, tworzenie własnego, udostępnianie plików `.awpreset` |
| 5 | [Nakładka](overlay.md) | Lista osiągnięć w grze: wyszukiwanie, filtry, rzadkość |
| 6 | [Kontroler](controller.md) | Obsługa aplikacji i nakładki gamepadem |
| 7 | [Game Health](game-health.md) | Raport każdej gry i prowadzone naprawy |
| 8 | [Rozwiązywanie problemów](troubleshooting.md) | Brakujące gry, postęp, powiadomienia i czas gry |

## Gdy będzie potrzebne {#when-you-need-it}

| Przewodnik | Co obejmuje |
|---|---|
| [FAQ](faq.md) | Krótkie odpowiedzi na typowe pytania |
| [Linux i Steam Deck](linux.md) | AppImage, środowiska, skrót nakładki, Steam, Proton i launchery |
| [Narzędzia zaawansowane](advanced.md) | Konserwacja, czyszczenie pamięci podręcznych, resety, gry ręczne, diagnostyka |
| [Konfiguracja Goldberg / GBE](emulator-setup.md) | Sprawdzanie lub naprawa emulowanej gry Steam |
| [Konfiguracja Uplay, R1 i R2](uplay-r2.md) | To samo dla gier Ubisoft |
| [Popupy GOG, Ubisoft, EA i Xbox](../store-achievement-popups.md) | Wyskakujące powiadomienia dla gier ze sklepów innych niż Steam i czego wymaga każdy z nich |
| [Rozszerzenie Playnite](../playnite.md) | Osiągnięcia w Playnite dla każdej gry śledzonej przez AW Next |
| [Porównanie](comparison.md) | Czym AW Next różni się od Achievement Watcher 2.x i Achievements |
| [Galerie społeczności](community-galleries.md) | Presety i motywy innych osób oraz udostępnianie własnych |

Gdy aplikacja jest otwarta, **Ustawienia > Pomoc** jest najszybszym źródłem wiedzy: używa twojego skrótu, kontrolera i ustawień powiadomień. **Ustawienia > Co nowego** pokazuje zmiany każdej wersji.

## Dla programistów {#developer-reference}

Dla osób współtworzących i budujących AW Next ze źródeł.

| Temat | Opis |
|---|---|
| Współtworzenie, gałęzie, testy, styl commitów | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Środowisko programistyczne, uruchamianie, pakowanie | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Granice między aplikacją, rendererem i Watchdogiem; kontrakt parserów | [Architektura](../architecture.md) |
| Formaty plików Goldberg / GBE, wykrywanie, zasady naprawy | [Opis Goldberg / GBE](../goldberg-gbe.md) |
| Jak gry Uplay R1/R2 są rozpoznawane, naprawiane i odczytywane | [Opis Uplay R1/R2](../uplay-reference.md) |
| Wersjonowanie, publikacja, CI, sprawdzanie aktualizacji | [Proces wydań](../RELEASE_WORKFLOW.md) |
| Instalator, deinstalator i aktualizator | [Instalator, deinstalator i aktualizacje](../INSTALLER_AND_UPDATES.md) |
| Tłumaczenie, formatowanie Intl, kierowanie odnośników, linter języków | [Lokalizacja](../localization.md) |
| Pliki językowe i zgodność kluczy | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| Przenośny plik motywu i jego wersje | [Format .awtheme](../awtheme-format.md) |

## Gdzie są twoje dane {#where-your-data-lives}

Wszystko, co zapisuje AW Next, jest w **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` w Linuksie, ten sam układ). Ścieżki poniżej są względne wobec tego folderu. Aktualizacja zachowuje wszystko.

| Co | Gdzie |
|---|---|
| Ustawienia, indeksy i bazy danych | `cfg\` (`options.ini` to plik ustawień) |
| Dzienniki | `logs\` |
| Utworzone lub zaimportowane presety i ich obrazy | `presets\Users Presets\`, `presets\images\` |
| Dodane dźwięki | `sounds\` |
| Zapisane lub zaimportowane motywy i ich obrazy | `theme-packs\`, `theme-images\` |
| Motyw w postaci arkusza stylów dodany ręcznie | `themes\` |
| Kopie zapasowe osiągnięć, także te sprzed naprawy GBE | `backups\achievements\`, `backups\gbe\` |
| Okładki i ikony gier | `covers\`, `gameIcons\` |
| Zrzuty ekranu | `Pictures\Achievement Watcher Next` (lub wybrany folder) |
| Połączone konta, zaszyfrowane | `steam_session.enc`, `epic_tokens.enc` i pliki `*-auth.json` w `cfg\` |
| **Do ponownego pobrania:** listy osiągnięć, ikony i rzadkość | `steam_cache\`, `uplay_cache\` |
| **Do ponownego pobrania:** narzędzia i wyniki skanowania folderów | `cache\` (oprócz `cache\uplayR2`, gdzie jest dostarczona przez ciebie biblioteka DLL) |
| Zapisy GBE Fork (zapisywane przez emulator) | `%APPDATA%\GSE Saves` |
| Zapisy klasycznego Goldberga (tak samo) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Ustawienia > Zaawansowane > Wyczyść pamięci podręczne** opróżnia dwa wiersze „do ponownego pobrania” i nic więcej. Pozostałe foldery skopiuj przed ponowną instalacją.

### Co opuszcza ten komputer {#what-leaves-this-pc}

AW Next nie ma statystyk użycia, telemetrii ani własnego konta. Wysyła tylko potrzebne zapytania i zapisuje każdą odpowiedź, aby biblioteka działała offline.

| Prosi o | Do | Wysyłając |
|---|---|---|
| Listy osiągnięć, ikony, globalną rzadkość | Publiczne punkty końcowe Steam, strona Steam Community, SteamHunters, Exophase | AppID gry i język interfejsu |
| Okładki i loga | CDN Steam, SteamDB, SteamGridDB | AppID lub tytuł gry |
| Sprawdzanie i pobieranie aktualizacji | Kanał wydań GitHub | Tylko samo zapytanie |
| Narzędzia naprawy, gdy uruchamiasz naprawę | Projekty GBE Fork, Steamless, API-bypass i CrakFiles | Tylko samo zapytanie |
| Twoją bibliotekę i osiągnięcia, **tylko gdy połączysz konto** | Steam, Epic, Xbox Network, PlayStation Network, EA lub Rockstar Games | Sesję konta; przy osiągnięciach Steam publiczny Steam ID |
| Twoją bibliotekę i osiągnięcia z RetroAchievements, **tylko gdy je połączysz** | retroachievements.org | Nazwę użytkownika i klucz Web API, zapisane w zaszyfrowanej postaci na tym komputerze |
| Trofea z twojej własnej PS3 lub PS4, **tylko gdy je zaimportujesz** | Konsola, przez FTP w twojej sieci domowej | Nic nie opuszcza twojej sieci |
| Presety i motywy społeczności, **tylko gdy otworzysz galerię lub w niej publikujesz** | Usługa galerii, `aw-gallery.shirow.dedyn.io` | Zapytanie o listę; plik tylko po kliknięciu Opublikuj |

Nic innego nie jest wysyłane: ani biblioteka, ani czas gry, foldery czy zrzuty ekranu. Opcjonalna lokalna transmisja na porcie 8082 nasłuchuje tylko na `127.0.0.1`, więc mogą ją odczytać tylko programy na tym komputerze.

Ta strona nie używa plików cookie. Liczy wyświetlenia stron przez Cloudflare Web Analytics, które też nie używa plików cookie, a wszystko inne ładuje z własnego serwera. Strony galerii pobierają listę z usługi galerii wymienionej wyżej, a gdy nie odpowiada, używają zapisanej kopii.

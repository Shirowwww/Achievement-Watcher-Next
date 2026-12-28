---
title: "Tracker osiągnięć dla Linuksa i Steam Deck"
description: "Zainstaluj AppImage i dbaj o jego aktualność, przypisz nakładkę do klawisza w GNOME lub KDE i uruchamiaj gry przez Steam, Proton, Lutris, Heroic lub Bottles."
---

# Śledzenie osiągnięć w Linuksie i na Steam Deck

AW Next działa w Linuksie (x64) natywnie, a nie przez Wine. Śledzi gry uruchamiane przez Steam i Proton, Wine, Lutris, Heroic czy Bottles, natywne gry linuksowe i obsługiwane emulatory, z tą samą biblioteką, okienkami, nakładką i czasem gry co w Windows.

Wersja na Linuksa to **beta**: była testowana w GNOME i KDE Plasma oraz na grach testowych, ale nie na wielu prawdziwych komputerach. Jeśli coś nie działa, najbardziej pomoże [zgłoszenie](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) z twoją dystrybucją, środowiskiem i dziennikami.

## Instalacja {#install}

1. Pobierz `Achievement.Watcher.<version>.AppImage` z [najnowszego wydania](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Umieść go we własnym folderze, np. `~/Applications`, i nadaj mu prawo wykonywania: w menedżerze plików **Właściwości > Zezwól na uruchamianie pliku jako programu**, albo w terminalu:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Uruchom go i przejdź przewodnik pierwszego uruchomienia (zobacz [Pierwsze kroki](getting-started.md)).

Jeśli się nie uruchamia, zainstaluj FUSE 2: `libfuse2t64` w Ubuntu 24.04 i nowszych, `libfuse2` w starszych Ubuntu i Debianie, `fuse-libs` w Fedorze, `fuse2` w Archu.

AW Next dodaje się do menu aplikacji. **Ustawienia > Ogólne > Uruchamiaj przy starcie** uruchamia go w zasobniku przy każdym logowaniu. Twoje dane są w `~/.config/Achievement Watcher Next`.

## Aktualizacje {#updates}

AppImage aktualizuje się sam z tych samych wydań co aplikacja dla Windows, po zapytaniu cię. Jeśli gra jest uruchomiona, czeka na jej zamknięcie. Wersje nightly aktualizują się tak samo (zobacz [Wersje nightly](getting-started.md#nightly-builds)).

Nowy plik ma nową wersję w nazwie. Jeśli utworzyłeś własny skrót do AppImage, skieruj go na `~/.local/bin/achievement-watcher`, który zawsze wskazuje bieżący plik.

## Obsługiwane środowiska {#supported-desktops}

Testowane w GNOME i KDE Plasma (Wayland i X11) oraz w Hyprland i COSMIC. Inne środowiska mogą działać, ale nie były sprawdzane.

- **Wayland**: AW Next uruchamia się raz ponownie przez XWayland, aby jego okienka i nakładka zostawały nad grami. Bez XWayland (`xwayland.enabled = false` w Hyprland) nadal działa, ale środowisko umieszcza okienka jak zwykłe okna, a okienko zabiera grze klawiaturę, dopóki jest widoczne.
- **Zasobnik**: KDE i COSMIC pokazują ikonę bez zmian. GNOME potrzebuje rozszerzenia AppIndicator (w Ubuntu włączonego domyślnie). Hyprland potrzebuje paska z zasobnikiem, np. modułu `tray` w Waybar.
- **Powiadomienia** są powiadomieniami środowiska. Tryb Nie przeszkadzać je ukrywa, chyba że włączone jest **Ustawienia > Powiadomienia > Powiadomienia priorytetowe**. W Hyprland uruchom usługę powiadomień, taką jak mako, dunst czy SwayNC; mako potrzebuje `layer=overlay` w konfiguracji, aby pokazywać się nad grą pełnoekranową. Własne okienko AW Next zawsze pojawia się nad grą.
- Opcje dostępne tylko w Windows są tak oznaczone w Ustawieniach.

## Zrzuty ekranu i klipy {#screenshots-and-clips}

Zrzuty ekranu i klipy każdego osiągnięcia działają w X11 i Wayland. Klipy używają gpu-screen-recorder, jeśli jest zainstalowany.

W Wayland przy pierwszym zrzucie środowisko pyta, czy aplikacje mogą robić zrzuty ekranu. Kliknij **Zezwól** (w GNOME i Hyprland Enter wybiera **Odmów**). Jeśli odmówiłeś, uruchom to, aby pytanie wróciło:

```bash
flatpak permission-remove screenshot screenshot
```

Z gpu-screen-recorder pierwszy klip pyta, który ekran udostępnić. Wybór jest zapamiętywany, więc kolejne klipy już nie pytają, a zrzuty ekranu też z niego korzystają na pulpicie, który nie daje uprawnienia do zrzutów.

## Skrót nakładki {#overlay-shortcut}

`Ctrl+Shift+K` otwiera nakładkę, gdy gra z Wine lub Proton jest aktywna. W Wayland AW Next nie widzi klawiszy wciśniętych w **natywnym oknie Wayland** (gra linuksowa w trybie Wayland albo sterownik Wayland w Protonie). Dla takich gier utwórz w ustawieniach klawiatury swojego środowiska skrót uruchamiający to polecenie, zastępując `you` swoją nazwą użytkownika (wpisz pełną ścieżkę, GNOME nie rozumie `~`):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Otwiera lub zamyka nakładkę działającego AW Next i dalej działa po aktualizacjach.

- **GNOME:** **Ustawienia > Klawiatura > Wyświetl i dostosuj skróty > Własne skróty > Dodaj skrót**.
- **KDE Plasma 6:** **Ustawienia systemowe > Klawiatura > Skróty > Dodaj nowy > Polecenie lub skrypt**.
- **KDE Plasma 5:** **Ustawienia systemowe > Skróty > Własne skróty > Edycja > Nowy > Skrót globalny > Polecenie/adres URL**.
- **Hyprland** 0.55 i nowszy, w `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  W starszym `hyprland.conf`:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Ustawienia > Urządzenia wejściowe > Klawiatura > Skróty klawiszowe > Własne skróty > Dodaj skrót**.

W Hyprland ta reguła okna utrzymuje grę na pełnym ekranie z nakładką nad nią:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Kontroler też otwiera nakładkę (zobacz [przewodnik kontrolera](controller.md)).

## Prośba o pęk kluczy {#keyring-prompt}

AW Next szyfruje twoje logowania za pomocą pęku kluczy środowiska (GNOME Keyring lub KDE Wallet). Przy **automatycznym logowaniu** pęk kluczy jest zablokowany na starcie sesji, więc środowisko prosi o jego odblokowanie (lub utworzenie), gdy AW Next pierwszy raz go potrzebuje. Jeśli anulujesz, AW Next działa dalej i zapyta ponownie przy następnym uruchomieniu.

## Gry i launchery {#games-and-launchers}

- **Steam**: znajdowany niezależnie od tego, czy pochodzi z dystrybucji, Flathuba czy Snapa, razem z bibliotekami na innych dyskach i prefiksem Protona każdej gry. AW Next pokazuje własne okienko dla gier Steam dopiero po włączeniu **Ustawienia > Powiadomienia > Gry klienta Steam**.
- **Lutris** i **Bottles**: ich gry są wypisywane wraz z prefiksem.
- **Heroic**: gry Epic zainstalowane przez Heroic liczą się jako gry Epic.
- **Xbox**: połącz konto Xbox w **Ustawienia > Konta**, aby zaimportować bibliotekę Xbox PC z odblokowanymi osiągnięciami i ich rzadkością, pobranymi z Xbox Network. Źródło **Xbox PC** oferuje **Posiadane** i **Posiadane + konsole**; **Zainstalowane** pokazuje to, co zainstalowała aplikacja Xbox, więc jest dostępne tylko w Windows.
- **Zwykłe Wine**: prefiks `~/.wine` i każdy dodany przez ciebie folder prefiksu.
- **Natywne gry linuksowe** z Goldberg lub GBE Fork są odczytywane z ich linuksowych folderów zapisów.
- **Emulatory**: RPCS3, shadPS4, RetroArch i Xenia są znajdowane w swoich folderach linuksowych, także wersje RPCS3 i shadPS4 z Flathuba.

Każde źródło działa w prefiksie Wine lub Protona gry, a **Inteligentne wyszukiwanie** przeszukuje twój folder domowy, inne dyski i każdy znany prefiks. **Graj** uruchamia grę przez jej launcher. Naprawy [Game Health](game-health.md) też działają, w prefiksie gry.

## Steam Deck {#steam-deck}

Obsługa Steam Decka jest w wersji **beta**. Na prawdziwym Decku działają tryb pulpitu, powrót do trybu gry i wtyczka Decky. Własne okienko AW Next w trybie gry nie zostało tam jeszcze potwierdzone.

- W **trybie pulpitu** AW Next działa jak w każdym środowisku Linuksa i znajduje gry na karcie microSD.
- Przy włączonym **Uruchamiaj przy starcie** działa też w **trybie gry** i pokazuje każde osiągnięcie we własnym okienku w lewym górnym rogu.
- **Wtyczka Decky** w folderze `decky/` repozytorium wysyła zamiast tego osiągnięcia do powiadomień Steam. Pobierz `aw-next-decky.zip` ze [strony wydań](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), włącz tryb programisty w Decky i wybierz **Install Plugin from ZIP File**.

Jeśli wypróbujesz to na prawdziwym Decku, pomoże [zgłoszenie](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) opisujące, co zobaczyłeś.

## Zgłaszanie problemu {#reporting-a-problem}

Podaj dystrybucję, środowisko (GNOME lub KDE, Wayland lub X11), sposób uruchamiania gry (Steam z Protonem, Lutris, Heroic, Bottles, Wine) i pliki z `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Dokumentacja](README.md) · [Pierwsze kroki](getting-started.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>

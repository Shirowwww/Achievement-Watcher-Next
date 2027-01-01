---
title: "Powiadomienia i wyskakujące okna osiągnięć"
description: "Okna nakładki lub powiadomienia systemu Windows: tryby dostarczania, Automatycznie, dźwięki, położenie, tryb trofeów, OBS, zrzuty ekranu na pamiątkę i klipy wideo."
---

# Powiadomienia i wyskakujące okna osiągnięć

AW Next ogłasza odblokowanie powiadomieniem systemu Windows (toast), okienkiem nad grą (nakładką) albo jednym i drugim. Domyślny tryb **Automatycznie** wybiera właściwy sposób dla każdej gry, więc większość osób niczego nie zmienia.

Wszystko poniżej jest w **Ustawienia > Powiadomienia**, poza zrzutami, klipami i źródłem OBS, które są w **Ustawienia > Przechwytywanie**.

W Linuksie powiadomienie pochodzi z pulpitu (GNOME lub KDE), a nakładka działa tak samo. Tryb Nie przeszkadzać i powiadomienia priorytetowe opisuje tam [Obsługiwane pulpity](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Ustawienia - Powiadomienia"></picture><br>
<sub>Jeden tryb dostarczania, jeden preset - resztą zajmuje się tryb Automatycznie</sub>
</div>

## Wybór trybu dostarczania {#choose-a-delivery-mode}

| Tryb | Co dostajesz |
|---|---|
| **Automatycznie** (domyślnie) | Okienko nad grą, gdy da się je pokazać, a w przeciwnym razie powiadomienie Windows. |
| **Nakładka w grze** | Zawsze okienko, nawet w wyłącznym pełnym ekranie, gdzie może być niewidoczne. Gdy nie da się go w ogóle pokazać, zamiast niego idzie powiadomienie Windows. |
| **Powiadomienie systemu Windows** | Zawsze powiadomienie Windows. |
| **Oba** | Jedno i drugie naraz. |

Okno biblioteki może być zamknięte: powiadomienia wysyła śledzenie w tle.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Okienko odblokowania" loading="lazy" decoding="async"></picture><br>
<sub>Okienko nakładki narysowane przez wybrany preset z obrazem gry</sub>
</div>

> [!TIP]
> Po zmianie trybu użyj przycisków testowych. Udany test dowodzi, że wyświetlanie działa; prawdziwe odblokowanie wymaga też poprawnie śledzonej gry.

### Jak decyduje tryb Automatycznie {#how-automatic-decides}

| Sytuacja | Co się dzieje |
|---|---|
| Nic nie zasłania ekranu albo gra działa w oknie lub bez ramki | Okienko nad grą. |
| Gra działa w zwykłym **pełnym ekranie** (większość gier) | Powiadomienie Windows nad grą, bez odbierania jej fokusu. |
| Gra używa **wyłącznego pełnego ekranu** (starsze gry, wiele gier OpenGL) | Windows nic nad nią nie rysuje. Powiadomienie czeka w Centrum powiadomień; dźwięk i wibracja kontrolera i tak działają. Przełącz grę na tryb bez ramki, aby je zobaczyć. |
| Okienka nie da się narysować albo zawiodło | Powiadomienie Windows. Po błędzie przez dziesięć minut używane są powiadomienia Windows, potem okienko jest próbowane ponownie. |

To samo odblokowanie nigdy nie jest ogłaszane dwa razy. AW Next niczego nie wstrzykuje do gier.

Panel [Stan gry](game-health.md) gry ma wiersz Powiadomienia. Mówi, jak dostarczono ostatnie powiadomienie i dlaczego, na przykład *Działa - zastępstwo Windows aktywne*, oraz czy Windows je zatrzymał.

### Lokalna transmisja {#local-broadcast}

**Lokalna transmisja (port 8082)** (tryb Zaawansowany) przekazuje każde powiadomienie innym programom na tym komputerze, na przykład nakładkom do streamu.

- Jest domyślnie włączona, dostępna tylko z tego komputera i sama nic nie pokazuje.
- Wyłącz ją, jeśli jej nie używasz.
- Ten sam adres obsługuje [źródło przeglądarki OBS](#show-unlocks-on-stream-obs).

### Dostarczanie w Linuksie {#delivery-on-linux}

W Linuksie **Dostarczanie w Linuksie** ustala, jak dociera każdy rodzaj powiadomienia: odblokowania, rzadkie odblokowania, ukończenie w 100%, każdy emulator, postęp i czas gry.

| Wybór | Co dostajesz |
|---|---|
| **Automatycznie** (domyślnie) | Podąża za trybem powyżej i w trybie gry używa powiadomienia Steam, gdy wtyczka Decky jest zainstalowana. |
| **Animowane okno** | Własne okienko AW Next. |
| **Powiadomienie Steam (Decky)** | Własne powiadomienie Steam, przez [wtyczkę Decky](#the-decky-plugin). |
| **Powiadomienie systemowe** | Powiadomienie pulpitu. |

## Priorytetowe powiadomienia Windows {#priority-windows-notifications}

Gry pełnoekranowe i automatyczne reguły Windows mogą włączyć **Nie przeszkadzać**, co ukrywa zwykłe powiadomienia. **Powiadomienia priorytetowe** przepuszczają odblokowania.

1. Włącz **Powiadomienia priorytetowe**.
2. Windows raz pyta, czy AW Next może je wysyłać. Zaakceptuj.

Odpowiedź zmienisz później w ustawieniach powiadomień Windows. Opcja jest domyślnie wyłączona, dotyczy tylko odblokowań i ukończeń (nie postępu ani czasu gry) i wymaga Windows 11. W Windows 10 nic nie robi. Zobacz [dokumentację Microsoftu o powiadomieniach aplikacji](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Gry uruchamiane przez Steam {#games-steam-runs}

Steam pokazuje własne okienko dla gier, które uruchamia, więc AW Next domyślnie wtedy milczy.

- Włącz **Gry klienta Steam**, aby dostać także powiadomienie AW Next, z dźwiękiem, rzadkością i zrzutem. Dotyczy to też gier dodanych przez SteamTools, LuaTools lub GreenLuma.
- Aby zostawić tylko powiadomienie AW Next, wyłącz **Steam > Ustawienia > Powiadomienia > Odblokowuję osiągnięcie**.

## Wygląd i dźwięk {#look-and-sound}

### Wygląd okienka {#the-popups-look}

Wygląd okienka to **preset**: dziesięć jest w aplikacji, a własne możesz tworzyć i udostępniać. Zobacz [Presety powiadomień](presets.md). **Nieprzezroczystość** (od 30% do 100%) ustala, jak przezroczyste jest okienko.

### Dźwięki {#sounds}

- **Dźwięk** przyjmuje pliki `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` lub `.aac`. **Losowy** odtwarza za każdym razem inny z twoich plików.
- **Dźwięk rzadkiego osiągnięcia**, **Dźwięk ukończenia na 100%** i **Dźwięk postępu** (tryb Zaawansowany) dają tym okienkom własny dźwięk albo **Brak** dla ciszy.
- **Dźwięk brązu**, **Dźwięk srebra** i **Dźwięk złota** (tryb Zaawansowany) podążają za poziomem pokazanym w okienku, w obu trybach rzadkości i dla prawdziwych trofeów z konsol. Z opcją **Taki sam jak odblokowania** zachowują dźwięk rzadkich, jeśli ma zastosowanie, a w przeciwnym razie zwykły. Każdy poziom ma też własną głośność.
- Dźwięk wybrany dla gry w jej własnym panelu nadal wygrywa, ale gra ustawiona na ciszę zostaje cicha.
- Udostępniony preset może mieć własny dźwięk, który zastępuje wybrany tutaj. Zobacz [Udostępnianie presetu](presets.md#share-a-preset).
- Głośność okienka sięga od 0% do 200%. **Głośność rzadkich**, **Głośność platyny** i **Głośność postępu** (tryb zaawansowany) nadają tym okienkom własną głośność; pozostawione na domyślnej wartości podążają za główną głośnością. Powiadomienia Windows grają z głośnością systemu.
- Czas wyświetlania wynika z presetu albo ze stałej wartości. Powiadomienia o czasie gry są ciche.

### Emulatory i recomp {#emulators-and-recomp}

**Emulatory i recomp** daje każdej konsoli własny preset, dźwięk i głośność:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Przekompilowane porty PC podążają za wyborem swojej konsoli. **Taki sam jak główny** zachowuje główne ustawienia.

## Położenie i skala {#position-and-scale}

Wybierz róg, krawędź albo środek. Położenie mierzy się względem całego ekranu, więc okienko na dole dotyka krawędzi ekranu, a nie wierzchu paska zadań.

- **Zmień położenie wyskakującego okna** pozwala przeciągnąć je w dowolne miejsce. To miejsce jest zapisywane dokładnie i wraca na ekran, jeśli jego monitora już nie ma.
- **Rozmiar** skaluje całe okienko.
- **Pozycja dla każdego ustawienia** na karcie **Presety powiadomień** daje jednemu ustawieniu własną pozycję i odległość od krawędzi, dzięki czemu ustawienie emulatora może stać w innym rogu. **Taki sam jak główny** korzysta z ustawień powyżej, a pozycja wybrana w panelu gry nadal ma pierwszeństwo.
- Przy kilku ekranach okienko pojawia się na ekranie gry, w którą grasz. Powiadomienia Windows zawsze pojawiają się na ekranie głównym.

### Okienka postępu {#progress-popups}

Okienka postępu ogłaszają licznik, który idzie naprzód (pokonaj 50 wrogów, przejedź 100 km).

- **Pozycja postępu** i **Rozmiar postępu** (tryb Zaawansowany) dają im własne miejsce i rozmiar.
- **Kamienie milowe postępu** (tryb Zaawansowany) pokazują okienko tylko wtedy, gdy licznik przekroczy kolejne 10, 25 lub 50% celu. Samo odblokowanie jest zawsze pokazywane.

Lista nakładki ma własne skróty klawiszowe (zobacz [przewodnik po nakładce](overlay.md#keyboard-shortcuts-overlay-open)) i można nią sterować gamepadem (zobacz [przewodnik po kontrolerze](controller.md)).

### Okienka czasu gry {#playtime-popups}

Gdy **Powiadomienia o czasie gry** są włączone, okienko informuje o uruchomieniu gry, a po jej zamknięciu o tym, ile grałeś.

- **Ustawienie przy uruchomieniu gry** i **Ustawienie na koniec sesji** wybierają ustawienie, które rysuje każde okienko, więc oba mogą wyglądać inaczej. **Taki sam jak odblokowania** zachowuje ustawienie i pozycję odblokowań. Inne ustawienie działa dla każdej gry, także tej z własnym ustawieniem, w pozycji nadanej przez **Pozycja dla każdego ustawienia**, jeśli ją ma.
- **Uruchomienie gry** i **Koniec sesji** przyjmują własny tytuł i tekst: `{game}` to nazwa gry, `{duration}` czas gry. Puste pole zostawia zwykły tekst. Okienko i powiadomienia systemowe pokazują te same słowa.
- **Pasek postępu osiągnięć** (domyślnie wyłączony) dodaje do obu okienek i do powiadomień systemowych pasek z odblokowanymi dotąd osiągnięciami, na przykład 12/50. Gra musi mieć w bibliotece listę osiągnięć.
- W **Presety powiadomień** przyciski **Początek gry** i **Koniec gry** nad podglądem pokazują, jak dane ustawienie je rysuje.

## Zachowanie dla gry {#per-game-behavior}

Otwórz panel narzędzi gry i wybierz **Powiadomienia**, aby dać jej własny preset, położenie, dźwięk lub skalę.

- To, czego nie zmienisz, podąża za ustawieniem ogólnym.
- Przyciski testowe w tym miejscu pokazują tę grę z jej obrazem bez ruszania twojego postępu.
- Kliknij grę prawym przyciskiem i wybierz **Wycisz powiadomienia o postępie**, aby wyciszyć jej okienka postępu, zachowując odblokowania.
- Dla gry, która sama pokazuje okienka osiągnięć, kliknij ją prawym przyciskiem i odznacz **Ustawienia gry > Pokazuj powiadomienia**. AW Next dalej ją śledzi, ale nie pokazuje dla niej żadnego okienka ani powiadomienia systemowego, także o czasie gry. Zrzuty ekranu, klipy i źródło przeglądarki OBS nadal reagują na jej odblokowania.

### Rzadkie osiągnięcia {#rare-achievements}

Rzadkie osiągnięcie pokazuje swój odsetek odblokowań i rzadki styl presetu:

| Stopień | Odsetek odblokowań |
|---|---|
| **Złoto** | 5% lub mniej |
| **Srebro** | do 10% |
| **Brąz** | do 15% |

Zmień te progi przez **Ustawienia > Ogólne > Progi rzadkości** ustawione na Niestandardowe (tryb Zaawansowany).

### Tryb trofeów {#trophy-mode}

Ustaw **Ustawienia > Ogólne > Odznaki rzadkości** na **Wszystkie, styl PlayStation**, aby oceniać każde osiągnięcie według odsetka odblokowań, jak trofea PlayStation:

| Stopień | Odsetek odblokowań |
|---|---|
| **Złoto** | poniżej 20% |
| **Srebro** | poniżej 50% |
| **Brąz** | w pozostałych przypadkach lub przy nieznanym odsetku |

**Progi rzadkości** przesuwają te granice. Stopnie widać na stronie gry, w nakładce, w profilu i w powiadomieniach.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="Nagłówek profilu z liczbą trofeów platynowych, złotych, srebrnych, brązowych i zwykłych" loading="lazy" decoding="async"></picture><br>
<sub>Profil liczy każde odblokowanie według stopnia, z platyną za ukończone gry</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Strona gry, na której każde osiągnięcie ma stopień złoty, srebrny lub brązowy" loading="lazy" decoding="async"></picture><br>
<sub>Na stronie gry każde osiągnięcie ma swój stopień i odsetek graczy, którzy je mają</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Okienko odblokowania w stylu złotym" loading="lazy" decoding="async"></picture><br>
<sub>Złote odblokowanie w presecie AW Next</sub>
</div>

### Platyna {#platinum}

- Każde źródło może pokazać okienko platyny po ukończeniu gry. Własne osiągnięcie gry „zdobądź wszystkie osiągnięcia” liczy się jako jej platyna. Osiągnięcie „zdobądź wszystkie trofea” też się liczy, gdy odblokujesz je jako ostatnie: okienko platyny pokazuje je wtedy raz, z jego nazwą i ikoną.
- Z kontem PlayStation połączonym w **Ustawienia > Konta** gra, która wyszła też na PlayStation, używa swojej prawdziwej listy trofeów: każde osiągnięcie dostaje stopień pasującego trofeum, a prawdziwa platyna pojawia się z nazwą i ikoną. Emulatory PlayStation zachowują własne trofea.
- Domyślnie platyna przychodzi po ukończeniu gry podstawowej, jak na PlayStation, bez DLC. **Ustawienia > Powiadomienia > Platyna wymaga** przełącza między **Gra podstawowa** a **Razem z DLC**. Przy **Razem z DLC** własne platynowe osiągnięcie gry zdobyte przed resztą listy pokazuje się jako zwykłe osiągnięcie. Platyna przychodzi, gdy wszystko jest odblokowane.
- **Ustawienia > Powiadomienia > Obrazki trofeów PlayStation** (domyślnie wyłączone) pokazuje przy odblokowaniu obrazek trofeum z PlayStation, jeśli nie ma on tła. Wiele trofeów to też zwykłe kwadraty: one oraz gry bez listy PlayStation zachowują swój zwykły obrazek.
- W grze z DLC **Tylko platyna** na stronie gry ukrywa to, czego platyna nie potrzebuje.
- **Platyna solo** na tej samej stronie pomija w platynie osiągnięcia wieloosobowe i sieciowe gry. Kliknij osiągnięcie prawym przyciskiem, aby je pominąć lub znów wliczyć.

Osiągnięcia usunięte przez Steam z gry przestają się liczyć: zostają wyszarzone na dole listy, oznaczone *Usunięte ze Steam*. AW Next zauważa to w ciągu 3 dni, albo od razu przez **Ustawienia > Zaawansowane > Ponownie sprawdź listy osiągnięć**.

## Odblokowania na streamie (OBS) {#show-unlocks-on-stream-obs}

Przechwytywanie okienka jako okna nie działa, bo żyje ono tylko kilka sekund. Użyj zamiast tego źródła **Przeglądarka**.

1. W **Ustawienia > Przechwytywanie > Źródło przeglądarki OBS** (tryb Zaawansowany) **Podgląd** otwiera stronę w przeglądarce z przykładowym odblokowaniem co dziesięć sekund, a **Kopiuj odnośnik** kopiuje jej adres.
2. W OBS: **+ > Przeglądarka** i wklej adres w polu **URL**.
3. Ustaw dowolną **Szerokość** i **Wysokość**. Karta wypełnia ramkę.

Źródło pokazuje ten sam preset, obraz i rzadkość co okienko, a przyciski testowe trafiają tam niezależnie od trybu dostarczania.

> [!TIP]
> **Większe źródło daje ostrzejszą kartę.** Zrób źródło mniej więcej dwa razy większe od presetu i pomniejsz je o połowę w scenie. `http://127.0.0.1:8082/obs/_config` podaje oba rozmiary.

### Opcje {#options}

Dopisz je do adresu, `?first=x&then=y`:

| Opcja | Efekt |
|---|---|
| `?test=1` | Przykładowe odblokowanie co dziesięć sekund, do ustawienia źródła. Potem je usuń. |
| `?scale=2` | Stałe powiększenie zamiast wypełniania źródła. `?scale=app` używa skali z Ustawień. |
| `?duration=8000` | Trzyma każdą kartę na ekranie przez tyle milisekund. |
| `?sound=1` | Odtwarza dźwięk powiadomienia w źródle, żeby trafił na stream bez przechwytywania dźwięku pulpitu. Zaznacz **Kontroluj dźwięk przez OBS** w źródle. |
| `/obs/preset/Xbox/` | Używa tego presetu na streamie, niezależnie od presetu na pulpicie. Działają też twoje presety. |

### Uwagi {#notes}

- Strona jest pusta między odblokowaniami i nic nie kosztuje, dopóki jakieś nie przyjdzie.
- Dostęp do niej ma tylko ten komputer.
- Adres obsługuje tylko pierwsza uruchomiona kopia AW Next. Jeśli druga kopia albo inny program zajmuje port 8082, źródło zostaje puste: zamknij intruza, a połączy się ponownie w kilka sekund.
- Jeśli źródło jest puste przy prawdziwym odblokowaniu, sprawdź, czy działają przyciski testowe, a potem czy wiersz **Lokalna transmisja (port 8082)** jest włączony.

## Osiągnięcia na stronach biblioteki Steam {#achievements-on-steams-library-pages}

Steam nie pokazuje osiągnięć dla skrótu spoza Steama. Dwa dodatki wypełniają tę lukę:

- Wtyczka Millennium (w folderze `millennium/` repozytorium) dodaje je do strony skrótu: własną sekcję osiągnięć Steama, licznik, pełną listę i kartę „Twoje rzeczy” w Big Picture. Skrót jest najlepiej rozpoznawany, gdy uruchamia ten sam exe co **Plik gry** tej gry w AW Next.
- Rozszerzenie Playnite w `playnite/` robi to samo dla biblioteki Playnite i działa też przy zamkniętym AW Next, z listy jego ostatniego skanowania.

README każdego z nich opisuje instalację. W Windows AW Next aktualizuje oba po instalacji.

### Napisz własną wtyczkę {#write-your-own-plugin}

Połącz się z `ws://127.0.0.1:8082` i poproś o jedną grę:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Każde pole poza `cmd` jest opcjonalne. AW Next próbuje exe, folderu gry lub ROM-u w opcjach uruchamiania, AppID Steam, launchera w folderze gry, nazwy exe, a na końcu dokładnego tytułu, i odpowiada „nie znaleziono”, gdy jakiś krok pasuje do kilku gier. Odpowiedź:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` jest w sekundach Unix. `rarity` i `progress` (`{ "current": 6, "max": 50 }`) pojawiają się tylko, gdy są znane. Ikona zapisana na tym komputerze przychodzi jako adres `http://127.0.0.1:8082/bridge/icon/...`.
- Gdy odblokowanie w strumieniu ma `id` gry w `appID`, zapytaj ponownie, aby odświeżyć.
- Łączyć się mogą tylko strony samego Steama (`https://steamloopback.host`) i natywne programy; strony internetowe są odrzucane. Ustawione hasło websocket jest wymagane.
- Nie łącz się jako `?client=decky`: ta nazwa jest zarezerwowana dla wtyczek Decky do wersji 0.1.0 i mówi AW Next, że powiadomienia pokazuje Steam.

## Wtyczka Decky {#the-decky-plugin}

W Linuksie wtyczka Decky pokazuje powiadomienia AW Next jako powiadomienia Steam w trybie gry i dodaje panel szybkiego dostępu z twoimi osiągnięciami, w języku AW Next. Rozmawia z AW Next przez lokalny most, nigdy przez sieć.

- AW Next zapisuje `aw-next-decky/bridge.json` obok gniazda w twoim folderze uruchomieniowym (`$XDG_RUNTIME_DIR`). Oba może czytać tylko twój użytkownik, a plik zawiera token tworzony przy każdym uruchomieniu AW Next.
- Wtyczka zgłasza każde powiadomienie: przekazane do Steam, pokazane, kliknięte albo nieudane.
- Jeśli Steam nie dostał powiadomienia w ciągu 2,5 sekundy albo wtyczka zgłosi błąd, AW Next pokazuje zamiast tego własne okienko. Powiadomienie nigdy nie pojawia się dwa razy.
- Wtyczki do wersji 0.1.0, które czytają lokalne nadawanie, na razie nadal działają. Zaktualizuj wtyczkę.

[README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) wtyczki wyjaśnia, jak ją zbudować i zainstalować.

## Zrzuty ekranu na pamiątkę {#screenshot-souvenirs}

**Zrzut przy odblokowaniu** (**Ustawienia > Przechwytywanie**) zapisuje obraz ekranu tuż po pojawieniu się osiągnięcia, razem z okienkiem.

- Plik to `<folder>\<game>\<achievement> - <date>.png`.
- Folder to `Pictures\Achievement Watcher Next`, chyba że wybierzesz inny; **Otwórz folder** go otwiera.
- Przy kilku monitorach zapisywany jest monitor gry.
- Zdjęcie jest robione, gdy tekst okienka jest narysowany i przestał się ruszać. Okienko, które w ciągu 15 sekund nic nie narysuje, nie dostaje zrzutu; jego klip i tak jest zapisywany.

**Zrzuty ekranu HDR** (tryb Zaawansowany, Windows) są ustawione na **Automatycznie**: gdy na ekranie gry działa HDR Windows, kolory są przeliczane, żeby obraz nie wyglądał na wyblakły. Jeśli to się nie uda, robiony jest zwykły zrzut, więc nic nie ginie.

**Dla których osiągnięć**, zarówno w części ze zrzutami ekranu, jak i z klipami w **Ustawienia >
Przechwytywanie**, wybiera rzadkości warte zapisania: na przykład zrzuty ekranu dla brązów, a klipy
dla sreber i złot. To te same rzadkości, które pokazują powiadomienia, a dopóki nic nie wybierzesz,
zapisywane jest wszystko.

**Ostrzeżenie o rozmiarze**, niżej, jest na początku wyłączone. Wybierz rozmiar, a AW Next powiadomi
Cię raz, gdy zrzuty ekranu i klipy łącznie go przekroczą. Strona pokazuje też, ile zajmują teraz.
Nic nigdy nie jest usuwane za Ciebie.

## Klipy wideo {#video-clips}

**Klip wideo po odblokowaniu** (**Ustawienia > Przechwytywanie**) działa jak wideo z trofeum na konsoli. Jest wyłączony, dopóki go nie włączysz.

1. Gdy działa śledzona gra, ostatnie sekundy są trzymane w pamięci.
2. Gdy pojawi się osiągnięcie, fragment wokół niego jest zapisywany jako `<folder>\<game>\<achievement> - <date>.mp4`, w `Videos\Achievement Watcher Next`, chyba że wybierzesz inny folder.
3. Osiągnięcia odblokowane blisko siebie dzielą jeden klip, chyba że **Odblokowania blisko siebie** ustawisz na **Jeden na osiągnięcie**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Ustawienia, Przechwytywanie: sekcja Klip wideo z przełącznikiem" loading="lazy" decoding="async"></picture><br>
<sub>Sekcja Klip wideo jest w karcie Przechwytywanie i pozostaje wyłączona, dopóki jej nie włączysz</sub>
</div>

### Ustawienia klipu {#clip-settings}

Większość wierszy pojawia się tylko w trybie Zaawansowanym. Rozmiar podany pod nimi to maksimum jednego klipu.

| Ustawienie | Wybór | Domyślnie |
|---|---|---|
| Długość klipu | Od 10 do 60 sekund | 20 s |
| Przed odblokowaniem | Od 0 sekund do całego klipu. Zwiększ, jeśli powiadomienia przychodzą późno w ciężkich grach | Połowa klipu |
| Format | H.264, HEVC lub AV1, zapisywane jako MP4 | H.264 |
| Rozdzielczość | Ekran, 2160p, 1440p, 1080p lub 720p, nigdy powyżej ekranu | 1080p |
| Liczba klatek | 30 FPS, 60 FPS lub Bez limitu (odświeżanie twojego ekranu) | 30 FPS |
| Jakość | Niska, Średnia lub Wysoka | Średnia |
| Dźwięk | Tylko gra albo cały komputer | Tylko gra |
| Nagrywany obszar | Okno gry albo cały ekran | Okno gry |
| Odblokowania blisko siebie | Jeden klip na wszystkie albo jeden na osiągnięcie | Jeden klip |
| Nagrywanie (Windows) | AW Next, NVIDIA Instant Replay lub AMD Instant Replay | AW Next |
| Usuń powtórkę sterownika | Włączone lub Wyłączone | Wyłączone |
| Łącz bliskie zapisy | Włączone lub Wyłączone | Wyłączone |

### Warto wiedzieć {#good-to-know}

- **Koszt.** Nic nie działa, gdy nie działa żadna gra. Nagrywanie używa kodera wideo karty graficznej, znacznie poniżej 1% procesora i około 70 do 110 MB pamięci. Przed odblokowaniem nic nie jest zapisywane.
- **Format.** H.264 odtwarza się wszędzie, także na Discordzie i telefonach. HEVC i AV1 dają mniejsze pliki; AV1 wymaga karty GeForce RTX 40, Radeon RX 7000, Intel Arc lub nowszej. Bez wybranego formatu klip jest nagrywany w H.264. Karta bez kodera H.264 nagrywa procesorem, najwyżej w 1080p i 30 FPS.
- **Okno gry** nagrywa samą grę, bez innych okien i okienek AW Next. W Windows 10 ekran jest przycinany do okna gry, więc okno nad grą będzie widać. **Cały ekran** nagrywa monitor gry razem z okienkami. Bardzo stara gra w wyłącznym pełnym ekranie może dać czarne klatki.
- **Tylko gra** pomija czat głosowy i muzykę. Jeśli to niemożliwe, nagrywany jest cały komputer.
- Przy włączonym HDR Windows klipy dostają tę samą korekcję kolorów co zrzuty.
- Jeśli nagrywarka przestaje odpowiadać, AW Next ją restartuje i po pięciu próbach rezygnuje dla tej gry.
- Przy **NVIDIA lub AMD Instant Replay** nagrywa sterownik grafiki. Po każdym odblokowaniu zapisuje swoją powtórkę, a odblokowanie jest wycinane z tego pliku bez ponownego kodowania; przy AMD AW Next naciska twój skrót zapisu Instant Replay. Najpierw włącz Instant Replay i przechwytywanie pulpitu w NVIDIA App lub AMD Software. **Usuń powtórkę sterownika** usuwa potem tylko plik zapisany dla tego klipu i tylko wtedy, gdy nic go nie zmieniło. **Łącz bliskie zapisy** trzyma każdą powtórkę do 145 sekund (najwyżej 32 pliki lub 16 GB), aby odblokowanie bliskie wcześniejszemu wyciąć z obu zapisów.

## Ponowne obejrzenie pamiątki {#seeing-a-souvenir-again}

- Kliknij prawym przyciskiem odblokowane osiągnięcie i wybierz **Pokaż zrzut** lub **Pokaż klip**, aby otworzyć je w przeglądarce, z **Pokaż w folderze**, aby znaleźć plik.
- W nakładce w grze małe przyciski pod **Odblokowane** otwierają tę samą przeglądarkę. Na kontrolerze lewo i prawo przełączają, A odtwarza klip, a B zamyka.
- Zmiana nazwy gry lub języka aplikacji nie gubi powiązania.

## Gdy test lub odblokowanie się nie pojawia {#if-a-test-or-unlock-does-not-appear}

1. Sprawdź, czy powiadomienia są włączone, i przeczytaj wiersz Powiadomienia w panelu **[Stan gry](game-health.md)** danej gry.
2. Sprawdź, czy działa śledzenie w tle.
3. Dla okienka wybierz prawidłowy preset i przetestuj ponownie poza grą w wyłącznym pełnym ekranie, albo użyj trybu **Automatycznie**.
4. Jeśli gra pełnoekranowa lub Nie przeszkadzać ukrywa powiadomienia Windows, włącz **Powiadomienia priorytetowe** i zaakceptuj prośbę Windows.
5. Sprawdź AW Next w ustawieniach powiadomień Windows.
6. Otwórz **Ustawienia > Zaawansowane > Diagnostyka** i przejrzyj dzienniki.

Jeśli to nie pomoże, zobacz [Rozwiązywanie problemów](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>

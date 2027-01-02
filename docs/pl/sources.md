---
title: "Zgodne źródła"
description: "Wszystkie źródła gier, które czyta Achievement Watcher Next - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, emulatory i RetroAchievements - oraz czego każde z nich wymaga."
---

# Zgodne źródła

**Źródło** to miejsce, z którego AW Next odczytuje osiągnięcia: launcher, plik zapisu emulatora Steam, emulator konsoli albo port na PC. Każde ma swój przełącznik:

- **Ustawienia > Źródło**: oficjalne platformy, zapisy zgodne ze Steam i pamięć biblioteki.
- **Ustawienia > Konsole i porty**: emulatory konsol, RetroAchievements, zrekompilowane porty oraz poprawki i porty na PC.
- **Ustawienia > Konta**: wszystkie opcjonalne logowania (zobacz [Połączone konta](#connected-accounts)).

Nie potrzeba ani klucza Steam Web API, ani konta. Po włączeniu źródła odśwież bibliotekę.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Ustawienia - Źródła gier"></picture><br>
<sub>Każde źródło ma własny przełącznik; tarcza oznacza oficjalne platformy</sub>
</div>

## Biblioteki oficjalnych platform {#official-platform-libraries}

Odczytują dane samego launchera i mają tarczę w **Ustawienia > Źródło**. Każdy wiersz pokazuje też, czy jego konto jest połączone, z odnośnikiem do **Ustawienia > Konta**.

| Źródło | Co odczytuje AW Next | Czego potrzebuje |
|---|---|---|
| **Steam** | Twoje gry i osiągnięcia z plików Steam na tym komputerze | Zainstalowany Steam |
| **GOG Galaxy** | Lokalne dane Galaxy, starsze zapisy GOG i UniverseLAN | Zainstalowany GOG Galaxy lub gra z UniverseLAN |
| **Ubisoft Connect** | Lokalne dane Ubisoft Connect i starsze zapisy Uplay; z kontem twoje gry Ubisoft | Zainstalowany Ubisoft Connect lub konto |
| **Epic Games** | Zainstalowane gry; z kontem cała biblioteka i jej osiągnięcia | Launcher Epic Games lub konto |
| **Xbox PC** | Zainstalowane gry z Game Pass i Microsoft Store; z kontem biblioteka i jej osiągnięcia | Aplikacja Xbox lub konto |
| **EA Desktop** | Gry uruchomione z aplikacji EA, z jej lokalnego dziennika; z kontem twoje gry EA | Aplikacja EA lub konto |
| **Rockstar Games Launcher** | Gry, które zainstalował; z kontem, które osiągnięcia odblokowałeś, oraz gry, w które tu grałeś i które odinstalowałeś | Launcher; konto do osiągnięć |

**Steam**, **Epic Games** i **Xbox PC** oferują **Brak**, **Zainstalowane** (gry na tym komputerze) albo **Posiadane** (wszystko, co ma konto, co wymaga konta). **GOG Galaxy** oferuje **Brak**, **Zainstalowane** albo **Zagrane**, co zachowuje też odinstalowane gry.

> [!NOTE]
> Osiągnięcia Steam są odczytywane z plików Steam na tym komputerze, więc prywatny profil działa dla każdej gry granej tutaj, a kafelek aktualizuje się, gdy tylko Steam zapisze osiągnięcie. Gry dodane przez LuaTools lub SteamTools są odczytywane nawet przy **Steam** ustawionym na **Brak**. Włącz **Gry klienta Steam** w Powiadomieniach, jeśli chcesz dla nich także okienko AW Next (zobacz [Powiadomienia](notifications.md#games-steam-runs)).

> [!NOTE]
> Bez konta **EA Desktop** pokazuje grę po jej pierwszym uruchomieniu z aplikacji EA, a gry z **Rockstar Games Launcher** pokazują wszystkie osiągnięcia jako zablokowane.

### Połączone konta {#connected-accounts}

**Ustawienia > Konta** zbiera wszystkie logowania. Wszystkie są opcjonalne, każde dodaje to, czego ten komputer sam nie widzi, a każda sesja jest zapisywana w zaszyfrowanej postaci na tym komputerze. Połączona biblioteka sama podąża za kontem, po każdym uruchomieniu i co 6 godzin; **Odśwież teraz** pobiera ją od razu.

| Konto | Co daje połączenie |
|---|---|
| **Steam** | Przy źródle Steam ustawionym na **Posiadane**: **Dodaj gry, które posiadasz** i **Dodaj gry udostępnione tobie przez Rodzinę Steam** (domyślnie wyłączone, bo mocno wydłużają pierwsze skanowanie). Pierwsza opcja przywraca też gry, w których masz odblokowane osiągnięcia, a których już nie masz. Gra, z której nic nie da się odczytać na tym komputerze, jest odczytywana z twojego profilu Steam, którego szczegóły gier muszą być publiczne. **Ukryj gry, których nie ma już w twojej bibliotece Steam** usuwa pozostałości. Logujesz się na stronie Valve. |
| **Epic Games** | Twoje odblokowane osiągnięcia, a przy **Posiadane** cała biblioteka. Nazwy, opisy i rzadkość zainstalowanych gier działają bez konta. |
| **Xbox PC** | Osiągnięcia i rzadkość z Xbox Network, a przy **Posiadane** gry grane tylko gdzie indziej. |
| **PlayStation** | Twoje gry i trofea PlayStation, z odsetkiem Sony dla każdego trofeum. Logowanie trwa tygodniami i samo się odnawia. Możesz też dodać po nazwie grę, której nie masz. Gra z innego sklepu, która wyszła też na PlayStation, pokazuje swoją prawdziwą platynę (zobacz [tryb trofeów](notifications.md#trophy-mode)). |
| **EA** | Osiągnięcia gier EA na twoim koncie, także te, których aplikacja EA nie zapisuje na tym komputerze. |
| **Ubisoft** | Gry należące do twojego konta Ubisoft, zainstalowane na tym komputerze lub nie, z ich osiągnięciami i datami odblokowania; to, co Ubisoft Connect zapisuje na tym komputerze, nadal ma pierwszeństwo. AW Next otwiera własną stronę logowania Ubisoft i nigdy nie widzi twojego hasła. Zaznacz tam **Remember me**, inaczej logowanie trwa tylko około trzech godzin. Biblioteka jest pobierana ponownie podczas skanowania, gdy ma 6 godzin. |
| **Rockstar Games** | Które osiągnięcia odblokowałeś i kiedy, w grach zainstalowanych przez Rockstar Games Launcher. Gra, której listy brakuje w `Documents\Rockstar Games\Social Club\Titles`, pozostaje całkiem zablokowana. |
| **RetroAchievements** | Twoje gry z emulatorów. Zobacz [RetroAchievements](#retroachievements). |

Ta sama karta ma jeszcze trzy sekcje:

- **Główne konto Steam**: przy kilku kontach Steam na tym komputerze pokazuj osiągnięcia tylko jednego.
- **Biblioteki Steam**: każdy folder biblioteki Steam na tym komputerze. Wyłącz jeden, aby pominąć jego gry, na przykład dysk służący tylko do przechowywania.
- **Import z PS3 lub PS4**: dla konsoli z jailbreakiem w twojej sieci domowej, gdy nie możesz zalogować się do PSN. Wpisz adres IP konsoli, kliknij **Znajdź konta**, wybierz jedno, a potem **Importuj trofea**. Pliki trofeów są odczytywane przez FTP i nic nie jest zapisywane na konsoli. Port FTP to 21 na PS3 i 2121 na PS4, chyba że go zmieniłeś.

Kafelek ma małą plakietkę z tym, co konto przekazało AW Next: kupione w tym sklepie, udostępnione przez Rodzinę Steam albo już nie w twojej bibliotece.

## Zapisy zgodne ze Steam {#steam-compatible-saves}

AW Next odczytuje pliki zapisywane przez emulatory Steam: **Goldberg** i **GBE Fork** (które AW Next potrafi też zainstalować i naprawić), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, emulatory **Nemirtingas** oraz wydania sceny, takie jak **CODEX**, **RUNE** i **CPY**. Jeśli gra zapisuje w nietypowym miejscu, dodaj jej folder w **Ustawienia > Foldery**.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Ustawienia - Foldery" loading="lazy" decoding="async"></picture><br>
<sub>Foldery, które AW Next sprawdza sam, i te, które dodajesz: zapisy jednej gry albo cała biblioteka</sub>
</div>

Przenośna kopia CODEX, RUNE lub CPY trzyma zapisy w folderze gry: dodaj ten folder, a gra zostanie znaleziona, nawet przed pierwszym osiągnięciem (pokaże się z 0%). Możesz też dodać całą bibliotekę gier.

Gdy folderu nie da się użyć, AW Next mówi dlaczego: nie ma w nim czytelnego pliku osiągnięć, niczego związanego z osiągnięciami albo jest to wydanie **aplikacji EA**, którego osiągnięcia są na koncie EA i trafiają przez źródło EA.

Pięć przypadków jest obsługiwanych osobno:

- **Goldberg SocialClub**: wariant Rockstar z własnym przełącznikiem. Pokazuje też GTA IV Complete Edition od Razor1911, które nie zapisuje osiągnięć; Game Health proponuje przełączenie go na GBE Fork.
- **Red Dead Redemption 1 i 2**: kopia offline nie zapisuje osiągnięć, nawet z emulatorem Steam. Mod zapisuje je tam, skąd czyta je AW Next. W przypadku [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054) wczytaj zapis i naciśnij F5 w grze: przywraca to także to, co już zostało zrobione. Mod do [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) działa sam, ale liczy tylko osiągnięcia zdobyte po jego zainstalowaniu, a sami go nie testowaliśmy.
- **anadius (EA)**: osiągnięcia z emulatora EA od anadiusa są odczytywane bez konfiguracji i dopasowywane do osiągnięć Steam danej gry. Gra, która nie jest już sprzedawana na Steam, nie zostanie znaleziona.
- **RUNE Ubisoft Connect**: znajdowane bez dodawania folderu, podąża za przełącznikiem **RUNE (Uplay R2)**.
- **Uplay R2**: gry Ubisoft z loaderem Goldberg Uplay. Ich narzędzia są w **Ustawienia > Ubisoft / Uplay R1/R2**; zobacz [Konfiguracja Uplay R2](uplay-r2.md).

Jeśli któraś z tych gier nie pokazuje osiągnięć, jej panel **Game Health** wskazuje brakujący element. Zobacz [Game Health](game-health.md) i [Konfiguracja Goldberg / GBE](emulator-setup.md).

## Emulatory konsol {#console-emulators}

Te przełączniki są w **Ustawienia > Konsole i porty**, w sekcji **Emulatory**. Każdy wiersz mówi, ile gier znalazł.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Ustawienia, Konsole i porty: przełączniki RPCS3, shadPS4, KytyPS5 i Xenia, każdy z liczbą znalezionych gier" loading="lazy" decoding="async"></picture><br>
<sub>Włącz emulatory, których używasz; każdy wiersz liczy znalezione gry</sub>
</div>

| Emulator | Konsola | Plik trofeów / osiągnięć |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` obok listy trofeów |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` w jego folderze `game_data` |
| **KytyPS5** | PlayStation 5 | `_Trophies` obok emulatora |
| **Xenia** | Xbox 360 | Pliki `.gpd` profilu |

Osiągnięcia są ogłaszane na bieżąco. AW Next podąża za ustawieniami każdego emulatora, gdy przenosi on swoje dane (przemapowany dysk RPCS3, `storage_root` Xenii, foldery gier launchera KytyPS5), więc przeniesiony folder danych można też dodać bezpośrednio w **Ustawienia > Foldery**. W KytyPS5 liczy się tylko użytkownik, jako który uruchamiana jest gra.

Gdy działa RPCS3, skrót [nakładki](overlay.md) otwiera uruchomioną grę.

## RetroAchievements {#retroachievements}

Gry z emulatora zgłaszającego do RetroAchievements pochodzą z twojego konta. Włącz przełącznik **RetroAchievements** w **Ustawienia > Konsole i porty**, a potem wpisz nazwę użytkownika i **Klucz Web API** z retroachievements.org/settings w **Ustawienia > Konta**.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Ustawienia, Źródła: przełącznik RetroAchievements nad kartami kont" loading="lazy" decoding="async"></picture><br>
<sub>Karta konta RetroAchievements</sub>
</div>

Każda gra, w którą grałeś, pojawia się sama, z datami odblokowania, punktami i rzadkością. Nowe osiągnięcia pokazują się w ciągu kilku sekund, gdy działa emulator taki jak RetroArch, DuckStation, PCSX2, PPSSPP czy Dolphin albo gdy gra działa z pliku wykonywalnego ustawionego dla niej w AW Next (rekompilacja lub port na PC z wbudowanym RetroAchievements), a w przeciwnym razie w ciągu kilku minut.

Zostaw RetroAchievements włączone w emulatorze, bo to on wysyła twoje osiągnięcia. Aby widzieć tylko okienko AW Next, ukryj okienko emulatora: w RetroArch **Settings > Achievements > Visibility > Unlock Notifications**. RetroBat nadpisuje `retroarch.cfg` przy każdym uruchomieniu, więc zamknij RetroBat i dodaj ten wiersz do `RetroBat\emulationstation\.emulationstation\es_settings.cfg`:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Tak samo użyj `cheevos_visibility_mastery` dla okienka mistrzostwa.

## Zrekompilowane porty i inne źródła {#recompiled-ports-and-other-sources}

Większość z nich znajduje **Inteligentne wyszukiwanie** w twoich bibliotekach gier, często przed pierwszym osiągnięciem. Jeśli nie, dodaj ich folder w **Ustawienia > Foldery**.

| Źródło | Przełącznik | Co obejmuje |
|---|---|---|
| **Gry z Xbox 360 zrekompilowane na PC** | **Xbox 360 Recomp** | Porty ReXGlue i XEXRecomp oraz podobne, np. Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 czy Saints Row (rozpoznawanych jest ponad osiemdziesiąt). Lista pochodzi z plików gry, rzadkość z Exophase. Gry XEXRecomp zapisują osiągnięcia w folderze `hdd` obok gry: **Inteligentne wyszukiwanie** je wykrywa, możesz też dodać folder gry w **Ustawienia > Foldery**. |
| **Profil konsoli Xbox 360** | **Xenia** | Profil zmodyfikowanego Xboksa 360 (RGH lub JTAG) z Aurorą. W **Ustawienia > Konsole i porty > Import z Xbox 360** włącz serwer FTP Aurory, wpisz adres IP konsoli, kliknij **Znajdź profile**, a potem **Importuj osiągnięcia** (domyślny login FTP Aurory to xboxftp / xboxftp). Profil jest kopiowany do folderu AW Next, a na konsoli nic nie jest zapisywane. Po grze zaimportuj ponownie, aby dostać nowe osiągnięcia. Działa też profil skopiowany ręcznie: plik nazwany identyfikatorem profilu w `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, którego folder dodajesz w **Ustawienia > Foldery**. |
| **Zmodyfikowany Nintendo Switch** | **TrophyNX / Greeny** | Gry śledzone na konsoli przez [TrophyNX](https://github.com/Imp3r1us/TrophyNX) lub [Greeny](https://github.com/JhondyDario/Greeny). Dodaj kartę SD albo kopię jej folderu `switch/TrophyNX` lub `config/greeny` w **Ustawienia > Foldery**, albo skopiuj je przez sieć domową w **Ustawienia > Konsole i porty > Importuj z Nintendo Switch**. Na karcie ani na konsoli nic nie jest zapisywane. Gra śledzona przez oba programy ma dwie karty. |
| **Gry z PS4 przeniesione na PC** | **PS4 Recomp** | Bloodborne, kolekcja Uncharted, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled i wiele innych, w tym porty zainstalowane przez Quiver Launcher. Lista trofeów pochodzi ze zrzutu oryginalnej gry, na który wskazuje port. |
| **Gry z PS3 przeniesione na PC** | **PS3 Recomp** | Porty ps3recomp i RACiT oraz porty z RecompLauncher, takie jak Vajra (*Asura's Wrath*), a także porty zapisujące trofea w `userdata/trophies`, np. God of War Collection PC (jedna karta na grę). Lista trofeów pochodzi z twojej własnej kopii gry (folder `PS3_GAME` lub odszyfrowany `.iso`). |
| **Gry z PS5 przeniesione na PC** | **PS5 Recomp** | Porty AnyPS5 i AnyKyty, takie jak Astro's Playroom (PlayroomNative) i Astro Bot (AstroHybrid). Zapisują osiągnięcia w folderze `_trophy` obok folderu `app0` gry, a lista trofeów pochodzi z samej gry. **Inteligentne wyszukiwanie** wykrywa te porty, możesz też dodać folder portu w **Ustawienia > Foldery**. Demon's Souls PC na razie nie zapisuje trofeów, więc się nie pojawia. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Poprawki i porty gier**, **MadnessPatch** | Kopia ze Steam z modem jest znajdowana sama. Nic nie jest odczytywane, dopóki `AchievementSupport` moda jest wyłączone. |
| **Porty na PC** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) i zrekompilowane porty, takie jak *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) oraz *Pikmin* 1 i 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 i 2 (SuperNova i Nebula). Ghostship, Super Mario All-Stars, G-Diffuser i Open Nectar zapisują obok gry: dodaj ich folder albo pozwól, by znalazło je Inteligentne wyszukiwanie. Gry ze Switcha zrekompilowane na PC, takie jak *Tears of the Kingdom* i *Super Mario Odyssey*, pokazują listę osiągnięć [TrophyNX](https://github.com/Imp3r1us/TrophyNX) odczytaną z ich zapisu. Jeśli port ma też własne osiągnięcia, kliknij grę prawym przyciskiem i wybierz, które pokazywać, w **Ustawienia gry > Lista osiągnięć**. |
| **Games for Windows LIVE** | **XLiveLessNess** (w Źródło) | Instalacje XLiveLessNess, razem z DLC. |
| **FINAL FANTASY VII (2013)** | brak | Znajdowane samo w Documents. |
| **Zapamiętuj widziane osiągnięcia** | **Pamięć biblioteki** | Zostawia grę na liście, gdy jej zapis zniknie, z osiągnięciami, które AW Next widział. |
| **Gry dodane ręcznie** | brak | Gra dodana przez tytuł i plik wykonywalny. Zobacz [Narzędzia zaawansowane](advanced.md#add-a-game-manually). |

## Listy z programu towarzyszącego {#lists-from-a-companion-program}

Dla autorów narzędzi śledzących grę, której AW Next nie potrafi odczytać. Zapisuj odblokowania tak jak RUNE, w folderze z własnym numerem, na przykład `C:\Users\Public\Documents\Steam\RUNE\1201707`, i umieść obok listę osiągnięć w `aw-achievements.json`. AW Next pokaże grę i ogłosi jej odblokowania.

`aw-achievements.json`, potem `achievements.ini`:

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

Wymagane są `name`, `appid` (ten sam numer co folder) i co najmniej jedno osiągnięcie. Każde `name` z listy odpowiada sekcji w `achievements.ini`. `type` jest opcjonalne: P, G, S lub B to platyna, złoto, srebro lub brąz. Obrazy to adresy internetowe albo pliki z tego folderu. AW Next nigdy nie zmienia listy i nie szuka numeru na Steam.

## Metadane Steam bez klucza API {#steam-metadata-without-an-api-key}

AW Next nie potrzebuje do list osiągnięć ani klucza Steam Web API, ani konta Steam. Pochodzą one z publicznych źródeł (najpierw publiczny punkt końcowy Steam, potem strona Steam Community, potem SteamHunters), w twoim języku, i są zapisywane w `%APPDATA%\Achievement Watcher Next\steam_cache\schema`, więc gry już widziane działają offline.

Osiągnięcie wycofane przez twórcę liczy się tylko, jeśli je zdobyłeś, tak jak na Steam. Osiągnięcia z DLC pokazują nazwę swojego DLC pod tytułem.

Aktualizacja gry może dodać osiągnięcia bez zapowiedzi, więc zapisana lista sprawdza się ponownie co 3 dni. Aby sprawdzić od razu, użyj **Ustawienia > Zaawansowane > Ponownie sprawdź listy osiągnięć**. **Automatyczne aktualizacje danych o osiągnięciach** w tym samym miejscu wyłącza automatyczne sprawdzanie; przycisk działa dalej.

## Źródła, których nie widzisz {#sources-you-do-not-see}

W trybie **Prostym** **Ustawienia > Źródło** ukrywa kilka rzadko używanych wierszy (GreenLuma, LumaPlay, emulatory Nemirtingas, Goldberg SocialClub), dopóki żadna gra w twojej bibliotece z nich nie pochodzi. Wracają, gdy tylko będą potrzebne, a tryb **Zaawansowany** zawsze pokazuje wszystkie.

---

*Konfiguracja według źródła: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>

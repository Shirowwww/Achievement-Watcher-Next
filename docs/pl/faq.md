---
title: "FAQ o trackerze osiągnięć"
description: "Krótkie odpowiedzi o kontach, źródłach, powiadomieniach, bezpieczeństwie, kopiach zapasowych i obsługiwanych platformach Achievement Watcher Next."
---

# FAQ śledzenia osiągnięć

Krótkie odpowiedzi na typowe pytania, każda z odnośnikiem do przewodnika na ten temat.

## Na start {#getting-set-up}

### Czy potrzebuję klucza Steam Web API albo konta? {#do-i-need-a-steam-web-api-key-or-an-account}
Nie. Listy osiągnięć pochodzą z publicznych źródeł bez klucza. Twoje osiągnięcia Steam są odczytywane z plików Steam na tym komputerze, więc prywatny profil działa dla każdej gry granej tutaj. Konta są opcjonalne: **Ustawienia > Konta** łączy Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games lub RetroAchievements, aby dodać to, czego ten komputer nie widzi, na przykład gry grane gdzie indziej. Sesje są zapisywane w zaszyfrowanej postaci na tym komputerze. Zobacz [Połączone konta](sources.md#connected-accounts).

### Na jakich systemach działa? {#which-platforms-does-it-run-on}
Windows 10 i 11 oraz Linux (x64). Nie trzeba instalować niczego więcej.

### Czy działa w Linuksie albo na Steam Decku? {#does-it-run-on-linux-or-the-steam-deck}
W Linuksie tak, jako beta: natywny AppImage dla GNOME i KDE Plasma, w Wayland lub X11. Znajduje gry uruchamiane przez Steam i Proton, Wine, Lutris, Heroic czy Bottles i sam się aktualizuje. Na Steam Decku też działa, jako beta: w trybie pulpitu, a z wtyczką Decky w trybie gry. Zobacz [Linux i Steam Deck](linux.md).

### Czy obsługuje RetroAchievements? {#does-it-support-retroachievements}
Tak. Włącz **RetroAchievements** w **Ustawienia > Konsole i porty**, a potem wpisz nazwę użytkownika i klucz Web API w **Ustawienia > Konta**. Twoje gry pojawią się same, a nowe osiągnięcia są ogłaszane, gdy działa emulator. Zobacz [RetroAchievements](sources.md#retroachievements).

### Czy pokazuje trofea PlayStation? {#does-it-show-playstation-trophies}
Tak. Połącz konto PlayStation w **Ustawienia > Konta** (logujesz się na stronie Sony), a twoje gry i trofea się pojawią, z odsetkiem Sony dla każdego trofeum. Logowanie trwa tygodniami i samo się odnawia. Konsolę PS3 lub PS4 z jailbreakiem można też odczytać przez FTP w tej samej karcie. Zobacz [Połączone konta](sources.md#connected-accounts).

### Czy działa offline? {#does-it-work-offline}
Tak, dla gier lokalnych i wszystkiego, co już widział. Nazwy, opisy i obrazy są pobierane raz i zapisywane w `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache` w Linuksie).

### Czy tracę coś w trybie Prostym? {#do-i-lose-anything-by-choosing-simple-mode}
Nie. Tryb Prosty ukrywa elementy i niczego nie wyłącza. Po powrocie do Zaawansowanego każdy element wraca ze swoją wartością. Zobacz [Pierwsze kroki](getting-started.md#simple-and-advanced).

### Czy może pokazać gry, które mam, ale nigdy nie zainstalowałem, albo osiągnięcia z innego komputera? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Tak. Ustaw źródło Steam na **Posiadane** i połącz konto Steam, a potem włącz **Dodaj gry, które posiadasz** lub **Dodaj gry udostępnione tobie przez Rodzinę Steam** w **Ustawienia > Konta**. Oba są domyślnie wyłączone, bo duża biblioteka mocno wydłuża pierwsze skanowanie. Gra bez niczego na tym komputerze jest wtedy odczytywana z twojego profilu Steam, którego szczegóły gier muszą być publiczne. Zobacz [Połączone konta](sources.md#connected-accounts).

## Biblioteka {#the-library}

### Brakuje gry {#a-game-is-missing}
Sprawdź, czy jej źródło jest włączone w **Ustawienia > Źródło** (lub **Konsole i porty**), uruchom **Inteligentne wyszukiwanie** w **Ustawienia > Foldery** i wyłącz **Pokaż tylko zainstalowane gry**. Pełna lista kroków jest w [Rozwiązywaniu problemów](troubleshooting.md#a-game-is-missing).

### Gra pokazuje „Brak osiągnięć” {#a-game-shows-no-achievements}
Gra nie ma osiągnięć. Zostaje w bibliotece, jej czas gry jest liczony i nie wchodzi do statystyk ukończenia. Ustawienie **Etykieta „Brak osiągnięć”** w **Ustawienia > Wygląd > Kafelki biblioteki** wpisuje te słowa na jej kafelek albo zostawia go pustym.

### Gra pokazuje 0%, choć odblokowałem osiągnięcia {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next znajduje listę osiągnięć, ale żadnego pliku odblokowań. Otwórz panel [Game Health](game-health.md) gry: wskazuje brakujący element i proponuje pasujące naprawy.

### Gra dodana ręcznie pokazuje „Tylko czas gry” {#a-game-i-added-by-hand-says-playtime-only}
AW Next liczy jej czas gry, ale nic na tym komputerze nie zapisuje jeszcze jej osiągnięć. Zastosuj poprawkę emulatora albo dodaj folder, w którym gra zapisuje osiągnięcia. Zobacz [Game Health](game-health.md#the-states).

### Folder repacka lub „QuickSFV” pojawia się jako gra {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
Starsze wersje brały instalatory i narzędzia repacków za gry. AW Next je teraz pomija. Ukryj lub usuń stare wpisy raz; nie wrócą.

### Gra dodana do Steam przez LuaTools lub SteamTools nie pokazuje osiągnięć {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Uruchom ją przez Steam i coś odblokuj: Steam zapisze osiągnięcie, a AW Next odczyta je niezależnie od ustawienia Steam w **Ustawienia > Źródło**. Gry z GreenLuma też są odczytywane: przy wyłączonych grach Steam ukryte mogą pozostać tylko te, które posiada połączone konto Steam.

### Dlaczego ta sama gra pojawia się dwa razy? {#why-does-the-same-game-appear-twice}
Znalazły ją dwa źródła. **Scal duplikaty** w **Ustawienia > Ogólne** łączy je. Jeśli jeden wpis to stary folder zapisów, usuń go (usunięte gry są wypisane na dole **Ustawienia > Ogólne**).

### Aktualizacja gry dodała osiągnięcia, których nie widzę {#a-game-update-added-achievements-and-i-do-not-see-them}
Lista sprawdza się ponownie co 3 dni. Aby sprawdzić teraz, użyj **Ustawienia > Zaawansowane > Ponownie sprawdź listy osiągnięć**.

### Gra została dopasowana do złego wydania Steam {#a-game-was-matched-to-the-wrong-steam-release}
Kliknij ją prawym przyciskiem i wybierz **Ustaw AppID ręcznie…**. Zobacz [Ręczne ustawianie AppID gry](advanced.md#set-a-games-appid-by-hand).

## Powiadomienia {#notifications}

### Nic się nie pojawia, gdy coś odblokuję {#nothing-appears-when-i-unlock-something}
Zacznij od wiersza Powiadomienia w panelu [Game Health](game-health.md) gry, a potem wykonaj [Gdy test lub osiągnięcie się nie pojawia](notifications.md#if-a-test-or-unlock-does-not-appear).

### Okienko nakładki nie pojawia się w jednej konkretnej grze {#the-overlay-popup-does-not-show-in-one-particular-game}
Gra jest pewnie w wyłącznym trybie pełnoekranowym, gdzie okienka nie da się narysować. W trybie **Automatycznie** AW Next pokazuje wtedy powiadomienie systemu Windows. Jeśli nic się nie przebija, przełącz grę na okno bez ramki. Zobacz [jak decyduje tryb Automatycznie](notifications.md#how-automatic-decides).

### Powiadomienia są ukryte podczas gry {#notifications-are-hidden-while-i-play}
To tryb Nie przeszkadzać w Windows. Włącz **Powiadomienia priorytetowe** i zaakceptuj prośbę Windows. Zobacz [Priorytetowe powiadomienia Windows](notifications.md#priority-windows-notifications).

### Czy mogę zmienić wygląd okienka albo udostępnić projekt? {#can-i-change-how-the-popup-looks-or-share-a-design}
Tak. Dołączonych jest dziesięć presetów, karta **Presety powiadomień** tworzy własne, a każdy preset eksportuje się do jednego pliku `.awpreset`. Zobacz [Presety powiadomień](presets.md).

### Czy mogę pokazywać osiągnięcia na streamie? {#can-i-put-unlocks-on-my-stream}
Tak, przez źródło przeglądarki w OBS. Adres jest w **Ustawienia > Przechwytywanie > Źródło przeglądarki OBS**. Zobacz [Pokazywanie osiągnięć na streamie (OBS)](notifications.md#show-unlocks-on-stream-obs).

### Czy nakładka to to samo co okienko? {#is-the-overlay-the-same-thing-as-the-popup}
Nie. Okienko ogłasza jedno osiągnięcie. **Nakładka** to pełna lista osiągnięć, którą otwierasz `Ctrl+Shift+K` podczas gry. Zobacz [przewodnik nakładki](overlay.md).

### W Linuksie Ctrl+Shift+K nic nie robi w mojej grze {#on-linux-ctrlshiftk-does-nothing-in-my-game}
W Wayland AW Next nie widzi klawiszy wciśniętych w natywnej grze Wayland. Przypisz klawisz w ustawieniach klawiatury swojego środowiska do `/home/you/.local/bin/achievement-watcher --toggle-overlay`, z twoją nazwą użytkownika zamiast `you`. Zobacz [Skrót nakładki](linux.md#overlay-shortcut).

## Bezpieczeństwo i dane {#safety-and-data}

### Czy AW Next zmienia moje gry albo wysyła coś poza komputer? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Odczyt osiągnięć niczego nie zmienia. Narzędzia naprawy (menu prawego przycisku **Emulator i narzędzia** gry oraz karty emulatorów w Ustawieniach) zapisują w folderze gry, zawsze po twoim potwierdzeniu i z kopią zapasową; automatyczna naprawa jest domyślnie wyłączona. Używaj ich tylko z grami, które posiadasz. Poza zapytaniami i połączonymi przez ciebie kontami nic nie opuszcza tego komputera. Zobacz [Co opuszcza ten komputer](README.md#what-leaves-this-pc).

### Mój antywirus oznaczył lub usunął plik {#my-antivirus-flagged-or-removed-a-file}
To prawie na pewno emulator Steam albo loader Ubisoft i fałszywy alarm: te pliki zastępują Steam lub Ubisoft Connect, czyli dokładnie to, co obserwują antywirusy. Są zapisywane tylko wtedy, gdy uruchomisz naprawę, otworzysz kartę Ubisoft albo włączysz automatyczną naprawę. Proxy osiągnięć Ubisoft, które konfigurujesz sam, to ten sam przypadek. Dopuść plik albo wyklucz `%APPDATA%\Achievement Watcher Next\cache`. Nigdy nie wyłączaj ochrony. Zobacz [Rozwiązywanie problemów → Antywirus](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen ostrzega przed instalatorem {#windows-smartscreen-warns-about-the-installer}
Wydania są podpisane własnym certyfikatem projektu, a nie komercyjnym, więc SmartScreen może poprosić o potwierdzenie. Nigdy nie musisz instalować tego certyfikatu, a wbudowana aktualizacja instaluje tylko pliki nim podpisane. Pobieraj tylko z [oficjalnej strony wydań](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Aby samemu sprawdzić instalator, uruchom `Get-FileHash <installer> -Algorithm SHA256` i otwórz `https://www.virustotal.com/gui/file/<hash>`. Bieżące wydanie to
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Zobacz [Rozwiązywanie problemów → Samodzielne sprawdzenie wydania](troubleshooting.md#checking-a-release-yourself).

### Dlaczego w Linuksie pojawia się prośba o pęk kluczy? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next szyfruje twoje logowania za pomocą pęku kluczy środowiska. Przy automatycznym logowaniu pęk kluczy pozostaje zablokowany, więc środowisko prosi o odblokowanie. Anulowanie jest bezpieczne: aplikacja działa dalej i zapyta przy następnym uruchomieniu. Zobacz [Prośba o pęk kluczy](linux.md#keyring-prompt).

### Gdzie są moje dane i czy aktualizacja je usuwa? {#where-is-my-data-and-does-updating-lose-it}
Wszystko jest w `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` w Linuksie), a aktualizacja to zachowuje. Pierwsze uruchomienie importuje też stary folder Achievement Watcher, nie zmieniając go. Aktualizacje pobierają tylko to, co się zmieniło. Zobacz [Aktualizacje i istniejące dane](getting-started.md#updates-and-existing-data).

### Czy mogę dostać poprawkę przed kolejnym wydaniem? {#can-i-get-a-fix-before-the-next-release}
Tak, w wersji nightly, publikowanej na stronie wydań w GitHubie i na kanale #nightly na Discordzie. Wersje nightly są nowsze, ale mniej przetestowane. Wybierz **Ustawienia > Ogólne > Kanał aktualizacji > Nightly** i wróć do **Stabilny**, kiedy chcesz. Zobacz [Wersje nightly](getting-started.md#nightly-builds).

### Jak przenieść się na nowy komputer albo zrobić kopię konfiguracji? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Ustawienia > Zaawansowane > Kopia zapasowa profilu > Eksportuj profil…** zapisuje ustawienia, wybory biblioteki, presety, motywy, okładki i czas gry w jednym pliku `.awbackup`. Na nowym komputerze wybierz **Przywróć profil…**; zostanie zastosowany przy następnym uruchomieniu. Logowania nie są zapisywane, więc połącz konta ponownie. Włącz **Dołącz zapisy z emulatorów** przed eksportem, aby zabrać też osiągnięcia i zapisy emulowanych gier. Zobacz [Kopia zapasowa profilu](advanced.md#profile-backup).

### Czy jest wersja przenośna? {#is-there-a-portable-version}
Tak. Przenośny ZIP trzyma aplikację i jej dane w jednym folderze. Gdy wyjdzie nowa wersja, otwiera stronę wydania zamiast ją instalować; rozpakuj nowe archiwum na stary folder, a dane zostaną.

### Jak całkowicie zamknąć aplikację? {#how-do-i-quit-completely}
Zamknięcie okna zostawia AW Next w zasobniku systemowym, aby śledzenie trwało dalej. Zamknij ją z menu ikony.

## Projekt {#the-project}

### Czy działa z grami Goldberg, GBE Fork i CODEX? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Tak. AW Next odczytuje pliki zapisywane przez Goldberg, GBE Fork, CODEX, RUNE i CPY, a dla danej gry potrafi zainstalować i naprawić GBE Fork. Zobacz [Zgodne źródła](sources.md) i [Konfiguracja Goldberg i GBE Fork](emulator-setup.md).

### Czy to ta sama aplikacja co Achievement Watcher od Xan105? {#is-this-the-same-app-as-xan105s-achievement-watcher}
To jej kontynuacja, po gałęzi 2.x od darktakayanagi, z aktualnym środowiskiem, obsługą Linuksa, większą liczbą źródeł i raportem stanu każdej gry z prowadzonymi naprawami. Zobacz [Porównanie](comparison.md).

### Czy może mi załatwić gry, klucze albo konta? {#can-it-get-me-games-keys-or-accounts}
Nie, i system zgłoszeń też w tym nie pomoże. AW Next nie zawiera plików gier i nie obchodzi sieciowych sprawdzeń własności.

### Znalazłem błąd albo mam pomysł {#i-found-a-bug-or-have-an-idea}
[Otwórz zgłoszenie](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) z wersją aplikacji, wersją Windows (lub dystrybucją Linuksa i środowiskiem), źródłem, którego dotyczy problem, i dziennikami. Problem z bezpieczeństwem zgłoś prywatnie zgodnie z [polityką bezpieczeństwa](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Z pytaniami zajrzyj na [serwer Discord](https://discord.gg/DjTMrDsXTh).

---

**Dalej utknąłeś?** [Rozwiązywanie problemów](troubleshooting.md) omawia każdy problem po kolei.

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>

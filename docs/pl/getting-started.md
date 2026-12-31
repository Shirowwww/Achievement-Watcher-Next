---
title: "Pierwsze kroki"
description: "Zainstaluj Achievement Watcher Next, przejdź przez przewodnik pierwszego uruchomienia, wybierz tryb Prosty lub Zaawansowany, znajdź swoje gry i dbaj o aktualizacje."
---

# Pierwsze kroki

Zainstaluj AW Next, odpowiedz na pytania przewodnika pierwszego uruchomienia, a twoje gry pojawią się razem z osiągnięciami.

AW Next działa w systemach Windows 10 i 11 oraz Linux (x64). W Linuksie zainstaluj AppImage tak, jak opisuje [Linux i Steam Deck](linux.md), a potem wróć tutaj: wszystko poniżej obowiązuje także tam, z `~/.config/Achievement Watcher Next` zamiast `%APPDATA%\Achievement Watcher Next`.

## Instalacja {#install}

W Windows:

1. Pobierz `Achievement.Watcher.Setup.<version>.exe` z [najnowszego wydania](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest). Aby trzymać dane obok aplikacji, pobierz zamiast tego `Achievement.Watcher.Portable.<version>.zip`.
2. Uruchom instalator, a potem otwórz AW Next z menu Start.

W Linuksie (x64, beta):

1. Pobierz `Achievement.Watcher.<version>.AppImage` z tego samego wydania.
2. Nadaj mu prawo wykonywania przez `chmod +x`, a potem uruchom. Wymaga FUSE 2: `libfuse2t64` w Ubuntu 24.04.

Twoje dane są tutaj:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (wersja przenośna używa folderu `data` obok aplikacji) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> Instalator jest podpisany własnym certyfikatem projektu (`CN=Shirow`), a nie komercyjnym, więc Windows SmartScreen może poprosić o potwierdzenie. Zobacz [Ostrzeżenie antywirusa lub SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Pierwsze uruchomienie {#first-launch}

Przewodnik pierwszego uruchomienia zadaje kilka pytań w sześciu krokach.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog-1280.webp 1280w, ../assets/shot/onboarding-dialog-1920.webp 1920w, ../assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="474" alt="Przewodnik pierwszego uruchomienia: wybór języka i interfejsu Prostego lub Zaawansowanego"></picture><br>
<sub>Pierwszy krok: język i interfejs Prosty lub Zaawansowany</sub>
</div>

1. **Podstawy**: język (interfejsu i danych gier) oraz interfejs, Prosty albo Zaawansowany (zobacz niżej).
2. **Profil**: nazwa wyświetlana w nagłówku, opcjonalny awatar i twoje główne konto Steam.
3. **Gry**: to, co AW Next znalazł na tym komputerze. Dodaj folder tylko wtedy, gdy czegoś brakuje.
4. **Źródła**: opcjonalne logowania. Możesz je pominąć i połączyć się później w **Ustawienia > Konta**. Wszystko, co zainstalowane, jest już odczytywane, więc **Dostosuj źródła** pozostaje zwinięte.
5. **Wygląd i powiadomienia**: motyw i sposób pokazywania osiągnięć, z przyciskiem **Testuj powiadomienie**.
6. **Gotowe**: podsumowanie z przyciskiem **Zmień** przy każdym wyborze.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog-1280.webp 1280w, ../assets/shot/onboarding-ready-dialog-1920.webp 1920w, ../assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="Ostatni krok przewodnika pierwszego uruchomienia, z podsumowaniem i kartami Warto wiedzieć" loading="lazy" decoding="async"></picture><br>
<sub>Ostatni krok: każdy wybór z przyciskiem Zmień, a potem kilka funkcji, które warto znać</sub>
</div>

**Pomiń konfigurację** zachowuje twoje odpowiedzi i rozpoczyna pierwsze skanowanie. **Ustawienia > Ogólne** otwiera przewodnik ponownie.

Logowania są w **Ustawienia > Konta**. Każde jest opcjonalne i dodaje to, czego ten komputer sam nie widzi.

<div align="center">
<picture><source srcset="../assets/shot/accounts-panel-800.webp 800w, ../assets/shot/accounts-panel-1280.webp 1280w, ../assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/accounts-panel.png" width="720" height="528" alt="Ustawienia, Konta: Steam, Epic Games, Xbox PC, RetroAchievements, PlayStation, Rockstar Games i EA, każde w osobnym wierszu" loading="lazy" decoding="async"></picture><br>
<sub>Wszystkie logowania na jednej stronie, każde opcjonalne</sub>
</div>

## Prosty i Zaawansowany {#simple-and-advanced}

Przełącznik **Interfejs** u góry **Ustawień** przełącza między nimi w dowolnej chwili.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel-1280.webp 1280w, ../assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="528" alt="Ustawienia AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Przełącznik Interfejs jest obok tytułu panelu; pole wyszukiwania przeszukuje wszystkie karty</sub>
</div>

- **Prosty** pokazuje karty na co dzień: Ogólne, Wygląd, Kontroler, Powiadomienia, Presety powiadomień, Przechwytywanie, Źródło, Konta, Konsole i porty, Foldery, Pomoc i Co nowego.
- **Zaawansowany** dodaje karty **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** i **Zaawansowane** oraz dodatkowe opcje w pozostałych kartach.

Tryb Prosty tylko ukrywa elementy. Śledzenie, skanowanie i powiadomienia działają tak samo, a twoje wartości wciąż tam są, gdy wrócisz. Game Health daje w trybie Prostym krótką ocenę, a w Zaawansowanym dokładne pliki i liczby. Istniejąca instalacja przechodzi na tryb Zaawansowany.

### Wyszukiwanie, pomoc i co nowego {#search-help-and-whats-new}

- Pole wyszukiwania u góry **Ustawień** przeszukuje wszystkie karty naraz. `Ctrl+F` do niego przenosi, `Esc` je czyści.
- **Ustawienia > Pomoc** odpowiada na typowe pytania z użyciem twojego skrótu, kontrolera i powiadomień.
- **Co nowego** obok pokazuje notatki każdej wersji.

<div align="center">
<picture><source srcset="../assets/shot/whats-new-800.webp 800w, ../assets/shot/whats-new-1280.webp 1280w, ../assets/shot/whats-new-1920.webp 1920w, ../assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/whats-new.png" width="800" height="493" alt="Ustawienia, Co nowego: po lewej lista wersji, po prawej notatki wybranej wersji, z polem wyszukiwania i przełącznikiem Stabilne lub Z nightly" loading="lazy" decoding="async"></picture><br>
<sub>Co nowego: wybierz wersję albo przeszukaj notatki</sub>
</div>

## Biblioteka {#the-library}

**Ustawienia > Źródło** pokazuje, skąd pochodzą osiągnięcia; tarcza oznacza oficjalne platformy. Zobacz [Zgodne źródła](sources.md).

### Widoki i kafelki {#views-and-tiles}

Przełącznik między wyszukiwaniem a przyciskiem `+` oferuje sześć widoków: duże karty, pionowe okładki, kompaktową wersję każdego z nich, listę i tabelę szczegółów z czasem gry i ostatnią sesją.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views-1280.webp 1280w, ../assets/shot/library-views-1920.webp 1920w, ../assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="493" alt="Widok Szczegóły biblioteki z ostatnim osiągnięciem, ostatnią sesją i czasem gry" loading="lazy" decoding="async"></picture><br>
<sub>Widok Szczegóły: ostatnie osiągnięcie, ostatnia sesja i czas gry dla każdej gry</sub>
</div>

**Ustawienia > Wygląd > Kafelki biblioteki** ustala:

- rozmiar i odstępy kafelków;
- co pokazuje każdy kafelek (nazwę, pasek postępu, ikonę platformy, kropkę stanu, przyciski);
- **Ikony na grafice**: przenosi ikonę platformy, kropkę stanu i znacznik własności na okładkę, na stałe albo tylko na kafelku pod myszą;
- **Etykieta „Brak osiągnięć”**: dla gry bez osiągnięć wpisuje te słowa na kafelek albo zostawia go pustym;
- **Ukończone gry**: platynowa poświata wokół gier ze 100%.

### Filtrowanie biblioteki {#filter-the-library}

Przycisk kolekcji obok przełącznika zainstalowanych gier otwiera menu, które zawęża bibliotekę: jedna kolekcja, poziom postępu albo platforma.

Gdy niektóre gry mają pomarańczową lub czerwoną kropkę stanu, menu pokazuje też **Wymaga uwagi**. Wyświetla tylko te gry, więc możesz otworzyć [Stan gry](game-health.md) każdej z nich i ją naprawić. Pozycja znika, gdy wszystkie gry są naprawione.

**Wyciszone** wyświetla gry, których powiadomienia są wyłączone (prawy przycisk myszy > **Ustawienia gry > Pokazuj powiadomienia**). Ich kafelek ma przekreślony dzwonek.

<div align="center">
<picture><source srcset="../assets/shot/library-filter-menu-800.webp 800w, ../assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="../screenshot/library-filter-menu.png" width="420" height="519" alt="Menu filtra biblioteki: Wszystkie gry, kolekcja Ulubione, Nowa kolekcja, potem filtry Postęp (Nierozpoczęte, W trakcie, Prawie ukończone, 100%, 100% gry podstawowej) i filtry Platforma" loading="lazy" decoding="async"></picture><br>
<sub>Menu filtra: kolekcje, postęp i platforma</sub>
</div>

### Strona gry {#a-games-page}

Kliknij grę, aby otworzyć jej stronę. Przegląd pokazuje jej szczegóły, twój czas gry i przyciski **Graj**, jej osiągnięć, **Game health** oraz jej ustawień.

<div align="center">
<picture><source srcset="../assets/shot/game-page-800.webp 800w, ../assets/shot/game-page-1280.webp 1280w, ../assets/shot/game-page-1920.webp 1920w, ../assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page.png" width="800" height="493" alt="Strona gry: przyciski Graj, Osiągnięcia 31 / 49, Zwiastun, Okładka i Game health, opis gry, zwiastuny i zrzuty ekranu oraz karta czasu gry" loading="lazy" decoding="async"></picture><br>
<sub>Przegląd gry: szczegóły, multimedia i twój czas gry</sub>
</div>

Listę osiągnięć można przeszukiwać i filtrować: **Wszystkie**, **Odblokowane**, **Zablokowane** albo **W toku**.

<div align="center">
<picture><source srcset="../assets/shot/game-page-achievements-800.webp 800w, ../assets/shot/game-page-achievements-1280.webp 1280w, ../assets/shot/game-page-achievements-1920.webp 1920w, ../assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page-achievements.png" width="800" height="493" alt="Lista osiągnięć gry przefiltrowana do Zablokowanych, każde osiągnięcie z ikoną, opisem i odsetkiem graczy, którzy je mają" loading="lazy" decoding="async"></picture><br>
<sub>Lista osiągnięć, tu tylko to, co jest jeszcze zablokowane</sub>
</div>

### Zmiana nazwy, edycja, reset {#rename-edit-reset}

- Kliknij grę prawym przyciskiem, aby zmienić jej nazwę, edytować czas gry albo dodać ją do kolekcji. Nazwa nadana przez ciebie zostaje po kolejnych skanowaniach.
- Aby działać na kilku grach, zaznacz je przez Ctrl+klik lub Shift+klik (`Esc` czyści zaznaczenie), potem kliknij jedną prawym przyciskiem i wybierz **Zresetuj osiągnięcia N gier…**. Najpierw powstaje kopia zapasowa każdej gry. Gry, których osiągnięcia są na twoim koncie sklepu (Steam, Epic, GOG...), są pomijane, a nic nie jest resetowane, gdy gra jest uruchomiona.

### Kolekcje {#collections}

Kolekcje to twoje własne grupy gier.

1. Kliknij grę prawym przyciskiem i wybierz **Kolekcje**.
2. Zaznacz kolekcję albo utwórz nową.
3. Otwórz przycisk kolekcji obok przełącznika zainstalowanych gier, aby pokazywać jedną kolekcję naraz. Liczby profilu się do niej dostosowują.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Tworzenie kolekcji Ulubione, dodawanie do niej gry z menu prawego przycisku, a potem wybór jej w menu filtra, tak że biblioteka i sumy profilu ograniczają się do jej gier" loading="lazy"><br>
<sub>Utwórz kolekcję, dodaj gry z ich menu prawego przycisku, a potem filtruj według niej bibliotekę</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel-1280.webp 1280w, ../assets/shot/collections-panel-1920.webp 1920w, ../assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="279" alt="Biblioteka przefiltrowana do kolekcji Ulubione, a liczby profilu liczą tylko jej gry" loading="lazy" decoding="async"></picture><br>
<sub>Przeglądanie jednej kolekcji: przycisk przyjmuje jej ikonę i kolor, a sumy liczą tylko jej gry</sub>
</div>

**Edytuj kolekcję…** w menu przycisku zmienia nazwę, kolor, ikonę lub obraz albo usuwa kolekcję. Jej gry zostają w bibliotece.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="403" alt="Edytor kolekcji z nazwą, kolorem, ikoną i obrazem" loading="lazy" decoding="async"></picture><br>
<sub>Edytor kolekcji</sub>
</div>

### Statystyki biblioteki {#library-stats}

Okrągły przycisk obok wskaźnika ukończenia w nagłówku profilu otwiera **Statystyki biblioteki**. Strzałka obok zwija nagłówek profilu do jednego wiersza.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview-1280.webp 1280w, ../assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="512" alt="Panel Statystyki biblioteki: ogólne ukończenie, odblokowane i zablokowane osiągnięcia, średnia na grę i czas gry" loading="lazy" decoding="async"></picture><br>
<sub>Przegląd: ukończenie, liczniki, średnia na grę i czas gry</sub>
</div>

- **Trofea** liczy platynę za każdą ukończoną grę i ocenia twoje pozostałe osiągnięcia według rzadkości (zobacz [tryb trofeów](notifications.md#trophy-mode)).
- **Gry z platyną** pokazuje, co ukończyłeś i kiedy.
- **Najrzadsze osiągnięcia** pokazuje najtrudniejsze, jakie masz.
- **Zdobyte trofea PlayStation** liczy trofea platynowe, złote, srebrne i brązowe twoich gier PlayStation oraz gier powiązanych z listą PlayStation.
- Lista **Platforma** u góry, widoczna gdy biblioteka ma więcej niż jedną, zawęża wszystkie liczby do jednej platformy.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies-1280.webp 1280w, ../assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="512" alt="Liczba trofeów według stopnia, gry z platyną i najrzadsze osiągnięcia" loading="lazy" decoding="async"></picture><br>
<sub>Trofea, gry z platyną i twoje najrzadsze odblokowania</sub>
</div>

Na dole **Według platformy** daje jeden wiersz na platformę.

<div align="center">
<picture><source srcset="../assets/shot/stats-platforms-800.webp 800w, ../assets/shot/stats-platforms-1280.webp 1280w, ../assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-platforms.png" width="800" height="512" alt="Tabela Według platformy: gry, gry ukończone w 100%, odblokowane osiągnięcia i ogólne ukończenie dla każdej platformy" loading="lazy" decoding="async"></picture><br>
<sub>Gry, gry ukończone w 100% i ukończenie dla każdej platformy</sub>
</div>

## Motywy {#themes}

**Ustawienia > Wygląd** koloruje całą aplikację i nakładkę w grze.

1. Wybierz jeden z trzynastu motywów.
2. Zmień dowolny kolor w edytorze poniżej. Każda część okna może mieć kolor, gradient albo, w przypadku dużych powierzchni, obraz. Zmiany widać od razu.
3. Kliknij **Zapisz motyw**. Zostaw nazwę, aby zastąpić ten motyw, albo wpisz nową. **Resetuj wszystko** cofa twoje zmiany.

Aby udostępniać motywy:

- **Eksportuj motyw…** zapisuje motyw w jednym pliku `.awtheme`. Wbudowany motyw najpierw zapisz pod własną nazwą.
- **Importuj motyw…** pokazuje podgląd przed instalacją. **Usuń motyw** go usuwa.
- Plik motywu zawiera tylko kolory i obrazy, więc nie może niczego uruchomić.

Motywy innych osób są w [galerii motywów](../gallery/themes/) (**Galeria motywów** ją otwiera), a **Opublikuj w galerii…** wysyła własny; zasady opisują [Galerie społeczności](community-galleries.md).

## Znajdowanie gier i zapisów {#find-games-and-saves}

AW Next sam znajduje większość gier. Jeśli jakiejś brakuje, otwórz **Ustawienia > Foldery**:

- **Inteligentne wyszukiwanie** szuka na każdym dysku bibliotek gier („Games”, „Jeux”, „Repacks”, „Emulators” i tych samych słów w innych językach), folderów zapisanych przez twoje launchery (`D:\Epic Games`, `D:\XboxGames`...) oraz w folderze Pobrane, gdzie zostawia tylko foldery, które naprawdę zawierają grę. Pokazuje, co znalazło, i niczego nie dodaje bez twojej zgody.
- **Dodaj folder biblioteki** służy do folderu z zainstalowanymi grami, a **Dodaj folder** do folderu z zapisami.
- **Generuj konfiguracje** uruchamia pełniejsze skanowanie.

Jeśli folder zostanie odrzucony, wybierz ten, który bezpośrednio zawiera foldery zapisów, foldery AppID, `steam_settings` albo ustawienia emulatora. [Rozwiązywanie problemów](troubleshooting.md#a-game-is-missing) wymienia pierwsze kroki.

Jeśli gra została dopasowana do złej gry Steam, kliknij ją prawym przyciskiem i wybierz **Ustaw AppID ręcznie…** (zobacz [Ręczne ustawianie AppID gry](advanced.md#set-a-games-appid-by-hand)).

Klucz Steam Web API nie jest potrzebny: listy osiągnięć pochodzą z publicznych źródeł i zostają na twoim komputerze, więc później biblioteka działa offline ([jak](sources.md#steam-metadata-without-an-api-key)).

## Powiadomienia i Game Health {#notifications-and-game-health}

**Ustawienia > Powiadomienia** wybiera, jak pokazują się osiągnięcia:

- **Automatycznie** (domyślnie): w grze, gdy to możliwe, a w przeciwnym razie jako powiadomienie systemu Windows;
- **Nakładka w grze**;
- **Powiadomienie systemu Windows**;
- **Oba**.

Jeśli tryb Nie przeszkadzać w Windows ukrywa je podczas gry, włącz **Powiadomienia priorytetowe**. Zobacz [Powiadomienia](notifications.md).

Gdy gra sprawia problemy, przycisk **narzędzi** na jej kafelku otwiera **Game Health**. Mówi, czy AW Next widzi grę i jej osiągnięcia, i proponuje pasujące naprawy (zobacz [Game Health](game-health.md)).

Aby zagrać w grę od zera, użyj [Resetu osiągnięć](advanced.md#reset-a-games-achievements), który najpierw robi kopię wszystkiego.

## Zasobnik i autostart {#tray-and-startup}

Po zamknięciu okna AW Next zostaje w zasobniku systemowym i dalej śledzi osiągnięcia i czas gry.

- **Ustawienia > Ogólne** decyduje, czy uruchamia się z Windows.
- Aby wyjść, użyj menu ikony w zasobniku.

## Aktualizacje i istniejące dane {#updates-and-existing-data}

AW Next sprawdza nowe wersje na GitHubie, nigdy w trakcie gry.

1. Nowa wersja zapowiada się powiadomieniem i przyciskiem na pasku tytułu.
2. Kliknij jedno z nich, aby zobaczyć zmiany.
3. Wybierz **Zaktualizuj teraz**, **Później** albo **Pomiń tę wersję**. Nic nie jest pobierane przed twoim wyborem.

Jeśli gra jest uruchomiona, instalacja czeka na jej zamknięcie. **Ustawienia > Sprawdź aktualizacje** sprawdza od razu. W Linuksie zobacz [Aktualizacje w Linuksie](linux.md#updates).

### Wersje nightly {#nightly-builds}

Wersje nightly (`X.Y.Z-nightly.N`) przynoszą poprawki i nowości przed kolejnym wydaniem, ale są mniej przetestowane. Są na [stronie wydań w GitHubie](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), oznaczone jako **Pre-release**, oraz na kanale #nightly [serwera Discord](https://discord.gg/DjTMrDsXTh).

**Ustawienia > Ogólne > Kanał aktualizacji** przełącza między **Stabilny** a **Nightly**. Powrót do **Stabilny** od razu proponuje najnowsze wydanie, a twoje dane zostają bez zmian.

### Przejście ze starszej wersji {#coming-from-an-older-version}

Aktualizacja zachowuje wszystko w `%APPDATA%\Achievement Watcher Next`. Przy pierwszym uruchomieniu AW Next importuje też wcześniejszą instalację, nie zmieniając jej:

| Przechodzisz z | Importowane z |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Przenoszone są ustawienia, presety, motywy, okładki, czas gry i kopie zapasowe, a zrzuty ekranu trafiają do `Pictures\Achievement Watcher Next`, chyba że wybrałeś inny folder.

### Odinstalowanie i pamięci podręczne {#uninstall-and-caches}

- Przy odinstalowaniu opcja (domyślnie wyłączona) usuwa też twoje ustawienia i dane (`--delete-app-data` przy cichej deinstalacji).
- Jeśli aktualizacja ciągle zawodzi na tym samym pliku, **Ustawienia > Zaawansowane > Wyczyść pamięci podręczne** usuwa tylko pliki, które można pobrać ponownie (pliki aktualizacji, listy osiągnięć i ikony Steam i Ubisoft, narzędzia do naprawy emulatorów). Ustawienia, zapisy i kopie zapasowe zostają.

---

*Na skróty: [Powiadomienia](notifications.md) · [Game Health](game-health.md) · [Konfiguracja Goldberg / GBE](emulator-setup.md) · [Rozwiązywanie problemów](troubleshooting.md)*

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
